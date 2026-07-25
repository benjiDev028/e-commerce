from pydantic import BaseModel, Field, field_validator
from typing import Optional
from datetime import datetime
import uuid

from app.enums.application_status import ApplicationStatus
from app.enums.business_type import BusinessType
from app.constants.categories import SHOP_CATEGORIES


class ShopApplicationCreate(BaseModel):
    shop_name: str = Field(..., min_length=2, max_length=128)
    description: Optional[str] = Field(None, max_length=500)
    categories: list[str] = Field(..., min_length=1, max_length=5)
    business_type: BusinessType
    motivation: str = Field(..., min_length=30)
    phone: Optional[str] = Field(None, max_length=20)
    website: Optional[str] = Field(None, max_length=255)

    @field_validator("categories")
    @classmethod
    def validate_categories(cls, v: list[str]) -> list[str]:
        invalid = [c for c in v if c not in SHOP_CATEGORIES]
        if invalid:
            raise ValueError(f"Catégories invalides: {invalid}")
        if len(v) < 1:
            raise ValueError("Au moins 1 catégorie requise")
        if len(v) > 5:
            raise ValueError("Maximum 5 catégories")
        return v


class ShopApplicationRead(BaseModel):
    id: int
    user_id: uuid.UUID
    shop_name: str
    description: Optional[str] = None
    categories: list[str]
    business_type: BusinessType
    motivation: str
    phone: Optional[str] = None
    website: Optional[str] = None
    status: ApplicationStatus
    admin_notes: Optional[str] = None
    reviewed_by: Optional[uuid.UUID] = None
    reviewed_at: Optional[datetime] = None
    tenant_id: Optional[int] = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ShopApplicationReview(BaseModel):
    status: ApplicationStatus
    admin_notes: Optional[str] = None

    @field_validator("status")
    @classmethod
    def validate_status(cls, v: ApplicationStatus) -> ApplicationStatus:
        if v == ApplicationStatus.pending:
            raise ValueError("Le statut doit être 'approved' ou 'rejected'")
        return v


class ShopApplicationListResponse(BaseModel):
    data: list[ShopApplicationRead]
    total: int
    page: int
    limit: int


class ShopApplicationStats(BaseModel):
    total: int
    pending: int
    approved: int
    rejected: int
