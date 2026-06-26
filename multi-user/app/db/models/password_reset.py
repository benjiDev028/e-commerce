from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Index, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func, text

from app.db.base import Base


class PasswordReset(Base):
    __tablename__ = "password_resets"

    id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )

    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    # SHA-256 du code à 6 chiffres — jamais le code brut en DB
    code_hash = Column(String(64), nullable=False)

    is_used = Column(Boolean, nullable=False, server_default=text("false"))

    expires_at = Column(DateTime(timezone=True), nullable=False)

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    __table_args__ = (
        Index("ix_password_resets_user_id", "user_id"),
        Index("ix_password_resets_code_hash", "code_hash"),
    )

    def __repr__(self):
        return f"<PasswordReset user_id={self.user_id} used={self.is_used}>"
