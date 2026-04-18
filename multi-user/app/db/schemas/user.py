# app/db/schemas/user.py

from pydantic import BaseModel, EmailStr, Field
from typing import Optional
from datetime import datetime
from enum import Enum
import uuid


# -------------------------
# Role enum (IMPORTANT)
# -------------------------
class UserRole(str, Enum):
    customer = "customer"
    owner = "owner"
    admin = "admin"


# -------------------------
# READ MODEL (API response)
# -------------------------
class UserRead(BaseModel):
    id: uuid.UUID
    email: EmailStr
    role: UserRole
    is_active: bool
    email_verified: bool

    first_name: Optional[str] = None
    last_name: Optional[str] = None
    phone_number: Optional[str] = None

    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


# -------------------------
# CREATE MODEL (signup)
# -------------------------
class UserCreate(BaseModel):
    email: EmailStr

    password: str = Field(
        ...,
        min_length=8,
        max_length=128
    )

    first_name: Optional[str] = None
    last_name: Optional[str] = None

    phone_number: Optional[str] = Field(
        default=None,
        pattern=r"^\+?[0-9]{8,15}$"
    )


# -------------------------
# LOGIN MODEL
# -------------------------
class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8)


# =========================
# USER UPDATE (SELF)
# =========================
class UserUpdate(BaseModel):
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    phone_number: Optional[str] = None


# =========================
# ADMIN UPDATE
# =========================
class AdminUserUpdate(BaseModel):
    email: Optional[EmailStr] = None
    role: Optional[str] = None
    is_active: Optional[bool] = None
    email_verified: Optional[bool] = None
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    phone_number: Optional[str] = None


# =========================
# CREATE ADMIN
# =========================
class AdminCreate(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8)