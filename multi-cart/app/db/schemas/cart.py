from datetime import datetime
from decimal import Decimal
from enum import Enum
from typing import List
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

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
    variant_id: UUID | None = None
    selected_attributes: dict[str, str] | None = None
    title_snapshot: str
    image_snapshot: str | None = None
    unit_price_snapshot: float          # prix vendeur figé à l'ajout
    qty: int
    subtotal: float                     # prix vendeur × qté
    # Prix affichés au client (frais de service inclus)
    client_unit_price: float = 0
    client_subtotal: float = 0
    stock: int | None = None


class CartTenantGroupRead(BaseModel):
    tenant_id: int
    tenant_name: str
    subtotal: float                     # prix vendeur
    # Ce que le client paie pour cette boutique (= une commande) et les frais inclus
    total: float = 0
    service_fee: float = 0
    items: list[CartTenantItemRead]


class CartFeesRead(BaseModel):
    maishapay_pct: float
    zariha_pct: float


class CartActiveRead(BaseModel):
    id: UUID
    status: str
    total: float                        # total client (frais inclus), toutes boutiques
    service_fee: float = 0              # frais de service inclus dans total
    currency: str
    fees: CartFeesRead | None = None
    tenants: list[CartTenantGroupRead]


class CartMergeRequest(BaseModel):
    cart_token: str = Field(min_length=1)


class CartMergeResponse(BaseModel):
    id: UUID
    status: str
    items_merged: int
    items_skipped: int
    skipped_titles: list[str] = Field(default_factory=list)
    total: float


class DeliveryMethod(str, Enum):
    HOME = "HOME"
    PICKUP = "PICKUP"


class CartCheckoutRequest(BaseModel):
    delivery_method: DeliveryMethod
    address_id: UUID | None = None
    address_snapshot: dict | None = None
    customer_snapshot: dict | None = None
    pickup_info: dict | None = None
    payment_method: dict | None = None
    payment_timing: str = "PAY_ON_DELIVERY"
    # Boutique à commander : un panier se commande (et se paie) boutique par
    # boutique ; les articles des autres boutiques restent dans le panier.
    # Absent → tout le panier (anciens clients front).
    tenant_id: int | None = None
    # Total affiché au client avant confirmation (frais inclus). S'il diffère du
    # total recalculé (taux ou prix changés entre-temps) → 409 avec le nouveau total :
    # le client ne paie jamais un montant qu'il n'a pas vu.
    expected_total: Decimal | None = Field(default=None, ge=0, decimal_places=2)

    @model_validator(mode="after")
    def validate_delivery_details(self):
        if (
            self.delivery_method == DeliveryMethod.HOME
            and self.address_id is None
            and self.address_snapshot is None
        ):
            raise ValueError("Choisissez une adresse de livraison.")
        if (
            self.delivery_method == DeliveryMethod.PICKUP
            and self.address_snapshot is not None
        ):
            raise ValueError("address_snapshot must not be provided for PICKUP delivery")
        return self


class CartCheckoutOrderRead(BaseModel):
    order_id: UUID
    order_code: str | None = None
    tenant_id: int
    tenant_name: str
    subtotal: float                     # total client de la commande (frais inclus)
    service_fee: float = 0
    status: str


class CartCheckoutResponse(BaseModel):
    cart_id: UUID
    orders: list[CartCheckoutOrderRead]
    total: float
