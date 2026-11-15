"""Fermeture d'une boutique : ce qui reste dû ou en cours (order + payment)."""
from decimal import Decimal

import httpx
from fastapi import HTTPException, status

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger("closure_client")


def _money(value: Decimal, currency: str) -> str:
    text = f"{value:,.2f}".replace(",", " ").replace(".", ",")
    return f"{text} $" if currency == "USD" else f"{text} {currency}"


def _plural(n: int, one: str, many: str) -> str:
    return f"{n} {one if n == 1 else many}"


async def closure_blockers(tenant_id: int) -> list[str]:
    """Raisons lisibles qui empêchent la fermeture. [] = fermeture possible.

    Un service injoignable bloque aussi (503) : on ne ferme jamais à l'aveugle."""
    headers = {"X-Internal-Api-Key": settings.INTERNAL_API_KEY}
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            pay = await client.get(
                f"{settings.PAYMENT_URL.rstrip('/')}/v1/internal/payments/tenants/{tenant_id}/closure-check",
                headers=headers,
            )
            order = await client.get(
                f"{settings.ORDER_URL.rstrip('/')}/internal/tenants/{tenant_id}/closure-check",
                headers=headers,
            )
        pay.raise_for_status()
        order.raise_for_status()
        p, o = pay.json(), order.json()
    except Exception as exc:
        logger.error("closure check failed tenant_id=%s error=%s", tenant_id, exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Impossible de vérifier le solde et les commandes de la boutique. Réessayez dans un instant.",
        ) from exc

    currency = p.get("currency") or "USD"
    available = Decimal(str(p.get("available_amount") or 0))
    pending = Decimal(str(p.get("pending_amount") or 0))
    blockers: list[str] = []
    if available > 0:
        blockers.append(f"{_money(available, currency)} à verser au vendeur")
    if pending > 0:
        blockers.append(f"{_money(pending, currency)} pas encore débloqués (commandes payées récemment)")
    if p.get("pending_payouts"):
        blockers.append(_plural(p["pending_payouts"], "demande de versement en cours", "demandes de versement en cours"))
    if o.get("orders_in_progress"):
        blockers.append(_plural(o["orders_in_progress"], "commande non livrée", "commandes non livrées"))
    if o.get("recently_delivered"):
        blockers.append(_plural(o["recently_delivered"], "commande livrée récemment (réclamation encore possible)",
                                "commandes livrées récemment (réclamation encore possible)"))
    if o.get("open_refunds"):
        blockers.append(_plural(o["open_refunds"], "réclamation ouverte", "réclamations ouvertes"))
    return blockers
