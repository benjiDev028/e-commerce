"""Internal endpoints — service-to-service only (clé X-Internal-Api-Key)."""
import hmac
from datetime import datetime
from decimal import Decimal
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.logging import get_logger
from app.db.database import get_db
from app.db.models.order import Order
from app.db.models.order_item import OrderItem
from app.enums.order_status import OrderStatus
from app.services.order_service import OrderService

router = APIRouter(prefix="/internal", tags=["internal"], include_in_schema=False)
logger = get_logger("internal_router")


def require_internal_key(
    x_internal_api_key: str = Header(default="", alias="X-Internal-Api-Key"),
) -> None:
    """Rejette tout appel /internal sans la clé partagée (fail-closed en prod)."""
    expected = settings.internal_api_key
    if not expected:
        if settings.environment.lower() in ("production", "prod"):
            logger.error("SECURITY INTERNAL_API_KEY manquant en production — appel /internal rejeté")
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Non autorisé")
        # Dev : clé non configurée → fail-open (tests locaux).
        return
    if not x_internal_api_key or not hmac.compare_digest(expected, x_internal_api_key):
        logger.warning("SECURITY internal_key_invalide")
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Non autorisé")


class OrderPaymentSnapshot(BaseModel):
    """Données de référence d'une commande pour initier son paiement."""
    order_id: str
    order_code: str
    user_id: str | None
    tenant_id: int
    total: Decimal
    currency: str
    status: str
    payment_status: str
    # Date de livraison : point de départ du délai de blocage des fonds (payment).
    delivered_at: datetime | None = None
    # Frais client figés à la commande (None = ancien modèle) : payment les copie
    # dans le paiement pour la répartition boutique / Zariha / MaishaPay.
    seller_subtotal: Decimal | None = None
    service_fee_amount: Decimal | None = None
    maishapay_fee_pct: Decimal | None = None
    zariha_fee_pct: Decimal | None = None
    fee_schedule_id: int | None = None


@router.get("/orders/{order_id}/payment-snapshot", response_model=OrderPaymentSnapshot)
async def get_order_payment_snapshot(
    order_id: UUID,
    _: None = Depends(require_internal_key),
    db: AsyncSession = Depends(get_db),
) -> OrderPaymentSnapshot:
    """Appelé par payment-service : le montant à encaisser vient d'ici, jamais du client."""
    order = await OrderService(db).get_order(order_id)
    return OrderPaymentSnapshot(
        order_id=str(order.id),
        order_code=order.order_code,
        user_id=order.user_id,
        tenant_id=order.tenant_id,
        total=order.total,
        currency=order.currency,
        status=order.status,
        payment_status=order.payment_status,
        delivered_at=_delivered_at(order),
        seller_subtotal=order.seller_subtotal,
        service_fee_amount=order.service_fee_amount,
        maishapay_fee_pct=order.maishapay_fee_pct,
        zariha_fee_pct=order.zariha_fee_pct,
        fee_schedule_id=order.fee_schedule_id,
    )


def _delivered_at(order) -> datetime | None:
    """Date de l'événement DELIVERED (repli : dernière mise à jour si livrée)."""
    dates = [e.created_at for e in (order.events or []) if e.event_type == "DELIVERED" and e.created_at]
    if dates:
        return max(dates)
    return order.updated_at if order.status == "DELIVERED" else None


class DeliveredPurchase(BaseModel):
    """Achat livré : condition pour laisser un avis sur le produit."""
    purchased: bool
    order_id: str | None = None


@router.get("/purchases/delivered", response_model=DeliveredPurchase)
async def get_delivered_purchase(
    user_id: UUID,
    product_id: UUID,
    _: None = Depends(require_internal_key),
    db: AsyncSession = Depends(get_db),
) -> DeliveredPurchase:
    """Appelé par catalog-service avant d'enregistrer un avis client."""
    stmt = (
        select(Order.id)
        .join(OrderItem, OrderItem.order_id == Order.id)
        .where(
            Order.user_id == str(user_id),
            Order.status == OrderStatus.DELIVERED.value,
            OrderItem.product_id == str(product_id),
        )
        .order_by(Order.created_at.desc())
        .limit(1)
    )
    order_id = (await db.execute(stmt)).scalar_one_or_none()
    return DeliveredPurchase(purchased=order_id is not None, order_id=order_id)


