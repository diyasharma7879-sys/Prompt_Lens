# PromptLens - AI Prompt Intelligence Lab

PromptLens is a full-stack prompt analysis and optimization application built with FastAPI, MongoDB, and vanilla HTML/CSS/JavaScript. It provides transparent prompt quality scoring, local or Gemini-assisted prompt improvement, MongoDB history, and reusable templates.

## Features

- Backend-calculated dashboard statistics
- Seven-criterion prompt quality analysis
- Rule-based local improvement engine
- Optional Google Gemini integration
- MongoDB-backed prompt history and templates
- Search, category filters, viewing, and deletion
- Responsive premium interface with six persistent color themes
- Live workspace metrics and a dedicated analytics dashboard
- Reduced-motion-aware, desktop-only glitter cursor accents
- Responsive p5.js force-field particle background in the homepage hero, with image-based mapping and a generated fallback
- Custom responsive PromptLens wordmark with a burgundy-and-rose SVG lens mark and favicon
- Clipboard copy and clear network/database error states
- Argon2id account passwords, HttpOnly JWT sessions, logout revocation, and one-time email password reset

## Technology Stack

- Python and FastAPI
- Pydantic
- PyMongo
- MongoDB Atlas or local MongoDB
- HTML5, CSS3, and vanilla JavaScript
- p5.js 1.9.4 (loaded from jsDelivr on the homepage only)

## Folder Structure

```text
MongoDBpro/
  backend/
    main.py
    auth.py
    database.py
    models.py
    analyzer.py
    improver.py
    test_auth.py
    requirements.txt
    .env.example
  frontend/
    index.html
    dashboard.html
    analyzer.html
    improver.html
    history.html
    templates.html
    about.html
    assets/promptlens-symbol.svg
    assets/force-field-map.svg
    css/style.css
    js/
      force-field.js
    login.html
    signup.html
    forgot-password.html
    reset-password.html
  README.md
  .gitignore
```

## MongoDB Setup

### Local MongoDB

1. Install and start MongoDB Community Server.
2. Confirm it is listening on `mongodb://localhost:27017`.

### MongoDB Atlas

1. Create an Atlas cluster and database user.
2. Add your IP address in Network Access.
3. Copy the connection string and replace `<username>`, `<password>`, and database options.

The application creates the `promptlens_db` database and required collections automatically when data is written or templates are seeded.

## Environment Variables

Create `backend/.env` using the example:

```env
MONGODB_URI=mongodb://localhost:27017
MONGODB_DB_NAME=promptlens_db
GEMINI_API_KEY=
JWT_SECRET_KEY=
AUTH_COOKIE_SECURE=false
FRONTEND_ORIGINS=http://127.0.0.1:5500,http://localhost:5500
FRONTEND_BASE_URL=http://127.0.0.1:5500
SMTP_HOST=
SMTP_PORT=587
SMTP_USERNAME=
SMTP_PASSWORD=
SMTP_FROM=
SMTP_STARTTLS=true
```

Generate a signing secret locally with `python -c "import secrets; print(secrets.token_urlsafe(48))"` and put the result in `JWT_SECRET_KEY`. Do not commit the generated secret. Set `AUTH_COOKIE_SECURE=true` when serving the frontend over HTTPS. Password recovery requires a working SMTP host and sender address; configure the remaining SMTP values for your provider. The API reports a configuration error when recovery email is not configured.

For Atlas:

```env
MONGODB_URI=mongodb+srv://USERNAME:PASSWORD@CLUSTER.mongodb.net/?retryWrites=true&w=majority
MONGODB_DB_NAME=promptlens_db
GEMINI_API_KEY=your_optional_key
JWT_SECRET_KEY=your_generated_secret
AUTH_COOKIE_SECURE=true
```

Never commit `.env`, MongoDB credentials, or API keys.

## Installation

```powershell
cd C:\Users\user\Desktop\MongoDBpro\backend
python -m pip install -r requirements.txt
```

