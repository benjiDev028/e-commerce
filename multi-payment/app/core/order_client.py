"""Client HTTP vers le service order — appels internes uniquement."""
from decimal import Decimal

import httpx
from fastapi import HTTPException, status

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger("order_client")


async def fetch_order_payment_snapshot(order_id: str) -> dict:
    """Montant, devise, boutique et propriétaire de la commande, lus chez order.

    Source de vérité du paiement : rien de tout cela ne doit venir du client.
    Fail-closed — si order est injoignable, on refuse d'initier le paiement.
    """
    url = f"{settings.ORDER_URL}/internal/orders/{order_id}/payment-snapshot"
    headers = {"X-Internal-Api-Key": settings.INTERNAL_API_KEY}
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(url, headers=headers)
    except httpx.RequestError as exc:
        logger.error("Order service injoignable order_id=%s: %s", order_id, exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Service commandes indisponible, réessayez",
        ) from exc

    if resp.status_code == 404:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Commande introuvable")
    if resp.status_code != 200:
        logger.error(
            "Order snapshot order_id=%s status=%s: %s", order_id, resp.status_code, resp.text,
        )
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Service commandes indisponible, réessayez",
        )

    snapshot = resp.json()
    snapshot["total"] = Decimal(str(snapshot["total"]))
    return snapshot
