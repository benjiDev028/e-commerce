from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class CartItemCreate(BaseModel):
    product_id: UUID
    qty: int = Field(gt=0, le=9999)
    selected_attributes: dict[str, str] | None = None
    variant_id: UUID | None = None


class CartItemQuantityUpdate(BaseModel):
    qty: int = Field(ge=0, le=9999)


class CartItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    cart_id: UUID
    tenant_id: int
    product_id: UUID
    variant_id: UUID | None = None
    selected_attributes: dict[str, str] | None = None
    qty: int
    unit_price_snapshot: float
    title_snapshot: str
    currency: str
    created_at: datetime


class CartItemAddResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    cart_id: UUID
    product_id: UUID
    variant_id: UUID | None = None
    selected_attributes: dict[str, str] | None = None
    tenant_id: int
    title_snapshot: str
    unit_price_snapshot: float
    currency: str
    qty: int
    subtotal: float
    # Prix affichés au client (frais de service inclus)
    client_unit_price: float = 0
    client_subtotal: float = 0
