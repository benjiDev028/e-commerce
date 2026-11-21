from datetime import date, datetime
from decimal import Decimal, ROUND_HALF_UP
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, computed_field, field_validator, model_validator

from app.enums.delivery_method import DeliveryMethod
from app.enums.order_action import OrderAction
from app.enums.order_status import OrderStatus
from app.core.identity import normalize_email, title_name
from app.services.pricing import client_unit_price


def money(value: Decimal) -> Decimal:
    return Decimal(value).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


class OrderItemSnapshot(BaseModel):
    model_config = ConfigDict(extra="ignore")

    product_id: UUID
    variant_id: UUID | None = None
    selected_attributes: dict[str, str] | None = None
    title_snapshot: str = Field(min_length=1, max_length=255)
    image_snapshot: str | None = None
    unit_price_snapshot: Decimal = Field(ge=0)   # prix CLIENT (frais inclus)
    # Prix fixé par le vendeur (None = commande antérieure aux frais client)
    seller_unit_price: Decimal | None = Field(default=None, ge=0)
    qty: int = Field(gt=0)
    line_total: Decimal | None = Field(default=None, ge=0)
    subtotal: Decimal | None = Field(default=None, ge=0)

    @model_validator(mode="after")
    def fill_line_total(self):
        expected = money(self.unit_price_snapshot * self.qty)
        provided = self.line_total if self.line_total is not None else self.subtotal
        self.line_total = money(provided) if provided is not None else expected
        if self.line_total != expected:
            raise ValueError("line_total must equal unit_price_snapshot * qty")
        return self


class OrderCreateRequest(BaseModel):
    model_config = ConfigDict(extra="allow")

    cart_id: UUID | None = None
    user_id: UUID | None = None
    customer_snapshot: dict | None = None
    tenant_id: int
    tenant_name_snapshot: str | None = None
    tenant_name: str | None = None
    delivery_method: DeliveryMethod = DeliveryMethod.HOME
    address_snapshot: dict | None = None
    address_id: UUID | None = None
    pickup_snapshot: dict | None = None
    pickup_info: dict | None = None
    subtotal: Decimal | None = Field(default=None, ge=0)
    delivery_fee: Decimal = Field(default=Decimal("0.00"), ge=0)
    total: Decimal | None = Field(default=None, ge=0)
    currency: str = Field(min_length=3, max_length=3)
    items: list[OrderItemSnapshot] | None = Field(default=None, min_length=1)
    items_snapshot: list[OrderItemSnapshot] | None = Field(default=None, min_length=1)
    payment_method: dict | None = None
    payment_timing: str = "PAY_ON_DELIVERY"
    payment_status: str = "UNPAID"
    # Frais client figés à la commande (calculés par cart, vérifiés ici).
    # subtotal / total / prix unitaires sont les prix CLIENT.
    seller_subtotal: Decimal | None = Field(default=None, ge=0)
    service_fee_amount: Decimal | None = Field(default=None, ge=0)
    maishapay_fee_amount: Decimal | None = Field(default=None, ge=0)
    zariha_fee_amount: Decimal | None = None   # peut valoir -0,00 à l'arrondi près : pas de ge
    maishapay_fee_pct: Decimal | None = Field(default=None, ge=0)
    zariha_fee_pct: Decimal | None = Field(default=None, ge=0)
    fee_schedule_id: int | None = None

    @model_validator(mode="after")
    def normalize_snapshots(self):
        # Client (invité surtout) : noms en « Jean-Paul », e-mail en minuscules
        if self.customer_snapshot:
            snapshot = dict(self.customer_snapshot)
            for key in ("first_name", "last_name"):
                if key in snapshot:
                    snapshot[key] = title_name(snapshot[key])
            if "email" in snapshot:
                snapshot["email"] = normalize_email(snapshot["email"])
            self.customer_snapshot = snapshot

        if self.tenant_name_snapshot is None:
            self.tenant_name_snapshot = self.tenant_name
        if not self.tenant_name_snapshot:
            self.tenant_name_snapshot = f"tenant:{self.tenant_id}"

        if self.delivery_method == DeliveryMethod.HOME:
            if self.address_snapshot is None and self.address_id is not None:
                self.address_snapshot = {"address_id": str(self.address_id)}
            if self.address_snapshot is None:
                raise ValueError("Choisissez une adresse de livraison.")
            self.pickup_snapshot = None

        if self.delivery_method == DeliveryMethod.PICKUP:
            if self.pickup_snapshot is None:
                self.pickup_snapshot = self.pickup_info
            if self.pickup_snapshot is None:
                raise ValueError("pickup_snapshot is required for PICKUP delivery")
            self.address_snapshot = None

        if self.items_snapshot is None:
            self.items_snapshot = self.items
        if not self.items_snapshot:
            raise ValueError("items is required")

        computed_subtotal = money(sum(item.line_total for item in self.items_snapshot))
        self.subtotal = money(self.subtotal) if self.subtotal is not None else computed_subtotal
        self.delivery_fee = money(self.delivery_fee)
        if self.subtotal != computed_subtotal:
            raise ValueError("subtotal must equal the sum of order item line totals")

        computed_total = money(self.subtotal + self.delivery_fee)
        self.total = money(self.total) if self.total is not None else computed_total
        if self.total != computed_total:
            raise ValueError("total must equal subtotal + delivery_fee")

        self._check_fees()

        self.currency = self.currency.upper()
        # Tous les prix sont en dollars : une commande dans une autre devise
        # viendrait d'un ancien produit ou d'un panier mélangé (total faux).
        if self.currency != "USD":
            raise ValueError("Les commandes se font en dollars (USD) uniquement.")
        return self


    def _check_fees(self) -> None:
        """Le détail des frais doit correspondre exactement aux prix : chaque prix
        client = règle pricing.py appliquée au prix vendeur, et
        total = prix vendeur + frais (MaishaPay + Zariha)."""
        if self.seller_subtotal is None:
            return  # commande sans frais client (ancien modèle / création manuelle)
        if self.maishapay_fee_pct is None or self.zariha_fee_pct is None:
            raise ValueError("Taux des frais manquants.")
        seller_total = Decimal("0.00")
        for item in self.items_snapshot:
            if item.seller_unit_price is None:
                raise ValueError("Prix vendeur manquant sur un article.")
            expected = client_unit_price(item.seller_unit_price, self.maishapay_fee_pct, self.zariha_fee_pct)
            if money(item.unit_price_snapshot) != expected:
                raise ValueError("Prix client incohérent avec le prix vendeur et les taux.")
            seller_total += money(item.seller_unit_price) * item.qty
        self.seller_subtotal = money(self.seller_subtotal)
        if self.seller_subtotal != money(seller_total):
            raise ValueError("seller_subtotal must equal the sum of seller prices")
        fee = money(self.subtotal - self.seller_subtotal)
        if self.service_fee_amount is not None and money(self.service_fee_amount) != fee:
            raise ValueError("service_fee_amount must equal subtotal - seller_subtotal")
        self.service_fee_amount = fee
        mp = money(self.maishapay_fee_amount or 0)
        zr = money(self.zariha_fee_amount if self.zariha_fee_amount is not None else fee - mp)
        if mp + zr != fee:
            raise ValueError("maishapay_fee_amount + zariha_fee_amount must equal service_fee_amount")
        self.maishapay_fee_amount, self.zariha_fee_amount = mp, zr

