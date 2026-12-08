import logging
import os
import re
import secrets
import smtplib
import ssl
from datetime import datetime, timezone
from email.message import EmailMessage
from typing import Optional

from bson import ObjectId
from bson.errors import InvalidId
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from jwt.exceptions import InvalidTokenError
from pymongo import ASCENDING, DESCENDING
from pymongo.errors import DuplicateKeyError

from analyzer import analyze_prompt, detect_prompt_language
from auth import (
    AuthConfigurationError,
    create_session_token,
    decode_session_token,
    get_jwt_secret,
    hash_password,
    hash_reset_token,
    verify_password,
)
from database import database
from improver import improve_prompt
from models import (
    AnalyzeRequest,
    ForgotPasswordRequest,
    ImproveRequest,
    LoginRequest,
    RegisterRequest,
    ResetPasswordRequest,
    SaveRequest,
    TemplateRequest,
)


load_dotenv()

app = FastAPI(title="PromptLens API", version="1.0.0")
logger = logging.getLogger("promptlens.auth")
frontend_origins = [
    origin.strip()
    for origin in os.getenv(
        "FRONTEND_ORIGINS",
        "http://127.0.0.1:5500,http://localhost:5500",
    ).split(",")
    if origin.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=frontend_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


AUTH_COOKIE_NAME = "promptlens_session"


def now():
    return datetime.utcnow()


def ensure_indexes():
    if not database.connected:
        return
    try:
        users = database.collection("users")
        users.create_index([("email", ASCENDING)], unique=True)
        users.create_index([("reset_token_hash", ASCENDING)], sparse=True)
    except Exception:
        logger.exception("Could not create authentication indexes")
    try:
        prompts = database.collection("prompts")
        prompts.create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])
        prompts.create_index([("category", ASCENDING)])
        prompts.create_index([("created_at", DESCENDING)])
        database.collection("analysis_history").create_index([("user_id", ASCENDING)])
        database.collection("analysis_history").create_index([("created_at", DESCENDING)])
        templates = database.collection("prompt_templates")
        templates.create_index([("category", ASCENDING)])
    except Exception:
        pass


def ensure_database():
    if not database.connected:
        raise HTTPException(status_code=503, detail=database.error or "Database is unavailable")


def public_user(user):
    return {
        "id": str(user["_id"]),
        "full_name": user["full_name"],
        "email": user["email"],
    }


def require_current_user(request: Request):
    ensure_database()
    token = request.cookies.get(AUTH_COOKIE_NAME)
    if not token:
        raise HTTPException(status_code=401, detail="Sign in to continue")
    try:
        claims = decode_session_token(token)
        user_id = ObjectId(claims["sub"])
    except AuthConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except (InvalidTokenError, InvalidId, KeyError, TypeError, ValueError):
        raise HTTPException(status_code=401, detail="Your session is invalid or has expired")

    user = database.collection("users").find_one({"_id": user_id})
    if not user or int(user.get("auth_version", 0)) != claims.get("ver"):
        raise HTTPException(status_code=401, detail="Your session is invalid or has expired")
    return user


def set_session_cookie(response: Response, user, remember_me: bool):
    token, max_age = create_session_token(
        str(user["_id"]),
        int(user.get("auth_version", 0)),
        remember_me,
    )
    cookie_options = {
        "key": AUTH_COOKIE_NAME,
        "value": token,
        "httponly": True,
        "secure": os.getenv("AUTH_COOKIE_SECURE", "false").strip().lower() == "true",
        "samesite": "lax",
        "path": "/",
    }
    if remember_me:
        cookie_options["max_age"] = max_age
    response.set_cookie(**cookie_options)


def clear_session_cookie(response: Response):
    response.delete_cookie(
        AUTH_COOKIE_NAME,
        path="/",
        httponly=True,
        secure=os.getenv("AUTH_COOKIE_SECURE", "false").strip().lower() == "true",
        samesite="lax",
    )


def reset_email_configuration():
    required = ("SMTP_HOST", "SMTP_FROM")
    if any(not os.getenv(key, "").strip() for key in required):
        raise HTTPException(
            status_code=503,
            detail="Password recovery email is not configured on this server",
        )
    try:
        port = int(os.getenv("SMTP_PORT", "587"))
    except ValueError as exc:
        raise HTTPException(status_code=503, detail="Password recovery email is misconfigured") from exc
    return {
        "host": os.environ["SMTP_HOST"].strip(),
        "port": port,
        "username": os.getenv("SMTP_USERNAME", "").strip(),
        "password": os.getenv("SMTP_PASSWORD", ""),
        "sender": os.environ["SMTP_FROM"].strip(),
        "starttls": os.getenv("SMTP_STARTTLS", "true").strip().lower() == "true",
    }


