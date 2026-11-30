from datetime import datetime
from decimal import Decimal
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.identity import normalize_drc_mobile


# ─── PlatformTransaction ──────────────────────────────────────────────────────

class PlatformTransactionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    payment_id: str
    order_id: str
    tenant_id: int
    gross_amount: Decimal
    currency: str
    platform_fee_pct: Decimal
    platform_fee_amount: Decimal
    maishapay_fee_pct: Decimal
    maishapay_fee_amount: Decimal
    platform_net_amount: Decimal
    tenant_net_amount: Decimal
    # Frais payés par le client (None = paiement de l'ancien modèle)
    seller_amount: Optional[Decimal] = None
    zariha_fee_pct: Optional[Decimal] = None
    zariha_fee_amount: Optional[Decimal] = None
    status: str  # pending | available | cancelled | cash
    collection: str = "online"  # online | cash
    release_at: Optional[datetime] = None
    created_at: datetime
    settled_at: Optional[datetime] = None


class PlatformTransactionListResponse(BaseModel):
    data: list[PlatformTransactionRead]
    total: int
    page: int
    limit: int


# ─── TenantBalance ────────────────────────────────────────────────────────────

class TenantBalanceRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    tenant_id: int
    available_amount: Decimal
    total_earned: Decimal
    pending_amount: Decimal = Decimal("0")
    commission_due: Decimal = Decimal("0")
    currency: str
    updated_at: datetime


class TenantBalanceListResponse(BaseModel):
    data: list[TenantBalanceRead]
    total: int


# ─── PayoutRequest ────────────────────────────────────────────────────────────

class PayoutRequestCreate(BaseModel):
    amount: Decimal = Field(gt=0)
    phone_number: str
    currency: str = "USD"

    @field_validator("phone_number", mode="before")
    @classmethod
    def validate_phone(cls, v):
        phone = normalize_drc_mobile(v)
        if not phone:
            raise ValueError("Numéro mobile money requis")
        return phone


class PayoutRequestRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    tenant_id: int
    amount: Decimal
    currency: str
    status: str
    phone_number: Optional[str] = None
    provider: str
    provider_reference: Optional[str] = None
    admin_notes: Optional[str] = None
    processed_by: Optional[str] = None
    requested_at: datetime
    processed_at: Optional[datetime] = None


class PayoutRequestListResponse(BaseModel):
    data: list[PayoutRequestRead]
    total: int
    page: int
    limit: int


class PayoutReview(BaseModel):
    status: str  # "completed" | "rejected"
    # OBLIGATOIRE quand status="completed" (fix LOW #3) : référence du virement
    # hors-ligne, preuve que l'argent a réellement quitté la plateforme.
    provider_reference: Optional[str] = None
    admin_notes: Optional[str] = None


# ─── Admin overview ───────────────────────────────────────────────────────────

class AdminFinanceOverview(BaseModel):
    gmv_total: Decimal            # Volume brut total
    gmv_30d: Decimal              # Volume brut 30 derniers jours
    platform_revenue_total: Decimal   # platform_net cumulé
    platform_revenue_30d: Decimal
    maishapay_fees_total: Decimal
    maishapay_fees_30d: Decimal
    tenant_payouts_total: Decimal     # montant déjà payé aux tenants
    pending_payouts: int              # nb demandes de payout en attente
    pending_payouts_amount: Decimal
    transactions_count_30d: int


class DailyRevenue(BaseModel):
    date: str
    gmv: Decimal
    platform_net: Decimal
    tenant_net: Decimal


# ─── PlatformSettings ─────────────────────────────────────────────────────────

class CommissionRead(BaseModel):
    """Conditions affichées à la boutique."""
    platform_commission_pct: Decimal
    maishapay_fee_pct: Decimal
    payout_hold_days: int
    min_payout_amount: Decimal


class PlatformSettingsRead(BaseModel):
    platform_commission_pct: Decimal
    maishapay_fee_pct: Decimal
    payout_hold_days: int = 7
    min_payout_amount: Decimal = Decimal("10")
    updated_by: Optional[str] = None
    updated_at: Optional[datetime] = None


class PlatformSettingsUpdate(BaseModel):
    # Commission 0 % autorisée : les frais de paiement sont à la charge de la
    # boutique (déduits de son net), la plateforme ne perd jamais d'argent.
    platform_commission_pct: Decimal = Field(ge=0, le=50, decimal_places=2)
    maishapay_fee_pct: Decimal = Field(ge=0, le=20, decimal_places=2)
    payout_hold_days: int = Field(ge=0, le=60)
    min_payout_amount: Decimal = Field(ge=0, le=10000, decimal_places=2)
