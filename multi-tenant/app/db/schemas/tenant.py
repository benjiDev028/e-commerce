# app/db/schemas/tenant.py

from pydantic import BaseModel, EmailStr, Field
from typing import Optional
from datetime import datetime
from enum import Enum
import uuid
from app.enums.account_status import AccountStatus



# -------------------------
# READ MODEL (API response)
# -------------------------
class TenantPublicRead(BaseModel):
    id: int
    name: str
    description: Optional[str] = None
    categories: list[str] = []
    status: AccountStatus
    logo_url: Optional[str] = None
    banner_url: Optional[str] = None

    model_config = {"from_attributes": True}


class TenantNotificationContact(BaseModel):
    tenant_id: int
    tenant_name: str
    owner_user_id: uuid.UUID
    owner_email: Optional[str] = None
    status: AccountStatus


class TenantInvoiceProfile(BaseModel):
    """Identité du vendeur imprimée sur les factures (service order)."""
    tenant_id: int
    name: str
    owner_name: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    website: Optional[str] = None
    rccm_number: Optional[str] = None
    business_type: Optional[str] = None


class TenantRead(BaseModel):
    id: int
    name: str
    description: Optional[str] = None
    categories: list[str] = []
    status: AccountStatus
    user_id: uuid.UUID
    logo_url: Optional[str] = None
    banner_url: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


# -------------------------
# CREATE MODEL 
# -------------------------
class TenantUpdateOwner(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    categories: Optional[list[str]] = None

class TenantUpdateAdmin(BaseModel) :
    name:str
    description : Optional[str]=None


class TenantUpdateStatus(BaseModel) :
    status:AccountStatus


class TenantListResponse(BaseModel):
    data: list[TenantRead]
    total: int
    page: int
    limit: int


class TenantStatsResponse(BaseModel):
    total: int
    active: int
    pending: int
    suspended: int
    deleted: int


class TenantPublicListItem(BaseModel):
    id: int
    name: str
    description: Optional[str] = None
    categories: list[str] = []
    logo_url: Optional[str] = None
    banner_url: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class TenantPublicListResponse(BaseModel):
    data: list[TenantPublicListItem]
    total: int
    page: int
    limit: int