class RefundSettlementItem(BaseModel):
    order_id: str
    status: str
    amount_approved: Decimal | None = None
    order_total: Decimal
    currency: str
    payment_mode: str


class RefundSettlementResponse(BaseModel):
    """Pour le règlement des boutiques (payment) :
    - frozen_order_ids : réclamation en attente → fonds de la boutique gelés ;
    - decided : remboursements accordés récemment → part de la boutique réduite."""
    frozen_order_ids: list[str]
    decided: list[RefundSettlementItem]


@router.get("/refunds/settlement", response_model=RefundSettlementResponse)
async def refunds_for_settlement(
    days: int = 30,
    _: None = Depends(require_internal_key),
    db: AsyncSession = Depends(get_db),
) -> RefundSettlementResponse:
    from datetime import timedelta, timezone

    from app.db.models.refund_request import RefundRequest

    since = datetime.now(timezone.utc) - timedelta(days=max(1, min(days, 365)))
    frozen = (await db.execute(
        select(RefundRequest.order_id).where(RefundRequest.status == "PENDING")
    )).scalars().all()
    decided = (await db.execute(
        select(RefundRequest).where(
            RefundRequest.status.in_(("APPROVED", "COMPLETED")),
            RefundRequest.decided_at >= since,
        )
    )).scalars().all()
    return RefundSettlementResponse(
        frozen_order_ids=list(frozen),
        decided=[
            RefundSettlementItem(
                order_id=r.order_id, status=r.status, amount_approved=r.amount_approved,
                order_total=r.order_total, currency=r.currency, payment_mode=r.payment_mode,
            )
            for r in decided
        ],
    )


class TenantClosureCheck(BaseModel):
    """Ce qui empêche de fermer une boutique côté commandes."""
    orders_in_progress: int        # en attente, confirmées ou expédiées
    recently_delivered: int        # livrées depuis moins de REFUND_CLAIM_DAYS (réclamation possible)
    open_refunds: int              # réclamations en attente ou accordées non terminées


@router.get("/tenants/{tenant_id}/closure-check", response_model=TenantClosureCheck)
async def tenant_closure_check(
    tenant_id: int,
    _: None = Depends(require_internal_key),
    db: AsyncSession = Depends(get_db),
) -> TenantClosureCheck:
    """Appelé par tenant-service avant de fermer une boutique."""
    from datetime import timedelta, timezone

    from sqlalchemy import func
    from sqlalchemy.orm import selectinload

    from app.db.models.refund_request import RefundRequest

    in_progress = (await db.execute(
        select(func.count()).select_from(Order).where(
            Order.tenant_id == tenant_id,
            Order.status.in_((OrderStatus.PENDING.value, OrderStatus.CONFIRMED.value, OrderStatus.SHIPPED.value)),
        )
    )).scalar_one()

    since = datetime.now(timezone.utc) - timedelta(days=settings.refund_claim_days)
    delivered = (await db.execute(
        select(Order).options(selectinload(Order.events)).where(
            Order.tenant_id == tenant_id,
            Order.status == OrderStatus.DELIVERED.value,
            Order.updated_at >= since,
        )
    )).scalars().all()
    recent = sum(1 for o in delivered if (_delivered_at(o) or o.updated_at) >= since)

    refunds = (await db.execute(
        select(func.count()).select_from(RefundRequest).where(
            RefundRequest.tenant_id == tenant_id,
            RefundRequest.status.in_(("PENDING", "APPROVED")),
        )
    )).scalar_one()

    return TenantClosureCheck(orders_in_progress=in_progress, recently_delivered=recent, open_refunds=refunds)
