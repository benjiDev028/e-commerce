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


class ProductUpdate(BaseModel):
    price: Optional[Decimal] = Field(None, gt=0, decimal_places=2)
    stock: Optional[int] = Field(None, ge=0)
    description: Optional[str] = None
    status: Optional[ProductStatus] = None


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


# --- Shared ---

class CategoryRef(BaseModel):
    id: uuid.UUID
    name: str


# --- Détail produit (GET /products/{id}) ---

class ProductImageRead(BaseModel):
    id: uuid.UUID
    url: str
    sort_order: int

    model_config = {"from_attributes": True}


class ProductDetail(BaseModel):
    id: uuid.UUID
    tenant_id: int
    tenant_name: str
    category: CategoryRef
    title: str
    description: Optional[str]
    price: Decimal
    currency: Currency
    stock: int
    status: ProductStatus
    images: list[ProductImageRead]
    created_at: datetime


# --- Dashboard owner (GET /products/me) ---

class ProductOwnerItem(BaseModel):
    id: uuid.UUID
    category: CategoryRef
    title: str
    description: Optional[str]
    price: Decimal
    currency: Currency
    stock: int
    status: ProductStatus
    created_at: datetime


class ProductOwnerListResponse(BaseModel):
    data: list[ProductOwnerItem]
    total: int
    page: int
    limit: int


# --- Listing public (GET /products) ---

class ProductListItem(BaseModel):
    id: uuid.UUID
    tenant_id: int
    tenant_name: str
    category: CategoryRef
    title: str
    price: Decimal
    currency: Currency
    stock: int
    main_image: Optional[str] = None


class ProductListResponse(BaseModel):
    data: list[ProductListItem]
    total: int
    page: int
    limit: int
