from datetime import datetime, timezone
import uuid

from sqlalchemy import BigInteger, CheckConstraint, Column, DateTime, Index, Numeric, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import relationship

from app.db.base import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Payment(Base):
    __tablename__ = "payments"
    __table_args__ = (
        CheckConstraint(
            # UNDECIDED : paiement à la livraison, mode choisi sur le lien au moment de payer
            "payment_method IN ('MOBILE_MONEY','CARD','UNDECIDED')",
            name="ck_payments_payment_method",
        ),
        CheckConstraint(
            "payment_timing IN ('PAY_NOW','PAY_ON_DELIVERY')",
            name="ck_payments_payment_timing",
        ),
        CheckConstraint(
            "status IN ('UNPAID','PENDING','PAID','FAILED','EXPIRED')",
            name="ck_payments_status",
        ),
        Index("ix_payments_order_id", "order_id"),
        Index("ix_payments_status_created_at", "status", "created_at"),
        Index("ix_payments_tenant_id", "tenant_id"),
        Index("ix_payments_transaction_reference", "transaction_reference"),
    )

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    order_id = Column(String(36), nullable=False, unique=True)
    user_id = Column(String(36), nullable=True)
    tenant_id = Column(BigInteger, nullable=False)
    amount = Column(Numeric(12, 2), nullable=False)
    currency = Column(String(3), nullable=False)
    payment_method = Column(String(16), nullable=False)
    payment_timing = Column(String(20), nullable=False)
    status = Column(String(16), nullable=False, server_default="UNPAID")
    provider = Column(String(32), nullable=False, server_default="maishapay")
    provider_reference = Column(String(255), nullable=True)
    # Référence qu'ON envoie à MaishaPay (idempotence + matching callbacks v2/v3).
    # MaishaPay retourne sa transactionId dans provider_reference ci-dessus.
    transaction_reference = Column(String(128), nullable=True)
    # Lien réutilisable MaishaPay pour la carte (v3) — renvoyé dans l'email.
    payment_page_url = Column(Text, nullable=True)
    # Payloads bruts reçus/renvoyés (carte : donnes jamais PAN/CVV).
    raw_request = Column(JSONB(none_as_null=True), nullable=True)
    raw_response = Column(JSONB(none_as_null=True), nullable=True)
    phone_number = Column(String(20), nullable=True)
    operator = Column(String(32), nullable=True)
    expires_at = Column(DateTime(timezone=True), nullable=True)
    paid_at = Column(DateTime(timezone=True), nullable=True)
    metadata_ = Column(JSONB(none_as_null=True), nullable=True)
    order_code = Column(String(8), nullable=True)
    payment_link_token = Column(String(64), nullable=True, unique=True)
    payment_link_expires_at = Column(DateTime(timezone=True), nullable=True)
    payment_link_accessed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    events = relationship(
        "PaymentEvent",
        back_populates="payment",
        cascade="all, delete-orphan",
        order_by="PaymentEvent.created_at",
    )
