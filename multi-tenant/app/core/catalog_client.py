"""Appels internes au catalogue."""
import httpx
from fastapi import HTTPException, status

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger("catalog_client")


async def deactivate_products(tenant_id: int) -> int:
    """Masque les articles d'une boutique rouverte. Échec → 503 (pas de réouverture
    avec des prix et stocks d'il y a des mois visibles par les clients)."""
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.post(
                f"{settings.CATALOG_URL.rstrip('/')}/v1/internal/tenants/{tenant_id}/deactivate-products",
                headers={"X-Internal-Api-Key": settings.INTERNAL_API_KEY},
            )
        resp.raise_for_status()
        return int(resp.json().get("deactivated", 0))
    except Exception as exc:  # noqa: BLE001
        logger.error(f"deactivate_products tenant_id={tenant_id} error={exc}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Catalogue injoignable : réouverture impossible pour le moment, réessayez.",
        ) from exc
