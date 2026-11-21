from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Any, Optional
import uuid

from pydantic import BaseModel, Field, computed_field, field_validator

from app.core import fee_rates
from app.services.pricing import client_unit_price

from app.enums.currency import SELLABLE_CURRENCIES, Currency
from app.enums.product_status import ProductStatus



# ─── Prix client (frais de service inclus) ───────────────────────────────────
# `price` reste le prix fixé par le vendeur ; `client_price` est le prix affiché
# au client partout sur le site (règle : app/services/pricing.py).

def client_price_of(price: Optional[Decimal]) -> Optional[Decimal]:
    if price is None:
        return None
    rates = fee_rates.current()
    return client_unit_price(price, rates.maishapay_pct, rates.zariha_pct)


class ClientPriceMixin(BaseModel):
    @computed_field
    @property
    def client_price(self) -> Optional[Decimal]:
        return client_price_of(getattr(self, "price", None))

# ─── Variantes ────────────────────────────────────────────────────────────────

HEX_COLOR = r"^#[0-9A-Fa-f]{6}$"


class AttributeSchema(BaseModel):
    name: str = Field(min_length=1, max_length=50)
    type: str = Field(pattern="^(size|color|number|other)$")
    values: list[str] = Field(min_length=1)
    # Couleurs : vraie teinte de chaque valeur, ex. {"Bleu nuit": "#1E2A4A"}
    swatches: Optional[dict[str, str]] = None

    @field_validator("values")
    @classmethod
    def unique_values(cls, v: list[str]) -> list[str]:
        cleaned = [x.strip() for x in v if x and x.strip()]
        if len(set(cleaned)) != len(cleaned):
            raise ValueError("Valeurs en double")
        return cleaned

    @field_validator("swatches")
    @classmethod
    def valid_hex(cls, v: Optional[dict[str, str]]) -> Optional[dict[str, str]]:
        import re
        if v:
            bad = [k for k, hx in v.items() if not re.match(HEX_COLOR, hx or "")]
            if bad:
                raise ValueError(f"Teinte invalide pour : {', '.join(bad)} (format #RRGGBB)")
        return v or None


class ProductVariantIn(BaseModel):
    # Id d'une variante existante (mise à jour sur place) ; ignoré s'il est inconnu
    id: Optional[str] = None
    attrs: dict[str, str]
    stock: int = Field(ge=0, default=0)
    price: Optional[Decimal] = Field(None, gt=0, decimal_places=2)
    sku: Optional[str] = Field(None, max_length=64)

    @field_validator("sku")
    @classmethod
    def clean_sku(cls, v: Optional[str]) -> Optional[str]:
        return (v or "").strip() or None


class ProductVariantRead(ClientPriceMixin):
    id: uuid.UUID
    attrs: dict[str, Any]
    stock: int
    price: Optional[Decimal]
    sku: Optional[str] = None

    model_config = {"from_attributes": True}


# ─── Create / Update ──────────────────────────────────────────────────────────

class ProductCreate(BaseModel):
    category_id: uuid.UUID
    title: str = Field(min_length=1, max_length=200)
    description: Optional[str] = None
    price: Decimal = Field(gt=0, decimal_places=2)
    currency: Currency
    stock: int = Field(ge=0, default=0)
    status: ProductStatus = ProductStatus.active
    attributes: list[AttributeSchema] = Field(default_factory=list)
    variants: list[ProductVariantIn] = Field(default_factory=list)
    # Seuil sous lequel un email d'alerte stock bas est envoyé au vendeur (NULL = désactivé)
    low_stock_threshold: Optional[int] = Field(None, ge=0)

    @field_validator("currency")
    @classmethod
    def payable_currency(cls, v: Currency) -> Currency:
        # Tous les prix sont en dollars (une seule devise par commande et par solde)
        if v not in SELLABLE_CURRENCIES:
            raise ValueError("Les prix sont en dollars (USD) uniquement.")
        return v


class ProductDeleteResponse(BaseModel):
    id: uuid.UUID
    status: ProductStatus

    model_config = {"from_attributes": True}


class ProductUpdate(BaseModel):
    price: Optional[Decimal] = Field(None, gt=0, decimal_places=2)
    stock: Optional[int] = Field(None, ge=0)
    description: Optional[str] = None
    status: Optional[ProductStatus] = None
    attributes: Optional[list[AttributeSchema]] = None
    variants: Optional[list[ProductVariantIn]] = None
    low_stock_threshold: Optional[int] = Field(None, ge=0)


