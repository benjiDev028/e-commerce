from sqlalchemy import (
    Column, String, Text, Integer, Numeric, BigInteger, DateTime, Boolean,
    ForeignKey, Enum, Index, CheckConstraint, text, func,
)
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import relationship

from app.db.base import Base
from app.enums.product_status import ProductStatus
from app.enums.currency import Currency


class Product(Base):
    __tablename__ = "products"

    __table_args__ = (
        CheckConstraint("stock >= 0", name="ck_products_stock_positive"),
        Index("ix_products_category_status_tenant", "category_id", "status", "tenant_id"),
        Index("ix_products_sold_count", "sold_count"),
    )

    id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )

    tenant_id = Column(
        BigInteger,
        nullable=False,
        index=True,
    )

    category_id = Column(
        UUID(as_uuid=True),
        ForeignKey("categories.id"),
        nullable=False,
    )

    title = Column(
        String(200),
        nullable=False,
    )

    description = Column(
        Text,
        nullable=True,
    )

    price = Column(
        Numeric(12, 2),
        nullable=False,
    )

    currency = Column(
        Enum(Currency, values_callable=lambda e: [m.value for m in e]),
        nullable=False,
    )

    stock = Column(
        Integer,
        nullable=False,
        server_default=text("0"),
    )

    # Unités commandées (commandes non annulées) — tri « Populaires », badge « Top vente »
    sold_count = Column(
        Integer,
        nullable=False,
        server_default=text("0"),
    )

    # Alerte email au vendeur quand le stock devient bas (NULL = alerte désactivée)
    low_stock_threshold = Column(Integer, nullable=True)
    # Anti-spam : une seule alerte par passage sous le seuil / par rupture, remis à
    # false dès que le stock remonte au-dessus du seuil / repasse à plus de 0.
    low_stock_alert_sent = Column(Boolean, nullable=False, server_default=text("false"))
    out_of_stock_alert_sent = Column(Boolean, nullable=False, server_default=text("false"))

    # Avis visibles (mis à jour à chaque avis) — moyenne sur 5
    rating_avg = Column(
        Numeric(3, 2),
        nullable=False,
        server_default=text("0"),
    )
    review_count = Column(
        Integer,
        nullable=False,
        server_default=text("0"),
    )

    status = Column(
        Enum(ProductStatus, values_callable=lambda e: [m.value for m in e]),
        nullable=False,
        server_default=text("'ACTIVE'"),
    )

    # Liste d'attributs : [{"name": "Taille", "type": "size", "values": ["S","M","L"]}]
    attributes = Column(JSONB, nullable=True)

    deleted_at = Column(
        DateTime(timezone=True),
        nullable=True,
    )

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    category = relationship("Category", back_populates="products")
    images = relationship("ProductImage", back_populates="product", cascade="all, delete-orphan")
    variants = relationship("ProductVariant", back_populates="product", cascade="all, delete-orphan")

    def __repr__(self):
        return f"<Product {self.title} (tenant={self.tenant_id}, status={self.status})>"
