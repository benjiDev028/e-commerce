from datetime import datetime, timezone
import uuid

from sqlalchemy import BigInteger, Column, DateTime, Index, Numeric, String, text

from app.db.base import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class PayoutRequest(Base):
    """
    Demande de retrait d'un tenant vers son compte mobile money.
    """
    __tablename__ = "payout_requests"
    __table_args__ = (
        Index("ix_pr_tenant_id", "tenant_id"),
        Index("ix_pr_status", "status"),
        # Un seul payout "pending" par tenant (fix LOW TOCTOU) — mirror de la
        # migration 005. La contrainte est le garde-fou de la course entre le
        # check pending et la création concurrente.
        Index(
            "ix_pr_tenant_pending_unique",
            "tenant_id",
            unique=True,
            postgresql_where=text("status = 'pending'"),
        ),
    )

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    tenant_id = Column(BigInteger, nullable=False)

    amount = Column(Numeric(12, 2), nullable=False)
    currency = Column(String(3), nullable=False, server_default="USD")

    # pending → processing → completed | rejected
    status = Column(String(16), nullable=False, server_default="pending")

    phone_number = Column(String(20), nullable=True)
    provider = Column(String(32), nullable=False, server_default="maishapay")
    provider_reference = Column(String(255), nullable=True)

    admin_notes = Column(String(512), nullable=True)
    processed_by = Column(String(36), nullable=True)

    requested_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    processed_at = Column(DateTime(timezone=True), nullable=True)
