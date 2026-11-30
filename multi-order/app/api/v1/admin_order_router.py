from datetime import date
from uuid import UUID

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies.auth import get_current_user
from app.db.database import get_db
from app.db.schemas.order import AdminOrderListResponse, AdminOrderStatsResponse
from app.enums.order_status import OrderStatus
from app.core.tabular_export import export_response
from app.services.order_export_service import ITEM_COLUMNS, ORDER_COLUMNS, OrderExportService, export_filename
from app.services.order_service import OrderService
from app.services.sales_analytics_service import SalesAnalyticsService

router = APIRouter(prefix="/admin/orders", tags=["admin-orders"])


@router.get("/analytics")
async def admin_sales_analytics(
    days: int = Query(default=30, ge=7, le=365),
    tenant_id: int | None = Query(default=None),
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Statistiques de vente de la plateforme (ou d'une boutique)."""
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Vous n'avez pas l'autorisation d'effectuer cette action.")
    return await SalesAnalyticsService(db).summary(tenant_id, days)


@router.get("/export/{dataset}")
async def export_admin_orders(
    dataset: Literal["orders", "items"],
    format: Literal["csv", "xlsx"] = Query("xlsx"),
    tenant_id: int | None = Query(default=None),
    status_filter: OrderStatus | None = Query(default=None, alias="status"),
    from_date: date | None = Query(default=None, alias="from"),
    to_date: date | None = Query(default=None, alias="to"),
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Commandes ou articles vendus, toutes boutiques, sur une période."""
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Vous n'avez pas l'autorisation d'effectuer cette action.")
    service = OrderExportService(db)
    status_value = status_filter.value if status_filter else None
    if dataset == "orders":
        rows, columns, title = await service.orders(from_date, to_date, tenant_id, status_value), ORDER_COLUMNS, "Commandes"
    else:
        rows, columns, title = await service.items(from_date, to_date, tenant_id, status_value), ITEM_COLUMNS, "Articles vendus"
    return export_response(format, export_filename(dataset, from_date, to_date), columns, rows, title)


@router.get("/attention")
async def get_admin_attention(
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Compteurs « à traiter » de l'admin (pastilles et cloche)."""
    from app.services.attention_service import admin_attention

    OrderService(db)._require_roles(current_user.get("role"), {"admin"})
    return await admin_attention(db)


@router.get("/stats", response_model=AdminOrderStatsResponse)
async def get_admin_order_stats(
    from_date: date | None = Query(default=None, alias="from"),
    to_date: date | None = Query(default=None, alias="to"),
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AdminOrderStatsResponse:
    return await OrderService(db).get_admin_order_stats(
        actor=current_user,
        from_date=from_date,
        to_date=to_date,
    )


@router.get("", response_model=AdminOrderListResponse)
async def list_admin_orders(
    tenant_id: int | None = Query(default=None),
    user_id: UUID | None = Query(default=None),
    status_filter: OrderStatus | None = Query(default=None, alias="status"),
    from_date: date | None = Query(default=None, alias="from"),
    to_date: date | None = Query(default=None, alias="to"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    refund_required: bool = Query(default=False),
    unpaid_delivered: bool = Query(default=False),
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AdminOrderListResponse:
    return await OrderService(db).list_admin_orders(
        actor=current_user,
        tenant_id=tenant_id,
        user_id=user_id,
        status_filter=status_filter,
        from_date=from_date,
        to_date=to_date,
        page=page,
        limit=limit,
        refund_required=refund_required,
        unpaid_delivered=unpaid_delivered,
    )
