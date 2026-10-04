import httpx
from pydantic import BaseModel, ConfigDict

from app.core.config import settings
from app.core.logging import logger


class TenantNotificationContact(BaseModel):
    model_config = ConfigDict(extra="ignore")

    tenant_id: int
    tenant_name: str
    owner_user_id: str
    status: str


class TenantInvoiceProfile(BaseModel):
    model_config = ConfigDict(extra="ignore")

    tenant_id: int
    name: str
    owner_name: str | None = None
    email: str | None = None
    phone: str | None = None
    website: str | None = None
    rccm_number: str | None = None
    business_type: str | None = None


class TenantClient:
    def __init__(self, base_url: str | None = None):
        self.base_url = (base_url or settings.tenant_url).rstrip("/")

    async def get_notification_contact(self, tenant_id: int) -> TenantNotificationContact | None:
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                response = await client.get(
                    f"{self.base_url}/tenants/{tenant_id}/notification-contact",
                    headers={"X-Internal-Api-Key": settings.internal_api_key},
                )
            if response.status_code == 404:
                return None
            response.raise_for_status()
            return TenantNotificationContact.model_validate(response.json())
        except Exception as exc:
            logger.warning("tenant contact lookup failed tenant_id=%s error=%s", tenant_id, exc)
            return None

    async def get_owner_tenant(self, token: str) -> dict | None:
        """
        Résout le tenant du owner authentifié via le service tenant.

        Source de vérité SERVEUR pour la séparation cross-tenant : le tenant est
        dérivé du JWT du user (Bearer forwardé), jamais d'un header/query fourni
        par le client. Retourne None si le user n'a pas de tenant (404) ou si le
        service tenant est injoignable.
        """
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                response = await client.get(
                    f"{self.base_url}/tenants/me",
                    headers={"Authorization": f"Bearer {token}"},
                )
            if response.status_code == 404:
                return None
            response.raise_for_status()
            return response.json()
        except Exception as exc:
            logger.warning("tenant/me lookup failed error=%s", exc)
            return None

    async def get_invoice_profile(self, tenant_id: int) -> TenantInvoiceProfile | None:
        """Identité du vendeur pour la facture (None si indisponible : la facture
        reste générée avec le nom figé dans la commande)."""
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                response = await client.get(
                    f"{self.base_url}/tenants/{tenant_id}/invoice-profile",
                    headers={"X-Internal-Api-Key": settings.internal_api_key},
                )
            if response.status_code == 404:
                return None
            response.raise_for_status()
            return TenantInvoiceProfile.model_validate(response.json())
        except Exception as exc:
            logger.warning("tenant invoice profile lookup failed tenant_id=%s error=%s", tenant_id, exc)
            return None
