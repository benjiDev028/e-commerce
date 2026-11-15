"""Routes internes (appels entre services, clé X-Internal-Api-Key)."""
import secrets
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.db.database import get_db
from app.services.payment_service import PaymentService

router = APIRouter(prefix="/v1/internal/payments", tags=["internal"], include_in_schema=False)


def require_internal_key(x_internal_api_key: str = Header(default="")) -> None:
    expected = settings.INTERNAL_API_KEY
    if not expected or not secrets.compare_digest(x_internal_api_key, expected):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Accès refusé")


@router.get("/order/{order_id}/status", dependencies=[Depends(require_internal_key)])
async def order_payment_status(order_id: UUID, db: AsyncSession = Depends(get_db)) -> dict:
    """État réel du paiement d'une commande, vérifié chez MaishaPay s'il est en
    attente. Utilisé par l'expiration des commandes avant d'en annuler une."""
    service = PaymentService(db)
    payment = await service.repository.get_by_order_id(str(order_id))
    if not payment:
        return {"status": None, "last_activity_at": None}
    await service._maybe_reconcile(payment, force=True)
    meta = payment.metadata_ or {}
    last = meta.get("last_attempt_at") or (payment.updated_at or payment.created_at).isoformat()
    return {"status": payment.status, "last_activity_at": last}


@router.get("/tenants/{tenant_id}/closure-check", dependencies=[Depends(require_internal_key)])
async def tenant_closure_check(tenant_id: int, db: AsyncSession = Depends(get_db)) -> dict:
    """Argent encore dû à une boutique : appelé par tenant-service avant de la fermer."""
    from app.db.models.payout_request import PayoutRequest
    from app.db.models.tenant_balance import TenantBalance

    balance = (await db.execute(
        select(TenantBalance).where(TenantBalance.tenant_id == tenant_id)
    )).scalar_one_or_none()
    payouts = (await db.execute(
        select(func.count()).select_from(PayoutRequest).where(
            PayoutRequest.tenant_id == tenant_id, PayoutRequest.status == "pending",
        )
    )).scalar_one()
    return {
        "available_amount": str(balance.available_amount if balance else 0),
        "pending_amount": str(balance.pending_amount if balance else 0),
        "currency": (balance.currency if balance else "USD"),
        "pending_payouts": payouts,
    }
