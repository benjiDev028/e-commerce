import httpx
from fastapi import HTTPException, status
from pydantic import BaseModel, ConfigDict

from app.core.config import settings
from app.core.logging import logger


class TenantPublicSnapshot(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: int
    name: str
    status: str


class TenantClient:
    def __init__(self, base_url: str | None = None):
        self.base_url = (base_url or settings.tenant_url).rstrip("/")

    async def get_public_tenant(self, tenant_id: int) -> TenantPublicSnapshot:
        url = f"{self.base_url}/tenants/{tenant_id}/public"

        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                response = await client.get(url)
        except httpx.RequestError as exc:
            logger.error(f"Tenant request failed tenant_id={tenant_id}: {exc}")
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Le service des boutiques est momentanément indisponible. Réessayez dans un instant.",
            ) from exc

        if response.status_code == status.HTTP_404_NOT_FOUND:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Boutique introuvable.",
            )

        if response.status_code >= 400:
            logger.error(
                f"Tenant error tenant_id={tenant_id} status={response.status_code}"
            )
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Le service des boutiques ne répond pas correctement. Réessayez dans un instant.",
            )

        return TenantPublicSnapshot.model_validate(response.json())
