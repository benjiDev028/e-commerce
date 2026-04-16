from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Optional
import uuid

from pydantic import BaseModel, Field

from app.enums.currency import Currency
from app.enums.product_status import ProductStatus


class ProductCreate(BaseModel):
    category_id: uuid.UUID
    title: str = Field(min_length=1, max_length=200)
    description: Optional[str] = None
    price: Decimal = Field(gt=0, decimal_places=2)
    currency: Currency
    stock: int = Field(ge=0)
    status: ProductStatus = ProductStatus.active


class ProductRead(BaseModel):
    id: uuid.UUID
    tenant_id: int
    category_id: uuid.UUID
    title: str
    price: Decimal
    currency: Currency
    stock: int
    status: ProductStatus
    created_at: datetime

    model_config = {"from_attributes": True}
