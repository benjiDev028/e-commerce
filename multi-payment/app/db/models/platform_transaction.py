from datetime import datetime, timezone
import uuid

from sqlalchemy import BigInteger, Column, DateTime, Index, Numeric, String
from sqlalchemy.orm import relationship

from app.db.base import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class PlatformTransaction(Base):
    """
    Décomposition financière d'un paiement confirmé (taux figés au paiement).
    Modèle « frais client » (seller_amount renseigné) :
    gross_amount  = ce que le client a payé (prix vendeur + frais de service)
    seller_amount = prix vendeur ; platform_fee = commission boutique sur ce prix
    maishapay_fee = frais MaishaPay (payés par le client via le prix affiché)
    zariha_fee    = part Zariha des frais client
    platform_net  = platform_fee + zariha_fee
    tenant_net    = seller_amount - platform_fee

    Ancien modèle (seller_amount NULL) :
    platform_net  = platform_fee
    tenant_net    = gross - platform_fee - maishapay_fee

    collection : "online" (MaishaPay, fonds détenus par la plateforme) ou
    "cash" (payé à la livraison, encaissé par la boutique → commission due).
    status (online) : pending → available (livraison + délai) | cancelled.
    status (cash)   : cash.
    """
    __tablename__ = "platform_transactions"
    __table_args__ = (
        Index("ix_pt_tenant_id", "tenant_id"),
        # Garde-fou d'idempotence (fix #4) : un payment.completed ne doit
        # jamais produire deux transactions. L'unicité empêche le double
        # comptage si RabbitMQ re-livre le message (race sur redeliver).
        Index("ix_pt_payment_id", "payment_id", unique=True),
        Index("ix_pt_status_created", "status", "created_at"),
        Index("ix_pt_status_release", "status", "release_at"),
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

    # Frais client (modèle du 2026-11-21) : NULL pour les paiements de l'ancien modèle.
    seller_amount = Column(Numeric(12, 2), nullable=True)      # prix vendeur (avant commission)
    zariha_fee_pct = Column(Numeric(5, 2), nullable=True)
    zariha_fee_amount = Column(Numeric(12, 2), nullable=True)  # part Zariha des frais client

    platform_net_amount = Column(Numeric(12, 2), nullable=False)
    tenant_net_amount = Column(Numeric(12, 2), nullable=False)

    status = Column(String(16), nullable=False, server_default="pending")
    collection = Column(String(16), nullable=False, server_default="online")
    # Déblocage prévu : livraison + délai (null tant que non livrée).
    release_at = Column(DateTime(timezone=True), nullable=True)
    # Remboursement client appliqué : montant rendu et part retirée à la boutique
    refunded_amount = Column(Numeric(12, 2), nullable=True)
    refund_cut = Column(Numeric(12, 2), nullable=False, server_default="0", default=0)

    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    settled_at = Column(DateTime(timezone=True), nullable=True)
