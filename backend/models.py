from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator
from pydantic_core import PydanticCustomError
from typing import Literal, Optional

MIN_PASSWORD_LENGTH = 8
MIN_PASSWORD_MESSAGE = "Password must be at least 8 characters long."
PromptLanguage = Literal["English", "Hindi", "Hinglish"]


def validate_minimum_password_length(value):
    if isinstance(value, str) and len(value) < MIN_PASSWORD_LENGTH:
        raise PydanticCustomError("password_min_length", MIN_PASSWORD_MESSAGE)
    return value


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=80)
    email: EmailStr
    password: str = Field(min_length=MIN_PASSWORD_LENGTH, max_length=128)
    confirm_password: str = Field(min_length=MIN_PASSWORD_LENGTH, max_length=128)
    terms_accepted: bool

    @field_validator("password", "confirm_password", mode="before")
    @classmethod
    def validate_password_length(cls, value):
        return validate_minimum_password_length(value)

    @field_validator("full_name")
    @classmethod
    def normalize_full_name(cls, value: str) -> str:
        value = " ".join(value.split())
        if len(value) < 2:
            raise ValueError("Full name must contain at least 2 characters")
        return value

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return str(value).strip().lower()

    @model_validator(mode="after")
    def validate_registration(self):
        if self.password != self.confirm_password:
            raise ValueError("Passwords do not match")
        if not self.terms_accepted:
            raise ValueError("You must accept the terms to create an account")
        return self


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)
    remember_me: bool = False

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return str(value).strip().lower()


class ForgotPasswordRequest(BaseModel):
    email: EmailStr

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return str(value).strip().lower()


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=32, max_length=256)
    password: str = Field(min_length=MIN_PASSWORD_LENGTH, max_length=128)

    @field_validator("password", mode="before")
    @classmethod
    def validate_password_length(cls, value):
        return validate_minimum_password_length(value)


class AnalyzeRequest(BaseModel):
    prompt: str = Field(min_length=1, max_length=20000)
    language: Optional[PromptLanguage] = None


class ImproveRequest(BaseModel):
    prompt: str = Field(min_length=1, max_length=20000)
    category: str = Field(default="General", max_length=50)
    style: str = Field(default="Professional", max_length=50)
    language: PromptLanguage = "English"


class SaveRequest(BaseModel):
    original_prompt: str = Field(min_length=1, max_length=20000)
    improved_prompt: Optional[str] = Field(default=None, max_length=20000)
    category: str = Field(default="General", max_length=50)
    score: Optional[float] = Field(default=None, ge=0, le=100)
    language: Optional[PromptLanguage] = None


class TemplateRequest(BaseModel):
    title: str = Field(min_length=3, max_length=120)
    category: str = Field(min_length=2, max_length=60)
    description: str = Field(min_length=3, max_length=240)
    prompt_text: str = Field(min_length=1, max_length=20000)
    language: PromptLanguage = "English"

    @field_validator("title", "category", "description", "prompt_text", mode="before")
    @classmethod
    def trim_template_text(cls, value):
        if isinstance(value, str):
            value = value.strip()
            if not value:
                raise ValueError("This field is required")
        return value
