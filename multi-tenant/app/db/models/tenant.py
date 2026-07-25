import uuid
from datetime import datetime

from sqlalchemy import Column, String, Boolean, DateTime, Enum, Integer, Index, text, func
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy import ForeignKey
from app.db.base import Base  # Base commun à tous les modèles
from app.enums.user_role import UserRole
from app.enums.account_status import AccountStatus



class Tenant(Base):
    __tablename__ = "tenants"

    id = Column(
        Integer,
        primary_key=True,
        autoincrement=True,
        nullable=False,
        index=True,
    )

    user_id = Column(
        UUID(as_uuid=True),
        nullable=False,
        index=True, 
    )


    name = Column(
        String(128),
        unique=True,
        nullable=False,
        index=True,
    )

    description = Column(
        String(255),
        nullable=True,
    )

    categories = Column(JSONB, nullable=False, default=list, server_default="'[]'::jsonb")
    logo_url = Column(String(512), nullable=True)
    banner_url = Column(String(512), nullable=True)

    status = Column(
        Enum(AccountStatus),
        nullable=False,
        server_default=text("'pending'"),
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
    
    def __repr__(self):
        return f"<Tenant {self.name} (owner={self.user_id}, status={self.status})>"