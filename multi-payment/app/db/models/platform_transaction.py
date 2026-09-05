from datetime import datetime, timezone
import uuid

from sqlalchemy import BigInteger, Column, DateTime, Index, Numeric, String
from sqlalchemy.orm import relationship

from app.db.base import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class PlatformTransaction(Base):
    """
    Enregistre la décomposition financière de chaque paiement confirmé.
    gross_amount = ce que le client a payé
    platform_fee = 8% (commision plateforme brute)
    maishapay_fee = 3.5% (frais absorbés par la plateforme)
    platform_net  = 4.5% (bénéfice réel de la plateforme)
    tenant_net    = 92% (montant reversé au tenant)
    """
    __tablename__ = "platform_transactions"
    __table_args__ = (
        Index("ix_pt_tenant_id", "tenant_id"),
        # Garde-fou d'idempotence (fix #4) : un payment.completed ne doit
        # jamais produire deux transactions. L'unicité empêche le double
        # comptage si RabbitMQ re-livre le message (race sur redeliver).
        Index("ix_pt_payment_id", "payment_id", unique=True),
        Index("ix_pt_status_created", "status", "created_at"),
    )

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    payment_id = Column(String(36), nullable=False, unique=True)
    order_id = Column(String(36), nullable=False)
    tenant_id = Column(BigInteger, nullable=False)

    gross_amount = Column(Numeric(12, 2), nullable=False)
    currency = Column(String(3), nullable=False, server_default="USD")

    platform_fee_pct = Column(Numeric(5, 2), nullable=False)
    platform_fee_amount = Column(Numeric(12, 2), nullable=False)

    maishapay_fee_pct = Column(Numeric(5, 2), nullable=False)
    maishapay_fee_amount = Column(Numeric(12, 2), nullable=False)

    platform_net_amount = Column(Numeric(12, 2), nullable=False)
    tenant_net_amount = Column(Numeric(12, 2), nullable=False)

    # pending → available (après délai de sécurité) → settled (payout effectué) | refunded
    status = Column(String(16), nullable=False, server_default="available")

    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    settled_at = Column(DateTime(timezone=True), nullable=True)
