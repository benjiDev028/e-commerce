from datetime import datetime, timezone
import uuid

from sqlalchemy import CheckConstraint, Column, DateTime, ForeignKey, Index, Integer, Numeric, String
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import relationship

from app.db.base import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class OrderItem(Base):
    __tablename__ = "order_items"
    __table_args__ = (
        CheckConstraint("qty > 0", name="ck_order_items_qty_positive"),
        CheckConstraint("unit_price_snapshot >= 0", name="ck_order_items_unit_price_non_negative"),
        CheckConstraint("line_total = unit_price_snapshot * qty", name="ck_order_items_line_total_matches_qty"),
        Index("ix_order_items_order_id", "order_id"),
        Index("ix_order_items_product_id", "product_id"),
    )

    id = Column(String(length=36), primary_key=True, default=lambda: str(uuid.uuid4()))
    order_id = Column(String(length=36), ForeignKey("orders.id", ondelete="CASCADE"), nullable=False)
    product_id = Column(String(length=36), nullable=False)
    variant_id = Column(String(length=36), nullable=True)
    selected_attributes = Column(JSONB, nullable=True)
    title_snapshot = Column(String(length=255), nullable=False)
    image_snapshot = Column(String(length=512), nullable=True)
    unit_price_snapshot = Column(Numeric(12, 2), nullable=False)  # prix client (frais inclus)
    seller_unit_price = Column(Numeric(12, 2), nullable=True)     # prix vendeur (NULL = ancien modèle)
    qty = Column(Integer, nullable=False)
    line_total = Column(Numeric(12, 2), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    order = relationship("Order", back_populates="items")
