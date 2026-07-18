from datetime import datetime
from decimal import Decimal
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class PaymentInitiateRequest(BaseModel):
    order_id: UUID
    user_id: Optional[UUID] = None
    tenant_id: int
    amount: Decimal = Field(gt=0)
    currency: str = Field(min_length=3, max_length=3)
    payment_method: str  # "MOBILE_MONEY" | "CARD" (ou "mobile_money" | "card")
    payment_timing: str = "PAY_ON_DELIVERY"  # "PAY_NOW" | "PAY_ON_DELIVERY"
    phone_number: Optional[str] = None
    operator: Optional[str] = None   # "mpesa", "mtn", "orange"...
    card_type: Optional[str] = None  # "visa" | "mastercard" (demo)
    customer_email: Optional[str] = None  # pour envoyer le lien par email (PAY_ON_DELIVERY)
    customer_name: Optional[str] = None
    order_code: Optional[str] = None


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