def send_password_reset_email(address: str, token: str, settings: dict):
    base_url = os.getenv("FRONTEND_BASE_URL", "http://127.0.0.1:5500").rstrip("/")
    reset_link = f"{base_url}/reset-password.html?token={token}"
    message = EmailMessage()
    message["Subject"] = "Reset your PromptLens password"
    message["From"] = settings["sender"]
    message["To"] = address
    message.set_content(
        "We received a request to reset your PromptLens password.\n\n"
        f"Use this link within 60 minutes:\n{reset_link}\n\n"
        "If you did not request a reset, you can ignore this message."
    )
    with smtplib.SMTP(settings["host"], settings["port"], timeout=15) as server:
        if settings["starttls"]:
            server.starttls(context=ssl.create_default_context())
        if settings["username"]:
            server.login(settings["username"], settings["password"])
        server.send_message(message)


def serialize_record(record):
    if not record:
        return None
    data = dict(record)
    data["_id"] = str(data["_id"])
    for key, value in list(data.items()):
        if isinstance(value, datetime):
            data[key] = value.isoformat() + "Z"
    return data


def serialize_template(record):
    data = serialize_record(record)
    if data:
        data.pop("created_by", None)
        data.setdefault("language", "English")
    return data


@app.on_event("startup")
def startup():
    ensure_indexes()
    if database.connected:
        try:
            if database.collection("prompt_templates").count_documents({}) == 0:
                seed_templates()
        except Exception:
            pass


@app.get("/api/health")
def health():
    return {
        "status": "ok" if database.connected else "error",
        "backend": "running",
        "database": "connected" if database.connected else "disconnected",
        "database_name": database.db_name,
        "error": None if database.connected else database.error,
    }


@app.post("/api/auth/register", status_code=201)
def register(request: RegisterRequest, response: Response):
    ensure_database()
    try:
        get_jwt_secret()
    except AuthConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    users = database.collection("users")
    if users.find_one({"email": request.email}):
        raise HTTPException(status_code=409, detail="An account with this email already exists")

    user = {
        "full_name": request.full_name,
        "email": request.email,
        "password_hash": hash_password(request.password),
        "created_at": now(),
        "auth_version": 0,
        "reset_token_hash": None,
        "reset_expires_at": None,
    }
    try:
        user["_id"] = users.insert_one(user).inserted_id
    except DuplicateKeyError as exc:
        raise HTTPException(status_code=409, detail="An account with this email already exists") from exc

    set_session_cookie(response, user, remember_me=False)
    return {"message": "Account created successfully", "user": public_user(user)}


