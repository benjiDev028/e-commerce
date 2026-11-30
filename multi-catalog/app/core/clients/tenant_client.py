import httpx
from fastapi import HTTPException, status

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger("tenant_client")


async def get_tenant_for_owner(bearer_token: str) -> dict:
    url = f"{settings.TENANT_SERVICE_URL}/v1/tenants/me"
    headers = {"Authorization": f"Bearer {bearer_token}"}

    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(url, headers=headers)
    except httpx.RequestError as e:
        logger.error(f"tenant_client request_error: {e}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Le service des boutiques est momentanément indisponible. Réessayez dans un instant.",
        )

    if resp.status_code == 404:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Aucune boutique n'est associée à ce compte.",
        )

    if resp.status_code != 200:
        logger.error(f"tenant_client unexpected_status={resp.status_code} body={resp.text}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Le service des boutiques ne répond pas correctement. Réessayez dans un instant.",
        )

    return resp.json()


async def get_tenant_public(tenant_id: int) -> dict | None:
    """Retourne {id, name, status} si le tenant existe et est actif, None sinon."""
    url = f"{settings.TENANT_SERVICE_URL}/v1/tenants/{tenant_id}/public"

    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(url)
    except httpx.RequestError as e:
        logger.error(f"tenant_client get_tenant_public request_error tenant_id={tenant_id}: {e}")
        return None

    if resp.status_code == 404:
        return None

    if resp.status_code != 200:
        logger.error(f"tenant_client get_tenant_public unexpected_status={resp.status_code} tenant_id={tenant_id}")
        return None

    return resp.json()


async def get_notification_contact(tenant_id: int) -> dict | None:
    """{tenant_id, tenant_name, owner_user_id, owner_email, status} ou None si injoignable/introuvable.
    Service-to-service : nécessite INTERNAL_API_KEY."""
    url = f"{settings.TENANT_SERVICE_URL}/v1/tenants/{tenant_id}/notification-contact"
    headers = {"X-Internal-Api-Key": settings.INTERNAL_API_KEY}

    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(url, headers=headers)
    except httpx.RequestError as e:
        logger.error(f"tenant_client get_notification_contact request_error tenant_id={tenant_id}: {e}")
        return None

    if resp.status_code != 200:
        logger.error(
            f"tenant_client get_notification_contact unexpected_status={resp.status_code} tenant_id={tenant_id}"
        )
        return None

    return resp.json()


async def list_public_tenants(max_pages: int = 50) -> list[dict]:
    """Toutes les boutiques actives (liste publique paginée) ; [] si le service est injoignable."""
    tenants: list[dict] = []
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            for page in range(1, max_pages + 1):
                resp = await client.get(
                    f"{settings.TENANT_SERVICE_URL}/v1/tenants/public", params={"page": page, "limit": 200}
                )
                if resp.status_code != 200:
                    logger.error(f"tenant_client list_public_tenants unexpected_status={resp.status_code}")
                    break
                body = resp.json()
                tenants.extend(body.get("data", []))
                if len(tenants) >= body.get("total", 0) or not body.get("data"):
                    break
    except httpx.RequestError as e:
        logger.error(f"tenant_client list_public_tenants request_error: {e}")
    return tenants
