from sqlalchemy import Boolean, Column, Integer, Numeric, ForeignKey, String, text
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import relationship

from app.db.base import Base


class ProductVariant(Base):
    __tablename__ = "product_variants"

    id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )

    product_id = Column(
        UUID(as_uuid=True),
        ForeignKey("products.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    # {"Taille": "M", "Couleur": "Bleu"}
    attrs = Column(JSONB, nullable=False)

    stock = Column(Integer, nullable=False, server_default=text("0"))

    # None = utilise le prix de base du produit
    price = Column(Numeric(12, 2), nullable=True)
    # Référence interne du vendeur (optionnelle)
    sku = Column(String(64), nullable=True)
    # Retirée du produit : désactivée (paniers / commandes gardent la référence)
    is_active = Column(Boolean, nullable=False, server_default=text("true"))

    product = relationship("Product", back_populates="variants")

    def __repr__(self):
        return f"<ProductVariant product_id={self.product_id} attrs={self.attrs}>"
