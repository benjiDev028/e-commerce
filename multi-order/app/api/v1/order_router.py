from datetime import date
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Body, Depends, Header, Query, Response, status
from app.core.rate_limit import RateLimit
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies.auth import get_current_user, get_order_create_actor, get_order_rollback_actor
from app.db.database import get_db
from app.db.models.order import Order
from app.db.schemas.order import (
    CustomerOrderListResponse,
    OrderActionContext,
    OrderCancelDedicatedRequest,
    OrderCancelDedicatedResponse,
    OrderCancelRequest,
    OrderCreateRead,
    OrderCreateRequest,
    OrderRead,
    OrderStatusUpdateRequest,
    OrderStatusUpdateResponse,
    OrderTransitionRequest,
    TenantOrderListResponse,
    TenantOrderStatsResponse,
)
from app.enums.order_action import OrderAction
from app.enums.order_status import OrderStatus
from app.core.tabular_export import export_response
from app.services.order_export_service import ITEM_COLUMNS, ORDER_COLUMNS, OrderExportService, export_filename
from app.services.invoice_service import InvoiceService
from app.services.sales_analytics_service import SalesAnalyticsService
from app.services.order_service import OrderService

router = APIRouter(prefix="/orders", tags=["orders"])


@router.post("", response_model=OrderCreateRead, status_code=status.HTTP_201_CREATED)
async def create_order(
    data: OrderCreateRequest,
    actor: dict = Depends(get_order_create_actor),
    db: AsyncSession = Depends(get_db),
    # Idempotency (F5) : multi-cart envoie X-Idempotency-Key sur le checkout.
    # Un retry retrouve la commande déjà créée au lieu d'en créer une seconde.
    x_idempotency_key: str | None = Header(default=None, alias="X-Idempotency-Key"),
) -> Order:
    return await OrderService(db).create_order(data, actor=actor, idempotency_key=x_idempotency_key)


@router.get("/me", response_model=CustomerOrderListResponse)
async def list_my_orders(
    status_filter: OrderStatus | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=10, ge=1, le=100),
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> CustomerOrderListResponse:
    return await OrderService(db).list_customer_orders(
        actor=current_user,
        status_filter=status_filter,
        page=page,
        limit=limit,
    )


