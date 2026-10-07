# app/db/schemas/user.py

import re

from pydantic import BaseModel, EmailStr, Field, field_validator
from typing import Optional
from datetime import datetime
from enum import Enum
import uuid


# -------------------------
# Validations partagées
# -------------------------
PHONE_PATTERN = r"^\+?[0-9]{8,15}$"


def normalize_phone(v):
    """Retire espaces, tirets, points et parenthèses (« +243 81 234 56 78 » → « +243812345678 ») ; vide → None."""
    if v is None:
        return None
    v = re.sub(r"[\s\-.()]", "", str(v))
    return v or None


def check_password_bytes(v: str) -> str:
    # bcrypt ne prend que 72 octets (une lettre accentuée en compte 2)
    if len(v.encode("utf-8")) > 72:
        raise ValueError("Mot de passe trop long (72 caractères maximum, moins avec des accents)")
    return v


def clean_name(v):
    if v is None:
        return None
    v = " ".join(str(v).split())
    return v or None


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

    first_name: Optional[str] = Field(default=None, max_length=50)
    last_name: Optional[str] = Field(default=None, max_length=50)

    phone_number: Optional[str] = Field(default=None, pattern=PHONE_PATTERN)

    @field_validator("password")
    @classmethod
    def validate_password_bytes(cls, v):
        return check_password_bytes(v)
    @field_validator("first_name", "last_name", mode="before")
    @classmethod
    def validate_names(cls, v):
        return clean_name(v)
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
    phone_number: Optional[str] = Field(default=None, pattern=PHONE_PATTERN)

    @field_validator("first_name", "last_name", mode="before")
    @classmethod
    def validate_names(cls, v):
        return clean_name(v)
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
    phone_number: Optional[str] = Field(default=None, pattern=PHONE_PATTERN)
    is_active: Optional[bool] = None
    role: Optional[UserRole] = None

    @field_validator("first_name", "last_name", mode="before")
    @classmethod
    def validate_names(cls, v):
        return clean_name(v)
    @field_validator("phone_number", mode="before")
    @classmethod
    def validate_phone(cls, v):
        return normalize_phone(v)


# -------------------------
# CHANGE PASSWORD MODEL
# -------------------------
class UserChangePassword(BaseModel):
    current_password: str = Field(..., min_length=8, max_length=128)
    new_password: str = Field(..., min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def validate_password_bytes(cls, v):
        return check_password_bytes(v)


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