class OrderCreateResponse(BaseModel):
    order_id: UUID
    status: OrderStatus


class OrderItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True, json_encoders={Decimal: float})

    id: UUID
    order_id: UUID
    product_id: UUID
    variant_id: UUID | None = None
    selected_attributes: dict[str, str] | None = None
    title_snapshot: str
    image_snapshot: str | None = None
    unit_price_snapshot: Decimal
    seller_unit_price: Decimal | None = None
    qty: int
    line_total: Decimal
    created_at: datetime


class OrderCreateItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True, json_encoders={Decimal: float})

    id: UUID
    product_id: UUID
    variant_id: UUID | None = None
    selected_attributes: dict[str, str] | None = None
    title_snapshot: str
    unit_price_snapshot: Decimal
    seller_unit_price: Decimal | None = None
    qty: int
    line_total: Decimal


class OrderEventRead(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    id: UUID
    order_id: UUID
    event_type: str
    triggered_by: str | None
    metadata: dict = Field(validation_alias="metadata_")
    created_at: datetime


class OrderRead(BaseModel):
    model_config = ConfigDict(from_attributes=True, json_encoders={Decimal: float})

    id: UUID
    order_code: str
    user_id: UUID | None
    customer_snapshot: dict | None = None
    tenant_id: int
    tenant_name_snapshot: str
    status: OrderStatus
    delivery_method: DeliveryMethod
    address_snapshot: dict | None
    pickup_snapshot: dict | None
    subtotal: Decimal
    delivery_fee: Decimal
    total: Decimal
    # Frais client (None = commande antérieure aux frais client)
    seller_subtotal: Decimal | None = None
    service_fee_amount: Decimal | None = None
    maishapay_fee_amount: Decimal | None = None
    zariha_fee_amount: Decimal | None = None
    maishapay_fee_pct: Decimal | None = None
    zariha_fee_pct: Decimal | None = None
    currency: str
    cancellation_reason: str | None
    cancelled_by: str | None
    payment_method: dict | None = None
    payment_timing: str = "PAY_ON_DELIVERY"
    payment_status: str = "UNPAID"
    created_at: datetime
    updated_at: datetime
    items: list[OrderItemRead] = Field(default_factory=list)
    events: list[OrderEventRead] = Field(default_factory=list)

    @computed_field
    @property
    def order_id(self) -> UUID:
        return self.id


class OrderCreateRead(BaseModel):
    model_config = ConfigDict(from_attributes=True, json_encoders={Decimal: float})

    id: UUID
    order_code: str
    user_id: UUID | None
    tenant_id: int
    status: OrderStatus
    delivery_method: DeliveryMethod
    address_snapshot: dict | None
    pickup_snapshot: dict | None
    subtotal: Decimal
    delivery_fee: Decimal
    total: Decimal
    # Frais client (None = commande antérieure aux frais client)
    seller_subtotal: Decimal | None = None
    service_fee_amount: Decimal | None = None
    currency: str
    items: list[OrderCreateItemRead] = Field(default_factory=list)
    created_at: datetime

    @computed_field
    @property
    def order_id(self) -> UUID:
        return self.id


class CustomerOrderListItem(BaseModel):
    model_config = ConfigDict(json_encoders={Decimal: float})

    id: UUID
    order_code: str
    tenant_id: int
    tenant_name: str
    status: OrderStatus
    total: Decimal
    currency: str
    items_count: int
    # Facture téléchargeable dès que la commande est payée
    payment_status: str = "UNPAID"
    created_at: datetime


class CustomerOrderListResponse(BaseModel):
    data: list[CustomerOrderListItem]
    total: int
    page: int
    limit: int


class TenantOrderItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True, json_encoders={Decimal: float})

    id: UUID
    product_id: UUID
    variant_id: UUID | None = None
    selected_attributes: dict[str, str] | None = None
    title_snapshot: str
    unit_price_snapshot: Decimal
    seller_unit_price: Decimal | None = None
    qty: int
    line_total: Decimal


