"""
Règlement des boutiques : déblocage des fonds et paiements en espèces.

Order ne publie pas ses changements de statut sur RabbitMQ : payment interroge
donc l'état réel des commandes (API interne d'order) à intervalle régulier.
Ce sondage se rattrape tout seul après une panne, contrairement à un événement
perdu.

Cycle :
0. Paiements en attente : statut réel demandé à MaishaPay (le callback peut
   ne jamais arriver) ; paiements payés mais non comptabilisés ou dont la
   commande n'a pas été prévenue (événement perdu) : rattrapés.
1. Paiements en ligne bloqués : commande livrée → déblocage prévu à
   livraison + délai ; commande annulée → fonds retirés du solde bloqué.
2. Déblocages arrivés à échéance → solde disponible (après remboursement des
   commissions dues).
3. Paiements « à la livraison » non payés en ligne dont la commande est
   livrée → encaissés en espèces par la boutique : commission due.
"""
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from pydantic import TypeAdapter
from sqlalchemy import select, text, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.logging import get_logger
from app.core.order_client import fetch_order_payment_snapshot
from app.db.models.payment import Payment
from app.db.models.platform_transaction import PlatformTransaction
from app.repositories.finance_repository import FinanceRepository
from app.services.finance_service import FinanceService

logger = get_logger("settlement")

# Verrou applicatif : un seul worker uvicorn exécute le cycle à la fois.
_LOCK_ID = 7_402_611
_CASH_LOOKBACK_DAYS = 60
_RECONCILE_LOOKBACK = timedelta(days=2)
_ORDER_SYNC_MAX_ATTEMPTS = 5
_HEAL_GRACE = timedelta(minutes=2)
_datetime = TypeAdapter(datetime)


def _parse_dt(value) -> datetime | None:
    if not value:
        return None
    try:
        return _datetime.validate_python(value)
    except Exception:  # noqa: BLE001
        return None


