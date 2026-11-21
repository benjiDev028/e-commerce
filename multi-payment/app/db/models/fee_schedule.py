from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, Index, Integer, Numeric, String

from app.db.base import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class FeeSchedule(Base):
    """
    Grille des frais payés par le client, versionnée (jamais modifiée ni supprimée
    une fois en vigueur). Le taux applicable est la dernière ligne dont
    effective_from est passée ; une ligne future est un changement programmé
    (annulable tant qu'il n'a pas pris effet).

    maishapay_pct : frais de paiement MaishaPay (% du montant débité)
    zariha_pct    : frais de service Zariha (% du prix vendeur)
    Voir app/services/pricing.py pour la formule.
    """
    __tablename__ = "fee_schedules"
    __table_args__ = (Index("ix_fee_schedules_effective_from", "effective_from"),)

    id = Column(Integer, primary_key=True, autoincrement=True)
    maishapay_pct = Column(Numeric(5, 2), nullable=False)
    zariha_pct = Column(Numeric(5, 2), nullable=False)
    effective_from = Column(DateTime(timezone=True), nullable=False)
    note = Column(String(255), nullable=True)
    created_by = Column(String(64), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