class TenantOrderListItem(BaseModel):
    model_config = ConfigDict(from_attributes=True, json_encoders={Decimal: float})

    id: UUID
    order_code: str
    user_id: UUID | None
    status: OrderStatus
    delivery_method: DeliveryMethod
    address_snapshot: dict | None
    pickup_snapshot: dict | None
    subtotal: Decimal
    delivery_fee: Decimal
    total: Decimal
    # Frais client (None = commande antérieure aux frais client)
    seller_subtotal: Decimal | None = None
    service_fee_amount: Decimal | None = None
    currency: str
    payment_status: str = "UNPAID"
    payment_timing: str = "PAY_ON_DELIVERY"
    items: list[TenantOrderItemRead] = Field(default_factory=list)
    created_at: datetime


class TenantOrderListResponse(BaseModel):
    data: list[TenantOrderListItem]
    total: int
    page: int
    limit: int


class OrderStatusUpdateRequest(BaseModel):
    status: OrderStatus
    metadata: dict = Field(default_factory=dict)
    cancellation_reason: str | None = None


class OrderStatusUpdateEventRead(BaseModel):
    event_type: str
    created_at: datetime


class OrderStatusUpdateResponse(BaseModel):
    id: UUID
    status: OrderStatus
    updated_at: datetime
    event: OrderStatusUpdateEventRead


class OrderCancelDedicatedRequest(BaseModel):
    reason: str = Field(min_length=1)

    @field_validator("reason")
    @classmethod
    def reason_must_not_be_blank(cls, value: str) -> str:
        reason = value.strip()
        if not reason:
            raise ValueError("Indiquez un motif.")
        return reason


class OrderCancelDedicatedResponse(BaseModel):
    id: UUID
    status: OrderStatus
    cancellation_reason: str
    cancelled_by: UUID
    updated_at: datetime


class AdminOrderListItem(BaseModel):
    model_config = ConfigDict(json_encoders={Decimal: float})

    id: UUID
    order_code: str
    user_id: UUID | None
    customer_snapshot: dict | None = None
    tenant_id: int
    tenant_name: str | None = None
    status: OrderStatus
    payment_status: str | None = None
    total: Decimal
    currency: str
    created_at: datetime


class AdminOrderListResponse(BaseModel):
    data: list[AdminOrderListItem]
    total: int
    page: int
    limit: int


class AdminOrderStatsPeriod(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    from_date: date | None = Field(default=None, serialization_alias="from")
    to: date | None = None


class AdminOrderStatsCounts(BaseModel):
    total: int
    pending: int
    confirmed: int
    shipped: int
    delivered: int
    cancelled: int


class AdminOrderStatsRevenue(BaseModel):
    model_config = ConfigDict(json_encoders={Decimal: float})

    gross: Decimal
    currency: str = "USD"


class AdminOrderStatsResponse(BaseModel):
    period: AdminOrderStatsPeriod
    counts: AdminOrderStatsCounts
    revenue: AdminOrderStatsRevenue
    late_orders: int


class TenantOrderStatsResponse(BaseModel):
    model_config = ConfigDict(json_encoders={Decimal: float})

    total: int
    pending: int
    confirmed: int
    shipped: int
    delivered: int
    cancelled: int
    revenue_delivered: Decimal


class OrderTransitionRequest(BaseModel):
    action: OrderAction
    triggered_by: UUID | None = None
    cancellation_reason: str | None = None
    metadata: dict = Field(default_factory=dict)


class OrderActionContext(BaseModel):
    triggered_by: UUID | None = None
    metadata: dict = Field(default_factory=dict)


class OrderCancelRequest(BaseModel):
    cancellation_reason: str = Field(default="Order cancellation requested", min_length=1)
    cancelled_by: UUID | None = None
    metadata: dict = Field(default_factory=dict)
