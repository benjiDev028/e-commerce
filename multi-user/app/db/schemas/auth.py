# app/db/schemas/auth.py

from pydantic import BaseModel, Field , EmailStr
from typing import Optional


# -------------------------
# LOGIN REQUEST
# -------------------------
class LoginRequest(BaseModel):
    email: str
    password: str = Field(..., min_length=8, max_length=128)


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


# -------------------------
# FORGOT PASSWORD REQUEST
# -------------------------
class ForgotPasswordRequest(BaseModel):
    email: EmailStr


# -------------------------
# RESET PASSWORD REQUEST
# -------------------------
class ResetPasswordRequest(BaseModel):
    email: EmailStr
    code: str = Field(..., min_length=8, max_length=8)
    new_password: str = Field(..., min_length=8, max_length=128)