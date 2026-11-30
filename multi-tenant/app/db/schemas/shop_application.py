from pydantic import BaseModel, Field, computed_field, field_validator
from typing import Optional
from datetime import datetime
import uuid

from app.enums.application_status import ApplicationStatus
from app.enums.business_type import BusinessType
from app.enums.id_document_type import IdDocumentType
from app.constants.categories import SHOP_CATEGORIES
from app.core.identity import normalize_phone


class ShopApplicationCreate(BaseModel):
    shop_name: str = Field(..., min_length=2, max_length=128)
    description: Optional[str] = Field(None, max_length=500)
    categories: list[str] = Field(..., min_length=1, max_length=5)
    business_type: BusinessType
    # Plus demandée dans le formulaire (2026-11) : gardée pour les anciennes demandes
    motivation: str = Field("", max_length=2000)
    phone: Optional[str] = Field(None, max_length=20)
    website: Optional[str] = Field(None, max_length=255)
    id_document_type: IdDocumentType
    # Registre du commerce : facultatif, même pour une société.
    rccm_number: Optional[str] = Field(None, max_length=64)
    seller_terms_accepted: bool = Field(...)

    @field_validator("seller_terms_accepted")
    @classmethod
    def validate_seller_terms_accepted(cls, v: bool) -> bool:
        if not v:
            raise ValueError("Vous devez accepter les conditions vendeur pour envoyer votre demande.")
        return v

    @field_validator("rccm_number", "motivation", mode="before")
    @classmethod
    def strip_text(cls, v):
        return v.strip() if isinstance(v, str) else v

    @field_validator("rccm_number")
    @classmethod
    def empty_rccm_is_none(cls, v):
        return v or None

    @field_validator("phone", mode="before")
    @classmethod
    def validate_phone(cls, v):
        return normalize_phone(v)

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
    id_document_type: Optional[IdDocumentType] = None
    rccm_number: Optional[str] = None
    identity_verified: bool = False
    # Clés de stockage privées : jamais renvoyées au client.
    id_document_front: Optional[str] = Field(None, exclude=True)
    id_document_back: Optional[str] = Field(None, exclude=True)
    status: ApplicationStatus
    admin_notes: Optional[str] = None
    reviewed_by: Optional[uuid.UUID] = None
    reviewed_at: Optional[datetime] = None
    tenant_id: Optional[int] = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}

    @computed_field
    @property
    def id_document_sides(self) -> list[str]:
        """Faces disponibles ("front", "back"), à lire via l'endpoint admin."""
        return [side for side, key in (("front", self.id_document_front), ("back", self.id_document_back)) if key]


class ShopApplicationReview(BaseModel):
    status: ApplicationStatus
    admin_notes: Optional[str] = None
    # L'admin confirme avoir contrôlé la pièce (nom = titulaire du compte).
    identity_verified: bool = False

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