Before starting the backend, add a newly generated `JWT_SECRET_KEY` to `backend/.env`. Configure `SMTP_HOST` and `SMTP_FROM` (and provider credentials if required) to enable password recovery. Do not copy a production signing secret into source control.

## Run the Backend

```powershell
cd C:\Users\user\Desktop\MongoDBpro\backend
python -m uvicorn main:app --reload
```

Open:

- API documentation: http://127.0.0.1:8000/docs
- Health endpoint: http://127.0.0.1:8000/api/health

## Run the Frontend

Option 1: VS Code Live Server.

1. Open the `frontend` folder.
2. Right-click `index.html`.
3. Choose **Open with Live Server**.

Option 2: Python static server:

```powershell
cd C:\Users\user\Desktop\MongoDBpro\frontend
python -m http.server 5500 --directory C:\Users\user\Desktop\MongoDBpro\frontend --bind 127.0.0.1
```

Open http://127.0.0.1:5500/index.html .

The homepage is `index.html`; live workspace analytics are on `dashboard.html`.
The homepage force-field uses p5.js from jsDelivr, so an internet connection is needed for the animation. If its local image map cannot load, the effect generates a fallback map.

## API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Backend and MongoDB status |
| POST | `/api/auth/register` | Register an account and start a session |
| POST | `/api/auth/login` | Sign in with an HttpOnly session cookie |
| GET | `/api/auth/me` | Return the current signed-in account |
| POST | `/api/auth/logout` | Revoke the current session |
| POST | `/api/auth/forgot-password` | Email a one-time password reset link |
| POST | `/api/auth/reset-password` | Set a new password with a reset token |
| GET | `/api/dashboard` | MongoDB-backed dashboard statistics |
| POST | `/api/analyze` | Analyze and save a prompt |
| POST | `/api/improve` | Improve a prompt |
| POST | `/api/save` | Save original and improved prompts |
| GET | `/api/history` | Search/filter prompt history |
| GET | `/api/history/{id}` | Retrieve one record |
| DELETE | `/api/history/{id}` | Delete one record |
| DELETE | `/api/history` | Delete all history |
| GET | `/api/templates` | Get templates |
| POST | `/api/templates/seed` | Seed missing templates |

Prompt analysis, improvement, save, history, and dashboard endpoints require a signed-in session. Existing API paths and request/response shapes are retained. New prompt records are scoped to their account; historical ownerless records remain stored but are not exposed to new accounts. Templates remain shared.

Passwords are hashed with Argon2id. Session JWTs are stored only in HttpOnly cookies, expire after 12 hours by default (30 days with “Remember me”), and are revoked when logging out or resetting a password. For local development, serve the frontend and backend on the documented `127.0.0.1` origins so the browser can send the session cookie.

## Demo Prompts

- "Write Python code to sort a list of dictionaries by the name field."
- "Act as a history tutor. Explain the causes of World War I for a beginner. Use clear headings and conclude with five review questions."
- "Create a one-week study plan for learning MongoDB aggregation pipelines. Include exercises and an output format."
- "Analyze quarterly sales data and identify trends. Return a table and a bullet summary."

## Scoring Transparency

The maximum score is 100:

- Role clarity: 15
- Context: 15
- Task clarity: 20
- Specificity: 15
- Output format: 15
- Constraints: 10
- Actionability: 10

## Troubleshooting

- **Database disconnected:** Verify `MONGODB_URI`, MongoDB service status, Atlas IP allowlist, and credentials.
- **Port already used:** Stop the existing process or run `py -m uvicorn main:app --port 8001 --reload`.
- **Frontend cannot reach backend:** Confirm FastAPI is running on port 8000 and both servers use the listed URLs.
- **`ERR_EMPTY_RESPONSE` on port 5500:** Ensure only one frontend server is using port 5500. Stop only a confirmed stale server process, then start the frontend with the explicit-directory command above.
- **Gemini unavailable:** Leave `GEMINI_API_KEY` empty to use the built-in local transformation engine.
- **CORS or fetch errors:** Serve frontend from `http://127.0.0.1:5500` or Live Server and keep FastAPI on port 8000.
