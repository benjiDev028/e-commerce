# app/db/schemas/user.py

from pydantic import BaseModel, EmailStr, Field, field_validator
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


class MeRead(UserRead):
    """Profil de l'utilisateur connecté (/users/me) + méthodes de connexion."""
    has_password: bool = True       # False pour un compte créé via Google
    auth_providers: list[str] = []  # ex. ["google"]



# -------------------------
# CREATE MODEL (signup)
# -------------------------
class UserCreate(BaseModel):
    email: EmailStr

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        return v.strip().lower()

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
# SELF UPDATE MODEL (champs safe uniquement)
# -------------------------
class UserSelfUpdate(BaseModel):
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    phone_number: Optional[str] = Field(default=None, pattern=r"^\+?[0-9]{8,15}$")


# -------------------------
# ADMIN UPDATE MODEL
# -------------------------
class UserAdminUpdate(BaseModel):
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    phone_number: Optional[str] = Field(default=None, pattern=r"^\+?[0-9]{8,15}$")
    is_active: Optional[bool] = None
    role: Optional[UserRole] = None


# -------------------------
# CHANGE PASSWORD MODEL
# -------------------------
class UserChangePassword(BaseModel):
    current_password: str = Field(..., min_length=8, max_length=128)
    new_password: str = Field(..., min_length=8, max_length=128)


# -------------------------
# LOGIN MODEL
# -------------------------
class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        return v.strip().lower()


# -------------------------
# ADMIN LIST RESPONSE
# -------------------------
class UserListResponse(BaseModel):
    data: list[UserRead]
    total: int
    limit: int
    offset: int
    page: int
    pages: int