"""Exports financiers (CSV / Excel) pour l'équipe et pour les boutiques."""
from datetime import date, datetime, time, timedelta, timezone
from typing import Optional

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.logging import get_logger
from app.core.tabular_export import Column
from app.db.models.payout_request import PayoutRequest
from app.db.models.platform_transaction import PlatformTransaction
from app.db.models.tenant_balance import TenantBalance

logger = get_logger("finance_export")

MAX_ROWS = 50_000

TX_STATUS = {"pending": "Bloqué", "available": "Disponible", "cancelled": "Annulé (à rembourser)", "cash": "Espèces"}
COLLECTION = {"online": "En ligne", "cash": "Espèces à la livraison"}
PAYOUT_STATUS = {"pending": "En attente", "completed": "Versé", "rejected": "Refusé"}

TRANSACTION_COLUMNS = [
    Column("created_at", "Date", "datetime"),
    Column("tenant_id", "ID boutique", "int"),
    Column("tenant_name", "Boutique"),
    Column("order_id", "Commande"),
    Column("collection", "Encaissement"),
    Column("status", "Statut"),
    Column("gross_amount", "Montant brut", "money", total=True),
    Column("platform_fee_pct", "Commission %", "pct"),
    Column("platform_fee_amount", "Commission", "money", total=True),
    Column("maishapay_fee_pct", "Frais paiement %", "pct"),
    Column("maishapay_fee_amount", "Frais paiement", "money", total=True),
    Column("tenant_net_amount", "Net boutique", "money", total=True),
    Column("currency", "Devise"),
    Column("release_at", "Déblocage prévu", "datetime"),
    Column("settled_at", "Débloqué / annulé le", "datetime"),
]
PAYOUT_COLUMNS = [
    Column("requested_at", "Demandé le", "datetime"),
    Column("tenant_id", "ID boutique", "int"),
    Column("tenant_name", "Boutique"),
    Column("amount", "Montant", "money", total=True),
    Column("currency", "Devise"),
    Column("status", "Statut"),
    Column("phone_number", "Numéro Mobile Money"),
    Column("provider_reference", "Référence du virement"),
    Column("admin_notes", "Note"),
    Column("processed_at", "Traité le", "datetime"),
    Column("processing_hours", "Délai de traitement (h)", "int"),
]
BALANCE_COLUMNS = [
    Column("tenant_id", "ID boutique", "int"),
    Column("tenant_name", "Boutique"),
    Column("available_amount", "Disponible", "money", total=True),
    Column("pending_amount", "Bloqué", "money", total=True),
    Column("commission_due", "Commissions dues", "money", total=True),
    Column("total_earned", "Total gagné", "money", total=True),
    Column("currency", "Devise"),
    Column("updated_at", "Mis à jour le", "datetime"),
]


def period(date_from: Optional[date], date_to: Optional[date]) -> tuple[Optional[datetime], Optional[datetime]]:
    """Bornes UTC inclusives : du début de date_from à la fin de date_to."""
    start = datetime.combine(date_from, time.min, tzinfo=timezone.utc) if date_from else None
    end = datetime.combine(date_to, time.min, tzinfo=timezone.utc) + timedelta(days=1) if date_to else None
    return start, end


def filename(prefix: str, date_from: Optional[date], date_to: Optional[date]) -> str:
    span = f"{date_from or 'debut'}_{date_to or date.today()}"
    return f"zariha-{prefix}-{span}"


class FinanceExportService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self._names: dict[int, str] = {}

    async def _tenant_name(self, tenant_id: int) -> str:
        """Nom public de la boutique (service tenant), repli « Boutique #id »."""
        if tenant_id not in self._names:
            name = f"Boutique #{tenant_id}"
            try:
                async with httpx.AsyncClient(timeout=3.0) as client:
                    resp = await client.get(f"{settings.TENANT_URL}/tenants/{tenant_id}/public")
                if resp.status_code == 200:
                    name = resp.json().get("name") or name
            except Exception as exc:  # noqa: BLE001 — l'export ne doit pas échouer pour un nom
                logger.warning("nom boutique indisponible tenant_id=%s: %s", tenant_id, exc)
            self._names[tenant_id] = name
        return self._names[tenant_id]

    async def transactions(self, date_from=None, date_to=None, tenant_id: Optional[int] = None) -> list[dict]:
        start, end = period(date_from, date_to)
        q = select(PlatformTransaction).order_by(PlatformTransaction.created_at)
        if start:
            q = q.where(PlatformTransaction.created_at >= start)
        if end:
            q = q.where(PlatformTransaction.created_at < end)
        if tenant_id is not None:
            q = q.where(PlatformTransaction.tenant_id == tenant_id)
        rows = (await self.db.execute(q.limit(MAX_ROWS))).scalars().all()
        return [
            {
                "created_at": t.created_at, "tenant_id": t.tenant_id,
                "tenant_name": await self._tenant_name(t.tenant_id), "order_id": t.order_id,
                "collection": COLLECTION.get(t.collection, t.collection),
                "status": TX_STATUS.get(t.status, t.status),
                "gross_amount": t.gross_amount, "platform_fee_pct": t.platform_fee_pct,
                "platform_fee_amount": t.platform_fee_amount, "maishapay_fee_pct": t.maishapay_fee_pct,
                "maishapay_fee_amount": t.maishapay_fee_amount, "tenant_net_amount": t.tenant_net_amount,
                "currency": t.currency, "release_at": t.release_at, "settled_at": t.settled_at,
            }
            for t in rows
        ]

    async def payouts(self, date_from=None, date_to=None, tenant_id: Optional[int] = None) -> list[dict]:
        start, end = period(date_from, date_to)
        q = select(PayoutRequest).order_by(PayoutRequest.requested_at)
        if start:
            q = q.where(PayoutRequest.requested_at >= start)
        if end:
            q = q.where(PayoutRequest.requested_at < end)
        if tenant_id is not None:
            q = q.where(PayoutRequest.tenant_id == tenant_id)
        rows = (await self.db.execute(q.limit(MAX_ROWS))).scalars().all()
        return [
            {
                "requested_at": p.requested_at, "tenant_id": p.tenant_id,
                "tenant_name": await self._tenant_name(p.tenant_id), "amount": p.amount,
                "currency": p.currency, "status": PAYOUT_STATUS.get(p.status, p.status),
                "phone_number": p.phone_number, "provider_reference": p.provider_reference,
                "admin_notes": p.admin_notes, "processed_at": p.processed_at,
                "processing_hours": int((p.processed_at - p.requested_at).total_seconds() // 3600)
                if p.processed_at and p.requested_at else None,
            }
            for p in rows
        ]

    async def balances(self) -> list[dict]:
        rows = (await self.db.execute(select(TenantBalance).order_by(TenantBalance.tenant_id))).scalars().all()
        return [
            {
                "tenant_id": b.tenant_id, "tenant_name": await self._tenant_name(b.tenant_id),
                "available_amount": b.available_amount, "pending_amount": b.pending_amount,
                "commission_due": b.commission_due, "total_earned": b.total_earned,
                "currency": b.currency, "updated_at": b.updated_at,
            }
            for b in rows
        ]
