from datetime import datetime, timezone
import uuid

from sqlalchemy import BigInteger, CheckConstraint, Column, DateTime, ForeignKey, Index, Numeric, String, Text
from sqlalchemy.dialects.postgresql import JSONB

from app.db.base import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class RefundRequest(Base):
    """Demande de remboursement d'une commande (une seule par commande).

    PENDING (le client a signalé un problème, l'admin décide)
      → APPROVED (montant accordé, argent à rendre) | REJECTED
    APPROVED → COMPLETED (l'admin a rendu l'argent, référence notée).
    Commande payée puis annulée : créée directement APPROVED (source=system).
    """
    __tablename__ = "refund_requests"
    __table_args__ = (
        CheckConstraint("status IN ('PENDING','APPROVED','REJECTED','COMPLETED')", name="ck_refund_requests_status"),
        CheckConstraint("source IN ('customer','system')", name="ck_refund_requests_source"),
        CheckConstraint("amount_approved IS NULL OR amount_approved > 0", name="ck_refund_requests_amount_positive"),
        Index("ix_refund_requests_status_created_at", "status", "created_at"),
        Index("ix_refund_requests_tenant_created_at", "tenant_id", "created_at"),
    )

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    order_id = Column(String(36), ForeignKey("orders.id", ondelete="RESTRICT"), nullable=False, unique=True)
    tenant_id = Column(BigInteger, nullable=False)
    user_id = Column(String(36), nullable=True)
    source = Column(String(16), nullable=False, default="customer")
    reason = Column(String(32), nullable=False)
    message = Column(Text, nullable=True)
    photos = Column(JSONB, nullable=False, default=list)       # clés du stockage privé
    order_total = Column(Numeric(12, 2), nullable=False)
    currency = Column(String(3), nullable=False)
    # online : argent détenu par la plateforme (rendu par l'admin via MaishaPay)
    # cash   : payé en espèces au livreur (la boutique rembourse le client)
    payment_mode = Column(String(16), nullable=False, default="online")
    status = Column(String(16), nullable=False, default="PENDING")
    amount_approved = Column(Numeric(12, 2), nullable=True)
    admin_note = Column(Text, nullable=True)
    seller_comment = Column(Text, nullable=True)
    refund_reference = Column(String(255), nullable=True)
    decided_by = Column(String(36), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    decided_at = Column(DateTime(timezone=True), nullable=True)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)
