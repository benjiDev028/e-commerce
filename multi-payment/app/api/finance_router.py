from datetime import date
from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from app.db.schemas.finance import (
    AdminFinanceOverview,
    CommissionRead,
    DailyRevenue,
    PayoutRequestCreate,
    PayoutRequestListResponse,
    PayoutRequestRead,
    PayoutReview,
    PlatformSettingsRead,
    PlatformSettingsUpdate,
    PlatformTransactionListResponse,
    TenantBalanceListResponse,
    TenantBalanceRead,
)
from app.core.dependencies.auth import require_owner_tenant, require_roles, get_current_user
from app.services.duplicate_charge_service import DuplicateChargeService
from app.services.finance_service import FinanceService
from app.core.tabular_export import export_response
from app.services.finance_export_service import (
    BALANCE_COLUMNS,
    PAYOUT_COLUMNS,
    TRANSACTION_COLUMNS,
    FinanceExportService,
    filename,
)

router = APIRouter(tags=["finance"])


# ─── Admin ────────────────────────────────────────────────────────────────────

@router.get("/v1/admin/finances/overview", response_model=AdminFinanceOverview)
async def admin_finance_overview(
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_roles("admin")),
):
    return await FinanceService(db).get_admin_overview()


@router.get("/v1/admin/finances/revenue", response_model=list[DailyRevenue])
async def admin_daily_revenue(
    days: int = Query(30, ge=7, le=365),
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_roles("admin")),
):
    return await FinanceService(db).get_daily_revenue(days)


@router.get("/v1/admin/finances/transactions", response_model=PlatformTransactionListResponse)
async def admin_transactions(
    tenant_id: Optional[int] = Query(None),
    status: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_roles("admin")),
):
    return await FinanceService(db).list_admin_transactions(tenant_id, status, page, limit)


@router.get("/v1/admin/finances/balances", response_model=TenantBalanceListResponse)
async def admin_balances(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_roles("admin")),
):
    return await FinanceService(db).list_admin_balances(page, limit)


@router.get("/v1/admin/finances/payouts", response_model=PayoutRequestListResponse)
async def admin_payouts(
    status: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_roles("admin")),
):
    return await FinanceService(db).list_admin_payouts(status, page, limit)


@router.patch("/v1/admin/finances/payouts/{payout_id}/review", response_model=PayoutRequestRead)
async def admin_review_payout(
    payout_id: str,
    data: PayoutReview,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(require_roles("admin")),
):
    return await FinanceService(db).review_payout(
        payout_id=payout_id,
        new_status=data.status,
        admin_user_id=str(current_user["user_id"]),
        provider_reference=data.provider_reference,
        admin_notes=data.admin_notes,
    )


class DuplicateRefundIn(BaseModel):
    ref: str = Field(min_length=1, max_length=128)
    refund_reference: str = Field(min_length=1, max_length=255)


@router.get("/v1/admin/finances/duplicate-charges")
async def admin_duplicate_charges(
    open_only: bool = Query(True),
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_roles("admin")),
) -> list[dict]:
    """Clients débités deux fois (deux tentatives validées) : à rembourser."""
    return await DuplicateChargeService(db).list(open_only=open_only)


@router.post("/v1/admin/finances/duplicate-charges/{payment_id}/refunded")
async def admin_duplicate_refunded(
    payment_id: str,
    data: DuplicateRefundIn,
    db: AsyncSession = Depends(get_db),
    admin: dict = Depends(require_roles("admin")),
) -> dict:
    return await DuplicateChargeService(db).mark_refunded(
        payment_id, data.ref, data.refund_reference, str(admin.get("user_id", "")),
    )


@router.get("/v1/admin/finances/settings", response_model=PlatformSettingsRead)
async def admin_get_settings(
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_roles("admin")),
):
    return await FinanceService(db).get_settings()


