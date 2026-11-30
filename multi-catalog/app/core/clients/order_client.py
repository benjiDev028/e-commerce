import uuid

import httpx
from fastapi import HTTPException, status

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger("order_client")


async def has_delivered_purchase(user_id: uuid.UUID, product_id: uuid.UUID) -> bool:
    """Le client a-t-il une commande livrée contenant ce produit ? (condition d'un avis)"""
    url = f"{settings.ORDER_SERVICE_URL}/internal/purchases/delivered"
    headers = {"X-Internal-Api-Key": settings.INTERNAL_API_KEY}
    params = {"user_id": str(user_id), "product_id": str(product_id)}
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(url, params=params, headers=headers)
    except httpx.RequestError as e:
        logger.error(f"order_client request_error: {e}")
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Le service des commandes est momentanément indisponible. Réessayez dans un instant.")

    if resp.status_code != 200:
        logger.error(f"order_client unexpected_status={resp.status_code} body={resp.text[:200]}")
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Le service des commandes ne répond pas correctement. Réessayez dans un instant.")
    return bool(resp.json().get("purchased"))
