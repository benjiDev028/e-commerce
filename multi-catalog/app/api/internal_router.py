"""Internal endpoints — service-to-service only.

Authentification par secret partagé (header X-Internal-Api-Key).
En dev (clé non configurée) : fail-open pour ne pas bloquer les tests locaux.
En production : fail-closed — la clé est obligatoire (voir config).
"""
import hmac
import uuid
from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, Header, HTTPException, status
from app.db.schemas.product import ClientPriceMixin
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.clients.tenant_client import get_notification_contact
from app.core.notification_client import NotificationClient
from app.db.database import get_db
from app.db.models.product import Product
from app.enums.product_status import ProductStatus
from app.repositories.product_repository import ProductRepository
from app.core.logging import get_logger

logger = get_logger("internal_router")

router = APIRouter(prefix="/internal", tags=["internal"])


def require_internal_key(
    x_internal_api_key: str = Header(default="", alias="X-Internal-Api-Key"),
) -> None:
    """Rejette tout appel /internal sans la clé partagée (fail-closed en prod)."""
    expected = settings.INTERNAL_API_KEY
    if not expected:
        if settings.ENVIRONMENT.lower() in ("production", "prod"):
            logger.error("SECURITY INTERNAL_API_KEY manquant en production — appel /internal rejeté")
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Non autorisé")
        # Dev : clé non configurée → fail-open (tests locaux).
        return
    if not x_internal_api_key or not hmac.compare_digest(expected, x_internal_api_key):
        logger.warning("SECURITY internal_key_invalide")
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Non autorisé")


class StockDecrementItem(BaseModel):
    product_id: uuid.UUID
    qty: int = Field(gt=0)
    variant_id: Optional[uuid.UUID] = None


@router.post("/products/stock/decrement", status_code=204)
async def decrement_stock(
    items: list[StockDecrementItem],
    _: None = Depends(require_internal_key),
    db: AsyncSession = Depends(get_db),
):
    """Décrémente le stock de plusieurs produits. Appelé par cart-service après checkout."""
    if not items:
        return

    repo = ProductRepository(db)
    try:
        alerts = await repo.decrement_stock_batch(
            [{"product_id": item.product_id, "qty": item.qty, "variant_id": item.variant_id} for item in items]
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(e))
    except RuntimeError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))

    for alert in alerts:
        await _send_stock_alert(alert)


async def _send_stock_alert(alert: dict) -> None:
    """Best-effort : une alerte stock bas/rupture ne doit jamais faire échouer la commande."""
    try:
        contact = await get_notification_contact(alert["tenant_id"])
        if not contact or not contact.get("owner_email"):
            return
        notifications = NotificationClient()
        if alert["type"] == "out_of_stock":
            await notifications.send_out_of_stock_alert(
                product=alert,
                owner_email=contact.get("owner_email"),
                owner_name=None,
                tenant_name=contact.get("tenant_name"),
            )
        else:
            await notifications.send_low_stock_alert(
                product=alert,
                owner_email=contact.get("owner_email"),
                owner_name=None,
                tenant_name=contact.get("tenant_name"),
            )
    except Exception as exc:  # noqa: BLE001
        logger.error(f"stock_alert_failed product_id={alert.get('product_id')} error={exc}")


@router.post("/products/stock/restore", status_code=204)
async def restore_stock(
    items: list[StockDecrementItem],
    _: None = Depends(require_internal_key),
    db: AsyncSession = Depends(get_db),
):
    """Réincrémente le stock après annulation de commande. Appelé par order-service."""
    if not items:
        return

    repo = ProductRepository(db)
    try:
        await repo.restore_stock_batch(
            [{"product_id": item.product_id, "qty": item.qty, "variant_id": item.variant_id} for item in items]
        )
    except RuntimeError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


class ProductLookupRequest(BaseModel):
    ids: list[uuid.UUID] = Field(default_factory=list, max_length=500)


class ProductLookupItem(ClientPriceMixin):
    id: uuid.UUID
    title: str
    price: Decimal
    currency: str
    stock: int
    available: bool


@router.post("/products/lookup", response_model=list[ProductLookupItem])
async def lookup_products(
    data: ProductLookupRequest,
    _: None = Depends(require_internal_key),
    db: AsyncSession = Depends(get_db),
):
    """Prix et stock actuels d'une liste de produits. Appelé par user-service
    (alertes favoris : baisse de prix, retour en stock). Produits supprimés absents."""
    if not data.ids:
        return []
    rows = (await db.execute(
        select(Product.id, Product.title, Product.price, Product.currency, Product.stock, Product.status)
        .where(Product.id.in_(data.ids), Product.deleted_at.is_(None))
    )).all()
    return [
        ProductLookupItem(
            id=r.id, title=r.title, price=r.price, currency=r.currency.value if hasattr(r.currency, "value") else r.currency,
            stock=r.stock, available=r.status == ProductStatus.active,
        )
        for r in rows
    ]


@router.post("/tenants/{tenant_id}/deactivate-products")
async def deactivate_tenant_products(
    tenant_id: int,
    _: None = Depends(require_internal_key),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Boutique rouverte : ses anciens articles repassent masqués (INACTIVE).
    Le vendeur vérifie prix et stock avant de les remettre en ligne. Appelé par tenant."""
    from sqlalchemy import update

    result = await db.execute(
        update(Product)
        .where(Product.tenant_id == tenant_id, Product.status == ProductStatus.active, Product.deleted_at.is_(None))
        .values(status=ProductStatus.inactive)
    )
    await db.commit()
    logger.info(f"deactivate_tenant_products tenant_id={tenant_id} count={result.rowcount}")
    return {"deactivated": result.rowcount}
