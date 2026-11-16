"""Compteurs « à traiter » des tableaux de bord (pastilles rouges et cloche)."""
from datetime import datetime, timedelta, timezone

from sqlalchemy import and_, exists, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.db.models.order import Order
from app.db.models.order_event import OrderEvent
from app.db.models.refund_request import RefundRequest

# Commande que la boutique doit confirmer : payée, ou payable à la livraison
TO_CONFIRM = and_(
    Order.status == "PENDING",
    or_(Order.payment_status == "PAID", Order.payment_timing != "PAY_NOW"),
)


async def _count(db: AsyncSession, model, *conditions) -> int:
    return (await db.execute(select(func.count()).select_from(model).where(*conditions))).scalar_one()


async def tenant_attention(db: AsyncSession, tenant_id: int) -> dict:
    return {
        "orders_to_confirm": await _count(db, Order, Order.tenant_id == tenant_id, TO_CONFIRM),
        "refunds_awaiting_reply": await _count(
            db, RefundRequest, RefundRequest.tenant_id == tenant_id,
            RefundRequest.status == "PENDING", RefundRequest.seller_comment.is_(None),
        ),
    }


async def admin_attention(db: AsyncSession) -> dict:
    late = datetime.now(timezone.utc) - timedelta(hours=settings.order_confirm_admin_alert_hours)
    paid_long_ago = exists().where(
        OrderEvent.order_id == Order.id, OrderEvent.event_type == "PAID", OrderEvent.created_at <= late,
    )
    return {
        "orders_unconfirmed_late": await _count(
            db, Order, Order.status == "PENDING", Order.payment_status == "PAID", paid_long_ago,
        ),
        "orders_refund_required": await _count(
            db, Order, Order.status == "CANCELLED", Order.payment_status == "PAID",
        ),
        "refunds_to_decide": await _count(db, RefundRequest, RefundRequest.status == "PENDING"),
        "refunds_to_pay": await _count(db, RefundRequest, RefundRequest.status == "APPROVED"),
    }
