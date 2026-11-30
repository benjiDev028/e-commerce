"""Internal endpoints — service-to-service only (clé X-Internal-Api-Key)."""
import hmac
from datetime import datetime, timedelta
from decimal import Decimal

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core import fee_rates
from app.services.pricing import client_unit_price
from app.core.config import settings
from app.core.logging import logger
from app.db.database import get_db
from app.db.models.cart import Cart
from app.db.models.cart_item import CartItem
from app.enums.cart_status import CartStatus

router = APIRouter(prefix="/internal", tags=["internal"], include_in_schema=False)


def require_internal_key(
    x_internal_api_key: str = Header(default="", alias="X-Internal-Api-Key"),
) -> None:
    """Rejette tout appel /internal sans la clé partagée (fail-closed en prod)."""
    expected = settings.internal_api_key
    if not expected:
        if settings.environment.lower() in ("production", "prod"):
            logger.error("SECURITY INTERNAL_API_KEY manquant en production — appel /internal rejeté")
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Non autorisé")
        return
    if not x_internal_api_key or not hmac.compare_digest(expected, x_internal_api_key):
        logger.warning("SECURITY internal_key_invalide")
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Non autorisé")


class AbandonedCartItem(BaseModel):
    product_id: str
    title: str
    image: str | None
    qty: int
    unit_price: Decimal  # prix affiché au client (frais inclus) : utilisé dans l'e-mail de relance
    currency: str


class AbandonedCart(BaseModel):
    cart_id: str
    user_id: str
    last_activity: datetime
    items: list[AbandonedCartItem]


@router.get("/carts/abandoned", response_model=list[AbandonedCart])
async def list_abandoned_carts(
    idle_hours: int = Query(24, ge=1, le=720),
    max_idle_hours: int = Query(72, ge=1, le=720),
    limit: int = Query(200, ge=1, le=1000),
    _: None = Depends(require_internal_key),
    db: AsyncSession = Depends(get_db),
) -> list[AbandonedCart]:
    """Paniers de clients connectés, non vides, sans activité depuis idle_hours
    (et pas plus de max_idle_hours). Appelé par user-service pour les relances.

    Ajouter un article ne touche pas la ligne du panier : la dernière activité est
    la plus récente entre le panier et ses articles.
    """
    now = datetime.utcnow()  # colonnes DateTime naïves, en UTC
    last_item = (
        select(CartItem.cart_id, func.max(CartItem.created_at).label("last_item_at"))
        .group_by(CartItem.cart_id)
        .subquery()
    )
    last_activity = func.greatest(Cart.updated_at, last_item.c.last_item_at)
    stmt = (
        select(Cart, last_activity.label("last_activity"))
        .join(last_item, last_item.c.cart_id == Cart.id)
        .where(
            Cart.status == CartStatus.ACTIVE.value,
            Cart.user_id.isnot(None),
            last_activity <= now - timedelta(hours=idle_hours),
            last_activity > now - timedelta(hours=max_idle_hours),
        )
        .options(selectinload(Cart.items))
        .order_by(last_activity)
        .limit(limit)
    )
    rows = (await db.execute(stmt)).all()
    rates = fee_rates.current()
    return [
        AbandonedCart(
            cart_id=cart.id,
            user_id=cart.user_id,
            last_activity=activity,
            items=[
                AbandonedCartItem(
                    product_id=i.product_id, title=i.title_snapshot, image=i.image_snapshot,
                    qty=i.qty, unit_price=client_unit_price(i.unit_price_snapshot, rates.maishapay_pct, rates.zariha_pct),
                    currency=i.currency,
                )
                for i in cart.items
            ],
        )
        for cart, activity in rows
    ]
