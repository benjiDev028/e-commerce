from datetime import datetime
from decimal import Decimal
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.core.identity import check_operator, normalize_drc_mobile, normalize_email, title_name


class PaymentInitiateRequest(BaseModel):
    order_id: UUID
    # Ignorés : montant, devise, boutique et propriétaire sont relus chez order
    # (source de vérité). Conservés optionnels pour compatibilité frontend.
    user_id: Optional[UUID] = None
    tenant_id: Optional[int] = None
    amount: Optional[Decimal] = Field(default=None, gt=0)
    currency: Optional[str] = Field(default=None, min_length=3, max_length=3)
    payment_method: str  # "MOBILE_MONEY" | "CARD" (ou "mobile_money" | "card")
    payment_timing: str = "PAY_ON_DELIVERY"  # "PAY_NOW" | "PAY_ON_DELIVERY"
    phone_number: Optional[str] = None
    operator: Optional[str] = None   # "mpesa", "mtn", "orange"...
    card_type: Optional[str] = None  # "visa" | "mastercard"
    customer_email: Optional[str] = None  # pour envoyer le lien par email (PAY_ON_DELIVERY)
    customer_name: Optional[str] = None
    # Adresse du client — requise par la v3 (carte) dans `order`.
    customer_address: Optional[str] = None
    customer_city: Optional[str] = None
    order_code: Optional[str] = None

    @model_validator(mode="before")
    @classmethod
    def reject_card_data(cls, data):
        # La carte se saisit uniquement sur la page MaishaPay (v3) : un PAN, un
        # CVV ou une date d'expiration ne doivent jamais transiter par nos API.
        if isinstance(data, dict):
            forbidden = {"card_number", "card_cvv", "card_holder", "card_expiry_month", "card_expiry_year"}
            if forbidden & {k for k, v in data.items() if v not in (None, "")}:
                raise ValueError("Les données de carte se saisissent uniquement sur la page MaishaPay")
        return data

    @field_validator("phone_number", mode="before")
    @classmethod
    def validate_phone(cls, v):
        return normalize_drc_mobile(v)

    @field_validator("customer_email", mode="before")
    @classmethod
    def validate_email(cls, v):
        return normalize_email(v)

    @field_validator("customer_name", mode="before")
    @classmethod
    def validate_name(cls, v):
        return title_name(v)

    @model_validator(mode="after")
    def phone_matches_operator(self):
        # Numéro Vodacom avec « Airtel » choisi → échec certain chez l'opérateur
        check_operator(self.phone_number, self.operator)
        return self


class PaymentRetryRequest(BaseModel):
    """Nouvelle tentative : permet de changer de numéro Mobile Money ou de carte."""
    phone_number: Optional[str] = None
    operator: Optional[str] = None
    card_type: Optional[str] = None

    @field_validator("phone_number", mode="before")
    @classmethod
    def validate_phone(cls, v):
        return normalize_drc_mobile(v)

    @model_validator(mode="after")
    def phone_matches_operator(self):
        check_operator(self.phone_number, self.operator)
        return self


class PaymentRetryResponse(BaseModel):
    status: str
    # Carte : nouvelle page MaishaPay à ouvrir.
    payment_page_url: Optional[str] = None


class PaymentReturnStatus(BaseModel):
    """Statut minimal affiché au retour de MaishaPay (accès sans compte)."""
    payment_id: UUID
    status: str
    payment_method: str
    order_code: Optional[str] = None
    amount: Decimal
    currency: str


class PaymentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    order_id: UUID
    user_id: Optional[UUID] = None
    tenant_id: int
    amount: Decimal
    currency: str
    payment_method: str
    payment_timing: str
    status: str
    provider: str
    provider_reference: Optional[str] = None
    # transaction_reference délibérément absent : c'est la clé qui permet de forger
    # le callback mobile-money (pas d'exposition au client).
    payment_page_url: Optional[str] = None
    phone_number: Optional[str] = None
    operator: Optional[str] = None
    expires_at: Optional[datetime] = None
    paid_at: Optional[datetime] = None
    created_at: datetime


class PaymentListItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    order_id: UUID
    tenant_id: int
    amount: Decimal
    currency: str
    payment_method: str
    payment_timing: str
    status: str
    created_at: datetime


class PaymentListResponse(BaseModel):
    data: list[PaymentListItem]
    total: int
    page: int
    limit: int
