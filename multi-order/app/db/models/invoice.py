from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String

from app.db.base import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Invoice(Base):
    """Facture d'une commande payée. Numéro définitif (FA-AAAA-000001), attribué
    une seule fois à la première émission, jamais réutilisé."""
    __tablename__ = "invoices"

    id = Column(Integer, primary_key=True)
    order_id = Column(String(36), ForeignKey("orders.id", ondelete="RESTRICT"), nullable=False, unique=True)
    number = Column(String(32), nullable=False, unique=True)
    issued_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
