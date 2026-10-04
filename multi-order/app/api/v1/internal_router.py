"""Internal endpoints — service-to-service only (clé X-Internal-Api-Key)."""
import hmac
from datetime import datetime
from decimal import Decimal
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.logging import get_logger
from app.db.database import get_db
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
    )


def _delivered_at(order) -> datetime | None:
    """Date de l'événement DELIVERED (repli : dernière mise à jour si livrée)."""
    dates = [e.created_at for e in (order.events or []) if e.event_type == "DELIVERED" and e.created_at]
    if dates:
        return max(dates)
    return order.updated_at if order.status == "DELIVERED" else None
