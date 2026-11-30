from sqlalchemy import Column, DateTime, ForeignKey, PrimaryKeyConstraint, func
from sqlalchemy.dialects.postgresql import JSONB, UUID

from app.db.base import Base


class WishlistItem(Base):
    """Produit mis en favori par un utilisateur.

    Le produit vit dans le service catalogue : on garde un aperçu (titre, prix,
    image, boutique) pour afficher la liste sans appel inter-services.
    """

    __tablename__ = "wishlist_items"
    __table_args__ = (PrimaryKeyConstraint("user_id", "product_id", name="pk_wishlist_items"),)

    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    product_id = Column(UUID(as_uuid=True), nullable=False)
    snapshot = Column(JSONB, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
