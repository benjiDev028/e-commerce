from datetime import datetime
from typing import List
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.db.schemas.cart_item import CartItemRead


class CartRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID | None
    cart_token: str | None
    status: str
    items: List[CartItemRead] = Field(default_factory=list)
    created_at: datetime


class CartTenantItemRead(BaseModel):
    id: UUID
    product_id: UUID
    title_snapshot: str
    image_snapshot: str | None = None
    unit_price_snapshot: float
    qty: int
    subtotal: float


class CartTenantGroupRead(BaseModel):
    tenant_id: int
    tenant_name: str
    subtotal: float
    items: list[CartTenantItemRead]


class CartActiveRead(BaseModel):
    id: UUID
    status: str
    total: float
    currency: str
    tenants: list[CartTenantGroupRead]


class CartMergeRequest(BaseModel):
    cart_token: str = Field(min_length=1)


class CartMergeResponse(BaseModel):
    id: UUID
    status: str
    items_merged: int
    items_skipped: int
    total: float
