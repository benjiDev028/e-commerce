from datetime import datetime
import enum
import uuid

from sqlalchemy import Column, DateTime, Index, String, text
from sqlalchemy.orm import relationship

from app.db.base import Base


class CartStatus(str, enum.Enum):
    ACTIVE = "ACTIVE"
    MERGED = "MERGED"
    COMPLETED = "COMPLETED"


class Cart(Base):
    __tablename__ = "carts"
    __table_args__ = (
        Index(
            "uq_carts_active_user",
            "user_id",
            unique=True,
            postgresql_where=text("status = 'ACTIVE' AND user_id IS NOT NULL"),
        ),
        Index("ix_carts_status_updated_at", "status", "updated_at"),
    )

    id = Column(String(length=36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(length=36), nullable=True)
    cart_token = Column(String(length=128), unique=True, nullable=True)
    status = Column(String(length=32), nullable=False, default=CartStatus.ACTIVE.value)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    items = relationship("CartItem", back_populates="cart", cascade="all, delete-orphan")
