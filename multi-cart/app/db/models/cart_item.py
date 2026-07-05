from datetime import datetime
import uuid

from sqlalchemy import Column, DateTime, ForeignKey, Index, Integer, Numeric, String, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import relationship

from app.db.base import Base


class CartItem(Base):
    __tablename__ = "cart_items"
    __table_args__ = (
        Index("ix_cart_items_cart_id", "cart_id"),
        Index("ix_cart_items_cart_product", "cart_id", "tenant_id", "product_id", "option_signature"),
        UniqueConstraint("cart_id", "product_id", "option_signature", name="uq_cart_items_cart_product_options"),
    )

    id = Column(String(length=36), primary_key=True, default=lambda: str(uuid.uuid4()))
    cart_id = Column(String(length=36), ForeignKey("carts.id"), nullable=False)
    tenant_id = Column(Integer, nullable=False)
    product_id = Column(String(length=36), nullable=False)
    variant_id = Column(String(length=36), nullable=True)
    selected_attributes = Column(JSONB, nullable=True)
    option_signature = Column(String(length=255), nullable=False, default="")
    qty = Column(Integer, nullable=False, default=1)
    unit_price_snapshot = Column(Numeric(10, 2), nullable=False)
    title_snapshot = Column(String(length=255), nullable=False)
    image_snapshot = Column(String(length=512), nullable=True)
    currency = Column(String(length=8), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    cart = relationship("Cart", back_populates="items")
