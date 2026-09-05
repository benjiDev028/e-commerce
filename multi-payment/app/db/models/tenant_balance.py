from datetime import datetime, timezone

from sqlalchemy import BigInteger, Column, DateTime, Index, Numeric, String

from app.db.base import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class TenantBalance(Base):
    """
    Solde agrégé par tenant. Une seule ligne par tenant_id.
    available_amount = montant disponible pour demande de payout
    total_earned     = cumul historique des tenant_net reversés
    """
    __tablename__ = "tenant_balances"
    __table_args__ = (
        Index("ix_tb_tenant_id", "tenant_id", unique=True),
    )

    id = Column(BigInteger, primary_key=True, autoincrement=True)
    tenant_id = Column(BigInteger, nullable=False, unique=True)
    available_amount = Column(Numeric(12, 2), nullable=False, server_default="0")
    total_earned = Column(Numeric(12, 2), nullable=False, server_default="0")
    currency = Column(String(3), nullable=False, server_default="USD")
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)
