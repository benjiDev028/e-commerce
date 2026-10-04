# app/db/schemas/auth.py

from pydantic import BaseModel, Field, EmailStr, field_validator
from typing import Optional


def _normalize_email(v: str) -> str:
    return v.strip().lower()


# -------------------------
# LOGIN REQUEST
# -------------------------
class LoginRequest(BaseModel):
    email: str
    password: str = Field(..., min_length=8, max_length=128)

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        return _normalize_email(v)


# -------------------------
# GOOGLE LOGIN REQUEST (ID token Google Identity Services)
# -------------------------
class GoogleLoginRequest(BaseModel):
    id_token: str = Field(..., min_length=20, max_length=4096)


# -------------------------
# REFRESH TOKEN REQUEST
# -------------------------
class RefreshRequest(BaseModel):
    refresh_token: str = Field(..., min_length=10)


# -------------------------
# AUTH RESPONSE
# -------------------------
class AuthResponse(BaseModel):
    access_token: str
    refresh_token: Optional[str] = None
    token_type: str = "bearer"


# -------------------------
# LOgOUT
# -------------------------
class LogoutRequest(BaseModel):
    refresh_token: str


class EmailVerificationRequest(BaseModel):
    email: EmailStr
    code: Optional[str] = None

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        return _normalize_email(v)


# -------------------------
# FORGOT PASSWORD REQUEST
# -------------------------
class ForgotPasswordRequest(BaseModel):
    email: EmailStr

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        return _normalize_email(v)


# -------------------------
# RESET PASSWORD REQUEST
# -------------------------
class ResetPasswordRequest(BaseModel):
    email: EmailStr
    code: str = Field(..., min_length=8, max_length=8)
    new_password: str = Field(..., min_length=8, max_length=128)

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        return _normalize_email(v)