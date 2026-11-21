from datetime import datetime
from decimal import Decimal
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, Field

WISHLIST_MAX_ITEMS = 200


class WishlistCategory(BaseModel):
    id: Optional[UUID] = None
    name: str = Field(max_length=100)


class WishlistProduct(BaseModel):
    """Aperçu du produit tel qu'affiché dans les favoris."""

    id: UUID
    title: str = Field(max_length=255)
    price: Decimal = Field(ge=0)
    # Prix affiché au client (frais de service inclus) ; price = prix vendeur
    client_price: Optional[Decimal] = Field(default=None, ge=0)
    currency: str = Field(max_length=3)
    main_image: Optional[str] = Field(default=None, max_length=1000)
    tenant_id: Optional[int] = None
    tenant_name: Optional[str] = Field(default=None, max_length=255)
    category: Optional[WishlistCategory] = None
    stock: Optional[int] = None


class WishlistItemRead(WishlistProduct):
    added_at: datetime


class WishlistMerge(BaseModel):
    items: list[WishlistProduct] = Field(default_factory=list, max_length=WISHLIST_MAX_ITEMS)
