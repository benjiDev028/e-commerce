from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, Integer, Numeric, String

from app.db.base import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


SETTINGS_ROW_ID = 1


class PlatformSettings(Base):
    """
    Réglages financiers de la plateforme, modifiables depuis le dashboard admin.
    Une seule ligne (id=1). Chaque PlatformTransaction fige les taux appliqués :
    un changement ne vaut que pour les paiements suivants.
    """
    __tablename__ = "platform_settings"

    id = Column(Integer, primary_key=True)
    platform_commission_pct = Column(Numeric(5, 2), nullable=False)
    maishapay_fee_pct = Column(Numeric(5, 2), nullable=False)
    # Jours de blocage des fonds après livraison (réclamations client).
    payout_hold_days = Column(Integer, nullable=False, server_default="7")
    min_payout_amount = Column(Numeric(12, 2), nullable=False, server_default="10")
    updated_by = Column(String(64), nullable=True)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)