@router.patch("/v1/admin/finances/settings", response_model=PlatformSettingsRead)
async def admin_update_settings(
    data: PlatformSettingsUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(require_roles("admin")),
):
    return await FinanceService(db).update_settings(data, admin_user_id=str(current_user["user_id"]))


@router.get("/v1/admin/finances/export/{dataset}")
async def admin_export(
    dataset: Literal["transactions", "payouts", "balances"],
    format: Literal["csv", "xlsx"] = Query("xlsx"),
    date_from: Optional[date] = Query(None),
    date_to: Optional[date] = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(require_roles("admin")),
):
    """Export complet (toutes boutiques) sur une période, pour l'équipe."""
    service = FinanceExportService(db)
    if dataset == "transactions":
        rows, columns, title = await service.transactions(date_from, date_to), TRANSACTION_COLUMNS, "Transactions"
    elif dataset == "payouts":
        rows, columns, title = await service.payouts(date_from, date_to), PAYOUT_COLUMNS, "Versements"
    else:
        rows, columns, title = await service.balances(), BALANCE_COLUMNS, "Soldes boutiques"
    return export_response(format, filename(dataset, date_from, date_to), columns, rows, title)


# ─── Owner ────────────────────────────────────────────────────────────────────

@router.get("/v1/finances/commission", response_model=CommissionRead)
async def current_commission(
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(get_current_user),
):
    rates = await FinanceService(db).get_settings()
    return CommissionRead(
        platform_commission_pct=rates.platform_commission_pct,
        maishapay_fee_pct=rates.maishapay_fee_pct,
        payout_hold_days=rates.payout_hold_days,
        min_payout_amount=rates.min_payout_amount,
    )

# tenant_id est passé explicitement par le frontend (le JWT ne le contient pas).

@router.get("/v1/finances/me/balance", response_model=TenantBalanceRead)
async def owner_balance(
    tenant_id: int = Query(...),
    db: AsyncSession = Depends(get_db),
    _: int = Depends(require_owner_tenant()),
):
    return await FinanceService(db).get_owner_balance(tenant_id)


@router.get("/v1/finances/me/transactions", response_model=PlatformTransactionListResponse)
async def owner_transactions(
    tenant_id: int = Query(...),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    _: int = Depends(require_owner_tenant()),
):
    return await FinanceService(db).list_owner_transactions(tenant_id, page, limit)


@router.get("/v1/finances/me/payouts", response_model=PayoutRequestListResponse)
async def owner_payouts(
    tenant_id: int = Query(...),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    _: int = Depends(require_owner_tenant()),
):
    return await FinanceService(db).list_owner_payouts(tenant_id, page, limit)


@router.post("/v1/finances/me/payouts", response_model=PayoutRequestRead, status_code=201)
async def owner_request_payout(
    data: PayoutRequestCreate,
    tenant_id: int = Query(...),
    db: AsyncSession = Depends(get_db),
    _: int = Depends(require_owner_tenant()),
):
    return await FinanceService(db).request_payout(tenant_id, data)


@router.get("/v1/finances/me/export/{dataset}")
async def owner_export(
    dataset: Literal["transactions", "payouts"],
    tenant_id: int = Query(...),
    format: Literal["csv", "xlsx"] = Query("xlsx"),
    date_from: Optional[date] = Query(None),
    date_to: Optional[date] = Query(None),
    db: AsyncSession = Depends(get_db),
    _: int = Depends(require_owner_tenant()),
):
    """Export des paiements reçus ou des versements de SA boutique."""
    service = FinanceExportService(db)
    if dataset == "transactions":
        rows, columns, title = await service.transactions(date_from, date_to, tenant_id), TRANSACTION_COLUMNS, "Paiements reçus"
    else:
        rows, columns, title = await service.payouts(date_from, date_to, tenant_id), PAYOUT_COLUMNS, "Versements"
    return export_response(format, filename(f"boutique-{tenant_id}-{dataset}", date_from, date_to), columns, rows, title)
