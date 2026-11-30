from datetime import datetime, timezone
import uuid

from sqlalchemy import BigInteger, Integer, CheckConstraint, Column, DateTime, Index, Numeric, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import relationship

from app.db.base import Base
from app.enums.delivery_method import DeliveryMethod
from app.enums.order_status import OrderStatus


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Order(Base):
    __tablename__ = "orders"
    __table_args__ = (
        CheckConstraint(
            "status IN ('PENDING', 'CONFIRMED', 'SHIPPED', 'DELIVERED', 'CANCELLED')",
            name="ck_orders_status",
        ),
        CheckConstraint(
            "delivery_method IN ('HOME', 'PICKUP')",
            name="ck_orders_delivery_method",
        ),
        CheckConstraint(
            """
            (
              delivery_method = 'HOME'
              AND address_snapshot IS NOT NULL
              AND pickup_snapshot IS NULL
            )
            OR
            (
              delivery_method = 'PICKUP'
              AND pickup_snapshot IS NOT NULL
              AND address_snapshot IS NULL
            )
            """,
            name="ck_orders_delivery_snapshot",
        ),
        CheckConstraint(
            """
            status != 'CANCELLED'
            OR (cancellation_reason IS NOT NULL AND cancelled_by IS NOT NULL)
            """,
            name="ck_orders_cancelled_requires_reason_and_actor",
        ),
        CheckConstraint(
            "payment_timing IN ('PAY_NOW','PAY_ON_DELIVERY')",
            name="ck_orders_payment_timing",
        ),
        CheckConstraint(
            "payment_status IN ('UNPAID','PENDING','PAID','FAILED','EXPIRED','REFUNDED','PART_REFUNDED')",
            name="ck_orders_payment_status",
        ),
        CheckConstraint("subtotal >= 0", name="ck_orders_subtotal_non_negative"),
        CheckConstraint("delivery_fee >= 0", name="ck_orders_delivery_fee_non_negative"),
        CheckConstraint("total = subtotal + delivery_fee", name="ck_orders_total_matches_amounts"),
        Index("ix_orders_user_status_created_at", "user_id", "status", "created_at"),
        Index("ix_orders_tenant_status_created_at", "tenant_id", "status", "created_at"),
    )

    id = Column(String(length=36), primary_key=True, default=lambda: str(uuid.uuid4()))
    order_code = Column(String(length=8), unique=True, nullable=False)
    # Idempotency : clé fournie par multi-cart (X-Idempotency-Key). Un retry du
    # checkout réutilise la pile clé et retrouve la commande existante au lieu
    # d'en créer une seconde (F5). Unicité globale sur nullable → plusieurs NULL OK.
    idempotency_key = Column(String(length=128), nullable=True, unique=True)
    user_id = Column(String(length=36), nullable=True)
    tenant_id = Column(BigInteger, nullable=False)
    tenant_name_snapshot = Column(String(length=255), nullable=False)
    status = Column(String(length=32), nullable=False, default=OrderStatus.PENDING.value)
    delivery_method = Column(String(length=16), nullable=False, default=DeliveryMethod.HOME.value)
    address_snapshot = Column(JSONB(none_as_null=True), nullable=True)
    pickup_snapshot = Column(JSONB(none_as_null=True), nullable=True)
    subtotal = Column(Numeric(12, 2), nullable=False)
    delivery_fee = Column(Numeric(12, 2), nullable=False, default=0)
    total = Column(Numeric(12, 2), nullable=False)
    # Frais client figés à la commande (NULL = commande antérieure aux frais client).
    # subtotal/total = prix CLIENT ; seller_subtotal = somme des prix vendeur.
    seller_subtotal = Column(Numeric(12, 2), nullable=True)
    service_fee_amount = Column(Numeric(12, 2), nullable=True)
    maishapay_fee_amount = Column(Numeric(12, 2), nullable=True)
    zariha_fee_amount = Column(Numeric(12, 2), nullable=True)
    maishapay_fee_pct = Column(Numeric(5, 2), nullable=True)
    zariha_fee_pct = Column(Numeric(5, 2), nullable=True)
    fee_schedule_id = Column(Integer, nullable=True)
    currency = Column(String(length=3), nullable=False)
    customer_snapshot = Column(JSONB(none_as_null=True), nullable=True)
    cancellation_reason = Column(Text, nullable=True)
    cancelled_by = Column(String(length=36), nullable=True)
    payment_method = Column(JSONB(none_as_null=True), nullable=True)
    payment_timing = Column(String(length=20), nullable=False, server_default="PAY_ON_DELIVERY")
    payment_status = Column(String(length=16), nullable=False, server_default="UNPAID")
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    items = relationship(
        "OrderItem",
        back_populates="order",
        cascade="all, delete-orphan",
        order_by="OrderItem.created_at",
    )
    events = relationship(
        "OrderEvent",
        back_populates="order",
        cascade="all, delete-orphan",
        order_by="OrderEvent.created_at",
    )
