# app/db/schemas/user.py

from pydantic import BaseModel, EmailStr, Field, field_validator
from typing import Optional
from datetime import datetime
from enum import Enum
import uuid

from app.core.identity import normalize_phone, title_name


# Longueur libre pour l'utilisateur ; plafond large contre les requêtes abusives
PASSWORD_MAX_LENGTH = 1024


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
    marketing_emails: bool = True
    deleted_at: Optional[datetime] = None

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
        max_length=PASSWORD_MAX_LENGTH
    )

    first_name: Optional[str] = Field(default=None, max_length=50)
    last_name: Optional[str] = Field(default=None, max_length=50)

    phone_number: Optional[str] = Field(default=None, max_length=20)

    @field_validator("first_name", "last_name", mode="before")
    @classmethod
    def validate_names(cls, v):
        return title_name(v)

    @field_validator("phone_number", mode="before")
    @classmethod
    def validate_phone(cls, v):
        return normalize_phone(v)


# -------------------------
# SELF UPDATE MODEL (champs safe uniquement)
# -------------------------
class UserSelfUpdate(BaseModel):
    first_name: Optional[str] = Field(default=None, max_length=50)
    last_name: Optional[str] = Field(default=None, max_length=50)
    phone_number: Optional[str] = Field(default=None, max_length=20)
    marketing_emails: Optional[bool] = None

    @field_validator("first_name", "last_name", mode="before")
    @classmethod
    def validate_names(cls, v):
        return title_name(v)

    @field_validator("phone_number", mode="before")
    @classmethod
    def validate_phone(cls, v):
        return normalize_phone(v)


# -------------------------
# ADMIN UPDATE MODEL
# -------------------------
class UserAdminUpdate(BaseModel):
    first_name: Optional[str] = Field(default=None, max_length=50)
    last_name: Optional[str] = Field(default=None, max_length=50)
    phone_number: Optional[str] = Field(default=None, max_length=20)
    is_active: Optional[bool] = None
    role: Optional[UserRole] = None

    @field_validator("first_name", "last_name", mode="before")
    @classmethod
    def validate_names(cls, v):
        return title_name(v)

    @field_validator("phone_number", mode="before")
    @classmethod
    def validate_phone(cls, v):
        return normalize_phone(v)


# -------------------------
# CHANGE PASSWORD MODEL
# -------------------------
class UserChangePassword(BaseModel):
    current_password: str = Field(..., min_length=8, max_length=PASSWORD_MAX_LENGTH)
    new_password: str = Field(..., min_length=8, max_length=PASSWORD_MAX_LENGTH)


# -------------------------
# LOGIN MODEL
# -------------------------
class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=PASSWORD_MAX_LENGTH)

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