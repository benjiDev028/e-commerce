from sqlalchemy import Column, Text, DateTime, Enum, ForeignKey, text, func
from sqlalchemy.dialects.postgresql import UUID

from app.db.base import Base
from app.enums.moderation import ModerationTargetType, ModerationAction


class ModerationLog(Base):
    __tablename__ = "moderation_log"

    id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )

    admin_id = Column(
        UUID(as_uuid=True),
        nullable=False,
        index=True,
    )

    target_type = Column(
        Enum(ModerationTargetType, values_callable=lambda e: [m.value for m in e]),
        nullable=False,
    )

    target_id = Column(
        UUID(as_uuid=True),
        nullable=False,
        index=True,
    )

    action = Column(
        Enum(ModerationAction, values_callable=lambda e: [m.value for m in e]),
        nullable=False,
    )

    reason = Column(
        Text,
        nullable=False,
    )

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    def __repr__(self):
        return f"<ModerationLog admin={self.admin_id} action={self.action} target={self.target_type}:{self.target_id}>"
