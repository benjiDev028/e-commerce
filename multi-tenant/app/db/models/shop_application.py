import uuid
from datetime import datetime

from sqlalchemy import Column, String, Text, DateTime, Enum, Integer, ForeignKey, func
from sqlalchemy.dialects.postgresql import UUID, JSONB

from app.db.base import Base
from app.enums.application_status import ApplicationStatus
from app.enums.business_type import BusinessType


class ShopApplication(Base):
    __tablename__ = "shop_applications"

    id = Column(Integer, primary_key=True, autoincrement=True, nullable=False, index=True)

    user_id = Column(UUID(as_uuid=True), nullable=False, index=True)

    shop_name = Column(String(128), nullable=False)
    description = Column(Text, nullable=True)
    categories = Column(JSONB, nullable=False)

    business_type = Column(Enum(BusinessType), nullable=False)
    motivation = Column(Text, nullable=False)
    phone = Column(String(20), nullable=True)
    website = Column(String(255), nullable=True)

    status = Column(
        Enum(ApplicationStatus),
        nullable=False,
        default=ApplicationStatus.pending,
    )
    admin_notes = Column(Text, nullable=True)
    reviewed_by = Column(UUID(as_uuid=True), nullable=True)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)

    tenant_id = Column(Integer, ForeignKey("tenants.id"), nullable=True)

    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    def __repr__(self):
        return f"<ShopApplication {self.shop_name} user={self.user_id} status={self.status}>"
