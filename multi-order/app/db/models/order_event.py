from datetime import datetime, timezone
import uuid

from sqlalchemy import CheckConstraint, Column, DateTime, ForeignKey, Index, String
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import relationship

from app.db.base import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class OrderEvent(Base):
    __tablename__ = "order_events"
    __table_args__ = (
        CheckConstraint(
            "event_type IN ('CREATED', 'PAID', 'CONFIRMED', 'SHIPPED', 'DELIVERED', 'CANCELLED')",
            name="ck_order_events_type",
        ),
        Index("ix_order_events_order_created_at", "order_id", "created_at"),
        Index("ix_order_events_type_created_at", "event_type", "created_at"),
    )

    id = Column(String(length=36), primary_key=True, default=lambda: str(uuid.uuid4()))
    order_id = Column(String(length=36), ForeignKey("orders.id", ondelete="CASCADE"), nullable=False)
    event_type = Column(String(length=32), nullable=False)
    triggered_by = Column(String(length=36), nullable=True)
    metadata_ = Column("metadata", JSONB(none_as_null=True), nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    order = relationship("Order", back_populates="events")