@app.post("/api/auth/login")
def login(request: LoginRequest, response: Response):
    ensure_database()
    try:
        get_jwt_secret()
    except AuthConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    user = database.collection("users").find_one({"email": request.email})
    if not user or not verify_password(request.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Email or password is incorrect")

    set_session_cookie(response, user, remember_me=request.remember_me)
    return {"message": "Signed in successfully", "user": public_user(user)}


@app.get("/api/auth/me")
def current_session(request: Request):
    try:
        user = require_current_user(request)
    except HTTPException as exc:
        if exc.status_code == 401:
            return {"user": None}
        raise
    return {"user": public_user(user)}


@app.post("/api/auth/logout")
def logout(request: Request, response: Response):
    token = request.cookies.get(AUTH_COOKIE_NAME)
    if token and database.connected:
        try:
            claims = decode_session_token(token)
            user_id = ObjectId(claims["sub"])
            database.collection("users").update_one(
                {"_id": user_id, "auth_version": claims.get("ver")},
                {"$inc": {"auth_version": 1}},
            )
        except AuthConfigurationError:
            logger.warning("Could not verify session during logout because JWT configuration is missing")
        except (InvalidTokenError, InvalidId, KeyError, TypeError, ValueError):
            pass
        except Exception:
            logger.exception("Could not revoke the session during logout")
    clear_session_cookie(response)
    return {"message": "Signed out successfully"}


@app.post("/api/auth/forgot-password")
def forgot_password(request: ForgotPasswordRequest):
    settings = reset_email_configuration()
    try:
        get_jwt_secret()
    except AuthConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    ensure_database()

    user = database.collection("users").find_one({"email": request.email})
    if user:
        token = secrets.token_urlsafe(32)
        database.collection("users").update_one(
            {"_id": user["_id"]},
            {
                "$set": {
                    "reset_token_hash": hash_reset_token(token),
                    "reset_expires_at": datetime.now(timezone.utc).timestamp() + 3600,
                }
            },
        )
        try:
            send_password_reset_email(request.email, token, settings)
        except (OSError, smtplib.SMTPException):
            logger.exception("Could not deliver a password reset email")

    return {
        "message": "If an account exists for this address, a password reset email has been sent."
    }


@app.post("/api/auth/reset-password")
def reset_password(request: ResetPasswordRequest, response: Response):
    ensure_database()
    try:
        get_jwt_secret()
    except AuthConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    token_hash = hash_reset_token(request.token)
    user = database.collection("users").find_one({
        "reset_token_hash": token_hash,
        "reset_expires_at": {"$gt": datetime.now(timezone.utc).timestamp()},
    })
    if not user:
        raise HTTPException(status_code=400, detail="This reset link is invalid or has expired")

    result = database.collection("users").update_one(
        {
            "_id": user["_id"],
            "reset_token_hash": token_hash,
            "reset_expires_at": {"$gt": datetime.now(timezone.utc).timestamp()},
        },
        {
            "$set": {
                "password_hash": hash_password(request.password),
                "reset_token_hash": None,
                "reset_expires_at": None,
            },
            "$inc": {"auth_version": 1},
        },
    )
    if result.modified_count != 1:
        raise HTTPException(status_code=400, detail="This reset link is invalid or has expired")
    clear_session_cookie(response)
    return {"message": "Password reset successfully. Sign in with your new password."}


@app.get("/api/dashboard")
def dashboard(user=Depends(require_current_user)):
    ensure_database()
    owner = {"user_id": str(user["_id"])}
    prompts = database.collection("prompts")
    templates = database.collection("prompt_templates")

    total = prompts.count_documents(owner)
    pipeline = [{"$match": owner}, {"$group": {"_id": None, "average": {"$avg": "$score"}}}]
    avg_result = list(prompts.aggregate(pipeline))
    average = round(avg_result[0]["average"], 1) if avg_result else 0
    improved = prompts.count_documents({
        **owner,
        "improved_prompt": {"$nin": [None, ""]},
    })
    template_count = templates.count_documents({})
    recent = [
        serialize_record(item)
        for item in prompts.find(owner).sort("created_at", DESCENDING).limit(5)
    ]

    distribution = {
        label: prompts.count_documents({**owner, "quality_label": label})
        for label in ("Poor", "Average", "Good", "Excellent")
    }
    return {
        "total_prompts": total,
        "average_score": average,
        "improved_prompts": improved,
        "template_count": template_count,
        "recent_activity": recent,
        "quality_distribution": distribution,
    }


@app.post("/api/analyze")
def analyze(request: AnalyzeRequest, user=Depends(require_current_user)):
    language = request.language or detect_prompt_language(request.prompt)
    result = analyze_prompt(request.prompt, language)
    ensure_database()
    timestamp = now()
    prompt_doc = {
        "user_id": str(user["_id"]),
        "original_prompt": request.prompt.strip(),
        "improved_prompt": None,
        "category": "General",
        "language": language,
        "score": result["score"],
        "quality_label": result["quality_label"],
        "analysis": result,
        "created_at": timestamp,
        "updated_at": timestamp,
    }
    prompt_id = database.collection("prompts").insert_one(prompt_doc).inserted_id
    database.collection("analysis_history").insert_one({
        "user_id": str(user["_id"]),
        "prompt_id": str(prompt_id),
        "original_prompt": request.prompt.strip(),
        "language": language,
        "score": result["score"],
        "quality_label": result["quality_label"],
        "criterion_scores": result["criterion_scores"],
        "strengths": result["strengths"],
        "weaknesses": result["weaknesses"],
        "suggestions": result["suggestions"],
        "created_at": timestamp,
    })
    return {"prompt_id": str(prompt_id), **result}


@app.post("/api/improve")
def improve(request: ImproveRequest, user=Depends(require_current_user)):
    result = improve_prompt(request.prompt, request.category, request.style, request.language)
    return result


@app.post("/api/save")
def save(request: SaveRequest, user=Depends(require_current_user)):
    ensure_database()
    timestamp = now()
    language = request.language or detect_prompt_language(request.original_prompt)
    result = analyze_prompt(request.original_prompt, language)
    doc = {
        "user_id": str(user["_id"]),
        "original_prompt": request.original_prompt.strip(),
        "improved_prompt": request.improved_prompt.strip() if request.improved_prompt else None,
        "category": request.category,
        "language": language,
        "score": request.score if request.score is not None else result["score"],
        "quality_label": result["quality_label"],
        "analysis": result,
        "created_at": timestamp,
        "updated_at": timestamp,
    }
    inserted = database.collection("prompts").insert_one(doc)
    return {"id": str(inserted.inserted_id), "message": "Prompt saved successfully"}


@app.get("/api/history")
def history(
    search: Optional[str] = Query(default=None, max_length=200),
    category: Optional[str] = Query(default=None, max_length=50),
    user=Depends(require_current_user),
):
    ensure_database()
    query = {"user_id": str(user["_id"])}
    if search:
        query["original_prompt"] = {"$regex": search, "$options": "i"}
    if category:
        query["category"] = category
    records = database.collection("prompts").find(query).sort("created_at", DESCENDING)
    return [serialize_record(record) for record in records]


@app.get("/api/history/{record_id}")
def history_detail(record_id: str, user=Depends(require_current_user)):
    ensure_database()
    try:
        oid = ObjectId(record_id)
    except InvalidId:
        raise HTTPException(status_code=400, detail="Invalid history record ID")
    record = database.collection("prompts").find_one({
        "_id": oid,
        "user_id": str(user["_id"]),
    })
    if not record:
        raise HTTPException(status_code=404, detail="History record not found")
    return serialize_record(record)


@app.delete("/api/history/{record_id}")
def delete_history(record_id: str, user=Depends(require_current_user)):
    ensure_database()
    try:
        oid = ObjectId(record_id)
    except InvalidId:
        raise HTTPException(status_code=400, detail="Invalid history record ID")
    result = database.collection("prompts").delete_one({
        "_id": oid,
        "user_id": str(user["_id"]),
    })
    if not result.deleted_count:
        raise HTTPException(status_code=404, detail="History record not found")
    return {"message": "History record deleted"}


@app.delete("/api/history")
def delete_all_history(user=Depends(require_current_user)):
    ensure_database()
    owner = {"user_id": str(user["_id"])}
    result = database.collection("prompts").delete_many(owner)
    database.collection("analysis_history").delete_many(owner)
    return {"message": f"Deleted {result.deleted_count} history records"}


@app.get("/api/templates")
def templates():
    if not database.connected:
        raise HTTPException(status_code=503, detail=database.error or "Database is unavailable")
    records = database.collection("prompt_templates").find().sort("title", ASCENDING)
    return [serialize_template(record) for record in records]


def template_id_or_400(template_id: str) -> ObjectId:
    try:
        return ObjectId(template_id)
    except InvalidId as exc:
        raise HTTPException(status_code=400, detail="Invalid template ID") from exc


def template_title_exists(collection, title: str, exclude_id: Optional[ObjectId] = None) -> bool:
    query = {"title": {"$regex": f"^{re.escape(title)}$", "$options": "i"}}
    if exclude_id is not None:
        query["_id"] = {"$ne": exclude_id}
    return collection.find_one(query) is not None


@app.get("/api/templates/{template_id}")
def get_template(template_id: str):
    if not database.connected:
        raise HTTPException(status_code=503, detail=database.error or "Database is unavailable")
    record = database.collection("prompt_templates").find_one({
        "_id": template_id_or_400(template_id),
    })
    if not record:
        raise HTTPException(status_code=404, detail="Template not found")
    return serialize_template(record)


@app.post("/api/templates", status_code=201)
def create_template(request: TemplateRequest, user=Depends(require_current_user)):
    ensure_database()
    collection = database.collection("prompt_templates")
    if template_title_exists(collection, request.title):
        raise HTTPException(status_code=409, detail="A template with this title already exists")

    template = request.model_dump()
    template["created_at"] = now()
    template["created_by"] = str(user["_id"])
    result = collection.insert_one(template)
    record = collection.find_one({"_id": result.inserted_id})
    return serialize_template(record)


@app.put("/api/templates/{template_id}")
def update_template(
    template_id: str,
    request: TemplateRequest,
    user=Depends(require_current_user),
):
    ensure_database()
    collection = database.collection("prompt_templates")
    oid = template_id_or_400(template_id)
    existing = collection.find_one({"_id": oid})
    if not existing:
        raise HTTPException(status_code=404, detail="Template not found")
    if existing.get("created_by") != str(user["_id"]):
        raise HTTPException(status_code=403, detail="Only the template creator can update this template")
    if template_title_exists(collection, request.title, exclude_id=oid):
        raise HTTPException(status_code=409, detail="A template with this title already exists")

    collection.update_one(
        {"_id": oid, "created_by": str(user["_id"])},
        {"$set": {**request.model_dump(), "updated_at": now()}},
    )
    return serialize_template(collection.find_one({"_id": oid}))


@app.delete("/api/templates/{template_id}")
def delete_template(template_id: str, user=Depends(require_current_user)):
    ensure_database()
    collection = database.collection("prompt_templates")
    oid = template_id_or_400(template_id)
    existing = collection.find_one({"_id": oid})
    if not existing:
        raise HTTPException(status_code=404, detail="Template not found")
    if existing.get("created_by") != str(user["_id"]):
        raise HTTPException(status_code=403, detail="Only the template creator can delete this template")

    result = collection.delete_one({"_id": oid, "created_by": str(user["_id"])})
    if not result.deleted_count:
        raise HTTPException(status_code=404, detail="Template not found")
    return {"message": "Template deleted"}


@app.post("/api/templates/seed")
def seed_templates():
    if not database.connected:
        raise HTTPException(status_code=503, detail=database.error or "Database is unavailable")
    collection = database.collection("prompt_templates")
    templates = [
        ("Build a REST API", "Coding and Programming", "Generate a production-style API implementation.", "Act as an experienced backend engineer. Context: I am building a REST API. Task: Design and implement the endpoints, validation, error handling, and tests. Output format: Use sections for architecture, code, and testing. Constraints: Keep dependencies minimal and explain assumptions."),
        ("Debug a Codebase", "Coding and Programming", "Diagnose and fix an issue systematically.", "Act as a senior debugging engineer. Analyze the code and error description I provide. Identify likely root causes, propose fixes in priority order, and include safe verification steps. Output format: use headings and code blocks."),
        ("Create a Study Plan", "Academic Learning", "Create a personalized learning plan.", "Act as an expert tutor. Create a study plan for the topic I provide. Include learning outcomes, weekly milestones, practice activities, and a progress check. Output format: table plus brief explanations."),
        ("Explain a Complex Concept", "Academic Learning", "Explain a difficult subject clearly.", "Act as a patient teacher. Explain the concept I provide for a beginner. Start with intuition, define terms, give examples, and finish with a short knowledge check."),
        ("Literature Review Outline", "Research", "Structure a focused academic review.", "Act as an academic research assistant. Create a literature review outline for the research question I provide. Separate themes, identify evidence gaps, and recommend a source-search strategy. Output format: structured outline."),
        ("Research Methodology Plan", "Research", "Plan a reliable research study.", "Act as a research methodologist. Develop a methodology for the research question I provide. Include population or sample, variables, instruments, analysis method, limitations, and ethical considerations."),
        ("Marketing Campaign Brief", "Business", "Prepare a campaign strategy.", "Act as a senior marketing strategist. Create a campaign brief for the product or audience I provide. Include objectives, channels, message pillars, CTA, budget priorities, and measurable KPIs."),
        ("Business Problem Analysis", "Business", "Analyze a business problem and options.", "Act as a management consultant. Diagnose the issue I describe, evaluate options, and recommend an implementation plan. Include risks and success metrics."),
        ("Write a Blog Article", "Content Writing", "Create an engaging article draft.", "Act as a professional content writer. Write an article about the topic I provide. Include a compelling headline, introduction, useful subheadings, examples, and conclusion. Audience and tone will be provided."),
        ("Edit and Improve Text", "Content Writing", "Refine a draft for clarity and tone.", "Act as an experienced copyeditor. Improve the provided text for clarity, flow, grammar, and tone while preserving meaning. Output format: revised text followed by a concise change summary."),
        ("Analyze a Dataset", "Data Analysis", "Plan an exploratory data analysis.", "Act as an experienced data analyst. Analyze the dataset description I provide. Identify data-quality checks, useful summary statistics, visualizations, segmentation ideas, and conclusions to validate."),
        ("Create a SQL Report", "Data Analysis", "Generate a clear SQL reporting plan.", "Act as a senior SQL analyst. For the data model and question I provide, identify required joins, filters, aggregations, and edge cases. Provide a valid query structure and explain each section."),
    ]
    inserted = 0
    for title, category, description, prompt_text in templates:
        if not collection.find_one({"title": title}):
            collection.insert_one({
                "title": title,
                "category": category,
                "description": description,
                "prompt_text": prompt_text,
                "created_at": now(),
            })
            inserted += 1
    return {"message": f"Seeded {inserted} templates", "inserted": inserted}