@router.get("/tenant/stats", response_model=TenantOrderStatsResponse)
async def get_tenant_order_stats(
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> TenantOrderStatsResponse:
    return await OrderService(db).get_tenant_order_stats(actor=current_user)


@router.get("/tenant/attention")
async def get_tenant_attention(
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Compteurs « à traiter » de la boutique (pastilles du tableau de bord)."""
    from app.services.attention_service import tenant_attention

    tenant_id = await OrderService(db)._resolve_owner_tenant_id(current_user)
    return await tenant_attention(db, tenant_id)


@router.get("/tenant/analytics")
async def tenant_sales_analytics(
    days: int = Query(default=30, ge=7, le=365),
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Statistiques de vente de SA boutique, comparées à la période précédente."""
    tenant_id = await OrderService(db)._resolve_owner_tenant_id(current_user)
    return await SalesAnalyticsService(db).summary(tenant_id, days)


@router.get("/tenant/export/{dataset}")
async def export_tenant_orders(
    dataset: Literal["orders", "items"],
    format: Literal["csv", "xlsx"] = Query("xlsx"),
    from_date: date | None = Query(default=None, alias="from"),
    to_date: date | None = Query(default=None, alias="to"),
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Commandes ou articles vendus de SA boutique (owner)."""
    tenant_id = await OrderService(db)._resolve_owner_tenant_id(current_user)
    service = OrderExportService(db)
    if dataset == "orders":
        rows, columns, title = await service.orders(from_date, to_date, tenant_id), ORDER_COLUMNS, "Commandes"
    else:
        rows, columns, title = await service.items(from_date, to_date, tenant_id), ITEM_COLUMNS, "Articles vendus"
    return export_response(format, export_filename(f"boutique-{tenant_id}-{dataset}", from_date, to_date), columns, rows, title)


@router.get("/tenant", response_model=TenantOrderListResponse)
async def list_tenant_orders(
    status_filter: OrderStatus | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    sort: str = Query(default="newest", pattern="^(newest|oldest)$"),
    unpaid_delivered: bool = Query(default=False),
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> TenantOrderListResponse:
    return await OrderService(db).list_tenant_orders(
        actor=current_user,
        status_filter=status_filter,
        page=page,
        limit=limit,
        sort=sort,
        unpaid_delivered=unpaid_delivered,
    )


# Anti-devinette du couple code commande + e-mail
@router.get("/guest/track", response_model=OrderRead, dependencies=[Depends(RateLimit(20, 60))])
async def track_guest_order(
    order_code: str = Query(min_length=8, max_length=8),
    email: str = Query(min_length=3),
    db: AsyncSession = Depends(get_db),
) -> Order:
    """Suivi guest (F7) : commande retrouvée par order_code + email du client.
    Endpoint public — 404 générique si la paire ne matche pas."""
    return await OrderService(db).track_guest_order(order_code=order_code, email=email)


def _pdf_response(number: str, pdf: bytes) -> Response:
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="facture-{number}.pdf"',
            "Cache-Control": "no-store",
        },
    )


@router.get("/guest/invoice", dependencies=[Depends(RateLimit(20, 60))])
async def guest_invoice(
    order_code: str = Query(..., min_length=8, max_length=8),
    email: str = Query(..., min_length=3),
    db: AsyncSession = Depends(get_db),
) -> Response:
    """Facture d'une commande sans compte (même vérification que le suivi)."""
    order = await OrderService(db).track_guest_order(order_code, email)
    number, pdf = await InvoiceService(db).render_pdf(order)
    return _pdf_response(number, pdf)


@router.get("/{order_id}/invoice")
async def order_invoice(
    order_id: UUID,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    """Facture PDF : client de la commande, vendeur ou admin. Commande payée uniquement."""
    service = OrderService(db)
    order = await service.get_order(order_id)
    await service._validate_read_access(order=order, actor=current_user)
    number, pdf = await InvoiceService(db).render_pdf(order)
    return _pdf_response(number, pdf)


@router.get("/{order_id}", response_model=OrderRead)
async def get_order(
    order_id: UUID,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Order:
    return await OrderService(db).get_order_for_actor(order_id, current_user)


@router.patch("/{order_id}/status", response_model=OrderStatusUpdateResponse)
async def update_order_status(
    order_id: UUID,
    data: OrderStatusUpdateRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> OrderStatusUpdateResponse:
    return await OrderService(db).update_order_status(order_id, data, actor=current_user)


@router.patch("/{order_id}/cancel", response_model=OrderCancelDedicatedResponse)
async def cancel_order_dedicated(
    order_id: UUID,
    data: OrderCancelDedicatedRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> OrderCancelDedicatedResponse:
    return await OrderService(db).cancel_order_dedicated(order_id, data, actor=current_user)


@router.post("/{order_id}/transition", response_model=OrderRead)
async def transition_order(
    order_id: UUID,
    data: OrderTransitionRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Order:
    return await OrderService(db).transition_order(order_id, data, actor=current_user)


@router.post("/{order_id}/confirm", response_model=OrderRead)
async def confirm_order(
    order_id: UUID,
    data: OrderActionContext | None = Body(default=None),
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Order:
    context = data or OrderActionContext()
    request = OrderTransitionRequest(
        action=OrderAction.CONFIRM,
        triggered_by=context.triggered_by,
        metadata=context.metadata,
    )
    return await OrderService(db).transition_order(order_id, request, actor=current_user)


@router.post("/{order_id}/ship", response_model=OrderRead)
async def ship_order(
    order_id: UUID,
    data: OrderActionContext | None = Body(default=None),
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Order:
    context = data or OrderActionContext()
    request = OrderTransitionRequest(
        action=OrderAction.SHIP,
        triggered_by=context.triggered_by,
        metadata=context.metadata,
    )
    return await OrderService(db).transition_order(order_id, request, actor=current_user)


@router.post("/{order_id}/deliver", response_model=OrderRead)
async def deliver_order(
    order_id: UUID,
    data: OrderActionContext | None = Body(default=None),
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Order:
    context = data or OrderActionContext()
    request = OrderTransitionRequest(
        action=OrderAction.DELIVER,
        triggered_by=context.triggered_by,
        metadata=context.metadata,
    )
    return await OrderService(db).transition_order(order_id, request, actor=current_user)


@router.post("/{order_id}/cancel", response_model=OrderRead)
async def cancel_order_with_body(
    order_id: UUID,
    data: OrderCancelRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Order:
    return await OrderService(db).cancel_order(order_id, data, actor=current_user)


@router.delete("/{order_id}", status_code=status.HTTP_204_NO_CONTENT)
async def cancel_order(
    order_id: UUID,
    data: OrderCancelRequest | None = Body(default=None),
    actor: dict = Depends(get_order_rollback_actor),
    db: AsyncSession = Depends(get_db),
) -> Response:
    await OrderService(db).cancel_order(order_id, data, actor=actor)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
