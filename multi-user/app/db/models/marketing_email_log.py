from sqlalchemy import Column, DateTime, ForeignKey, String, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import UUID
import uuid

from app.db.base import Base


class MarketingEmailLog(Base):
    """Relances déjà envoyées : la contrainte d'unicité (kind, ref) empêche un doublon
    même si la tâche tourne plusieurs fois (ex. ref = panier + date d'activité,
    ou utilisateur + jour pour les alertes favoris)."""

    __tablename__ = "marketing_email_log"
    __table_args__ = (UniqueConstraint("kind", "ref", name="uq_marketing_email_log_kind_ref"),)

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    kind = Column(String(30), nullable=False)
    ref = Column(String(120), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
