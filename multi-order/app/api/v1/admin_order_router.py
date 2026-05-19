from datetime import date
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies.auth import get_current_user
from app.db.database import get_db
from app.db.schemas.order import AdminOrderListResponse, AdminOrderStatsResponse
from app.enums.order_status import OrderStatus
from app.services.order_service import OrderService

router = APIRouter(prefix="/admin/orders", tags=["admin-orders"])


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
    )