class SettlementService:
    def __init__(self, db: AsyncSession, fetch_order=fetch_order_payment_snapshot):
        self.db = db
        self.repo = FinanceRepository(db)
        self.fetch_order = fetch_order

    async def run_cycle(self) -> None:
        locked = (await self.db.execute(text("SELECT pg_try_advisory_lock(:id)"), {"id": _LOCK_ID})).scalar()
        if not locked:
            return
        try:
            await self.reconcile_pending_payments()
            await self.heal_paid_payments()
            await self.sync_deliveries()
            await self.release_due()
            await self.collect_cash_on_delivery()
        finally:
            await self.db.execute(text("SELECT pg_advisory_unlock(:id)"), {"id": _LOCK_ID})
            await self.db.commit()

    async def _order(self, order_id: str) -> dict | None:
        try:
            return await self.fetch_order(order_id)
        except Exception as exc:  # noqa: BLE001 — on réessaiera au prochain cycle
            logger.warning("règlement : commande %s illisible : %s", order_id, exc)
            return None

    async def reconcile_pending_payments(self) -> None:
        """Point 1 : sans callback, un paiement n'était confirmé que si quelqu'un
        ouvrait une page. On interroge MaishaPay en arrière-plan."""
        from app.services.payment_service import PaymentService  # import tardif (cycle)

        since = datetime.now(timezone.utc) - _RECONCILE_LOOKBACK
        rows = await self.db.execute(
            select(Payment)
            .where(
                Payment.status == "PENDING",
                Payment.transaction_reference.is_not(None),
                Payment.created_at >= since,
            )
            .limit(100)
        )
        service = PaymentService(self.db)
        for payment in list(rows.scalars().all()):
            try:
                await service._maybe_reconcile(payment)  # throttlé, commit inclus
            except Exception as exc:  # noqa: BLE001
                await self.db.rollback()
                logger.warning("règlement : vérification paiement %s échouée : %s", payment.id, exc)

    async def heal_paid_payments(self) -> None:
        """Point 5 : payment.completed peut se perdre (RabbitMQ indisponible).
        - payé sans transaction finance → transaction créée ;
        - payé mais commande pas marquée payée → événement republié (5 fois max).
        Jamais avant FINANCE_HEAL_SINCE (paiements sandbox de juillet exclus)."""
        from app.core.events import publish_event  # import tardif (cycle)

        since = max(
            _parse_dt(settings.FINANCE_HEAL_SINCE) or datetime.now(timezone.utc),
            datetime.now(timezone.utc) - timedelta(days=3),
        )
        rows = await self.db.execute(
            select(Payment, PlatformTransaction.id)
            .outerjoin(PlatformTransaction, PlatformTransaction.payment_id == Payment.id)
            # Délai de grâce : laisser le consumer normal traiter d'abord.
            .where(
                Payment.status == "PAID",
                Payment.paid_at >= since,
                Payment.paid_at <= datetime.now(timezone.utc) - _HEAL_GRACE,
            )
            .limit(200)
        )
        for payment, tx_id in list(rows.all()):
            meta = dict(payment.metadata_ or {})
            if tx_id is None:
                await FinanceService(self.db).handle_payment_completed(
                    payment_id=str(payment.id),
                    order_id=str(payment.order_id),
                    tenant_id=payment.tenant_id,
                    gross_amount=Decimal(str(payment.amount)),
                    currency=payment.currency,
                    collection="cash" if meta.get("collected") == "cash" else "online",
                )
                logger.warning("règlement : paiement %s comptabilisé en rattrapage", payment.id)

            if meta.get("order_synced") or meta.get("order_sync_attempts", 0) >= _ORDER_SYNC_MAX_ATTEMPTS:
                continue
            order = await self._order(payment.order_id)
            if not order:
                continue
            if order.get("payment_status") == "PAID":
                meta["order_synced"] = True
            else:
                meta["order_sync_attempts"] = meta.get("order_sync_attempts", 0) + 1
                await publish_event("payment.completed", {
                    "order_id": str(payment.order_id),
                    "payment_id": str(payment.id),
                    "amount": str(payment.amount),
                    "currency": payment.currency,
                })
                logger.warning("règlement : commande %s pas encore marquée payée — événement republié", payment.order_id)
            await self.db.execute(update(Payment).where(Payment.id == payment.id).values(metadata_=meta))
            await self.db.commit()

    async def sync_deliveries(self) -> None:
        hold_days = (await FinanceService(self.db).get_settings()).payout_hold_days
        for tx in await self.repo.list_awaiting_delivery():
            order = await self._order(tx.order_id)
            if not order:
                continue
            status = order.get("status")
            if status == "DELIVERED":
                delivered_at = _parse_dt(order.get("delivered_at")) or datetime.now(timezone.utc)
                await self.repo.set_release_at(tx.id, delivered_at + timedelta(days=hold_days))
                await self.db.commit()
            elif status == "CANCELLED":
                if await self.repo.transition_pending(tx.id, "cancelled"):
                    await self.repo.cancel_pending(tx.tenant_id, Decimal(str(tx.tenant_net_amount)))
                    logger.warning(
                        "règlement : commande %s annulée après paiement — %s %s à rembourser au client",
                        tx.order_id, tx.gross_amount, tx.currency,
                    )
                await self.db.commit()

    async def release_due(self, now: datetime | None = None) -> None:
        now = now or datetime.now(timezone.utc)
        for tx in await self.repo.list_due_for_release(now):
            if await self.repo.transition_pending(tx.id, "available"):
                await self.repo.release_pending(tx.tenant_id, Decimal(str(tx.tenant_net_amount)))
                logger.info("règlement : %s %s débloqués tenant=%s", tx.tenant_net_amount, tx.currency, tx.tenant_id)
            await self.db.commit()

    async def collect_cash_on_delivery(self) -> None:
        since = datetime.now(timezone.utc) - timedelta(days=_CASH_LOOKBACK_DAYS)
        rows = await self.db.execute(
            select(Payment)
            .where(
                Payment.payment_timing == "PAY_ON_DELIVERY",
                Payment.status.in_(("UNPAID", "PENDING")),
                Payment.created_at >= since,
            )
            .limit(200)
        )
        for payment in list(rows.scalars().all()):
            order = await self._order(payment.order_id)
            if not order or order.get("status") != "DELIVERED":
                continue
            # Livrée sans paiement en ligne : la boutique a encaissé en espèces.
            marked = await self.db.execute(
                update(Payment)
                .where(Payment.id == payment.id, Payment.status.in_(("UNPAID", "PENDING")))
                .values(
                    status="PAID",
                    paid_at=datetime.now(timezone.utc),
                    metadata_={**(payment.metadata_ or {}), "collected": "cash"},
                )
                .returning(Payment.id)
            )
            if marked.scalar_one_or_none() is None:
                await self.db.commit()
                continue
            # Commit inclus ; la transaction « cash » existe avant l'événement,
            # le consumer finance l'ignorera donc (idempotence par payment_id).
            await FinanceService(self.db).handle_payment_completed(
                payment_id=str(payment.id),
                order_id=str(payment.order_id),
                tenant_id=payment.tenant_id,
                gross_amount=Decimal(str(payment.amount)),
                currency=payment.currency,
                collection="cash",
            )
            from app.core.events import publish_event  # import tardif (cycle d'import)

            await publish_event(
                "payment.completed",
                {
                    "order_id": str(payment.order_id),
                    "payment_id": str(payment.id),
                    "amount": str(payment.amount),
                    "currency": payment.currency,
                },
            )
            logger.info("règlement : commande %s encaissée en espèces", payment.order_id)