class ProductRead(ClientPriceMixin):
    id: uuid.UUID
    tenant_id: int
    category_id: uuid.UUID
    title: str
    price: Decimal
    currency: Currency
    stock: int
    status: ProductStatus
    low_stock_threshold: Optional[int] = None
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
    # Valeur d'option illustrée (ex. "Rose") ; None = photo commune
    option_value: Optional[str] = None

    model_config = {"from_attributes": True}


class ProductDetail(ClientPriceMixin):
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
    low_stock_threshold: Optional[int] = None
    main_image: Optional[str] = None
    images: list[ProductImageRead]
    attributes: list[Any] = []
    variants: list[ProductVariantRead] = []
    # Guide des tailles de la catégorie (ou de sa catégorie parente)
    size_guide: Optional[dict] = None
    sold_count: int = 0
    rating: Decimal = Decimal("0")
    review_count: int = 0
    created_at: datetime


# --- Admin listing (GET /admin/products) ---

class ProductAdminUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=200)
    description: Optional[str] = None
    price: Optional[Decimal] = Field(None, gt=0, decimal_places=2)
    stock: Optional[int] = Field(None, ge=0)
    status: Optional[ProductStatus] = None
    category_id: Optional[uuid.UUID] = None


class ProductAdminDetail(ClientPriceMixin):
    id: uuid.UUID
    tenant_id: int
    category_id: uuid.UUID
    title: str
    description: Optional[str]
    price: Decimal
    currency: Currency
    stock: int
    status: ProductStatus
    images: list[ProductImageRead]
    attributes: list[Any] = []
    created_at: datetime


class ProductAdminItem(ClientPriceMixin):
    id: uuid.UUID
    tenant_id: int
    category: CategoryRef
    title: str
    price: Decimal
    currency: Currency
    stock: int
    status: ProductStatus
    main_image: Optional[str] = None
    created_at: datetime
    main_image: Optional[str] = None


class ProductAdminListResponse(BaseModel):
    data: list[ProductAdminItem]
    total: int
    page: int
    limit: int


# --- Dashboard owner (GET /products/me) ---

class ProductOwnerItem(ClientPriceMixin):
    id: uuid.UUID
    category: CategoryRef
    title: str
    description: Optional[str]
    price: Decimal
    currency: Currency
    stock: int
    status: ProductStatus
    main_image: Optional[str] = None
    created_at: datetime


class ProductOwnerListResponse(BaseModel):
    data: list[ProductOwnerItem]
    total: int
    page: int
    limit: int


# --- Listing public (GET /products) ---

class ProductListItem(ClientPriceMixin):
    id: uuid.UUID
    tenant_id: int
    tenant_name: str
    category: CategoryRef
    title: str
    price: Decimal
    currency: Currency
    stock: int
    main_image: Optional[str] = None
    attributes: list[Any] = []
    min_variant_price: Optional[Decimal] = None

    @computed_field
    @property
    def client_min_variant_price(self) -> Optional[Decimal]:
        return client_price_of(self.min_variant_price)
    sold_count: int = 0
    rating: Decimal = Decimal("0")
    review_count: int = 0


class ProductListResponse(BaseModel):
    data: list[ProductListItem]
    total: int
    page: int
    limit: int
    # Recherche : aucun résultat exact, ce sont des articles proches (faute de frappe)
    approximate: bool = False


class TenantProductCount(BaseModel):
    tenant_id: int
    product_count: int


# --- Images (POST /products/{id}/images) ---

class ImageInput(BaseModel):
    url: str
    sort_order: int = Field(ge=1)

    @field_validator("url")
    @classmethod
    def url_must_be_https(cls, v: str) -> str:
        if not v.startswith("https://"):
            raise ValueError("L'adresse de l'image doit commencer par https://")
        return v


class ProductImagesCreate(BaseModel):
    images: list[ImageInput] = Field(min_length=1, max_length=10)


# --- Presigned URL (POST /products/{id}/images/presign) ---

class PresignRequest(BaseModel):
    filename: str = Field(min_length=1, max_length=255)
    content_type: str = Field(default="image/jpeg")

    @field_validator("content_type")
    @classmethod
    def must_be_image(cls, v: str) -> str:
        # Liste fermée : image/svg+xml (scriptable) et autres types refusés.
        if v not in ("image/jpeg", "image/png", "image/webp"):
            raise ValueError("Format de photo non pris en charge : JPEG, PNG ou WebP.")
        return v


class PresignResponse(BaseModel):
    presigned_url: str
    cdn_url: str
    expires_in: int
