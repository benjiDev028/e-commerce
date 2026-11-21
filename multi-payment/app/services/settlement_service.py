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
3. Paiements « à la livraison » (toujours en ligne, jamais en espèces) : lien
   fermé si la commande est annulée ; une fois livrée, lien valable 7 jours
   à partir de la livraison et relances du client par e-mail.

Remboursements (réclamations gérées par order) :
- réclamation en attente → les fonds de la boutique restent gelés (pas de
  déblocage) ; le délai de réclamation (7 j) = la retenue des fonds (7 j) ;
- remboursement accordé → part de la boutique réduite en proportion du montant
  rendu (total : transaction annulée). Fonds déjà débloqués (cas rare) : la
  somme est reprise sur le disponible, sinon elle devient une dette.
- order injoignable → on ne débloque rien ce cycle (fail-safe).
"""
from datetime import datetime, timedelta, timezone
from decimal import ROUND_HALF_UP, Decimal

from pydantic import TypeAdapter
from sqlalchemy import select, text, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.logging import get_logger
from app.core.order_client import fetch_order_payment_snapshot, fetch_refunds_for_settlement
from app.db.models.payment import Payment
from app.db.models.platform_transaction import PlatformTransaction
from app.repositories.finance_repository import FinanceRepository
from app.services.finance_service import FinanceService

logger = get_logger("settlement")

# Verrou applicatif : un seul worker uvicorn exécute le cycle à la fois.
_LOCK_ID = 7_402_611
_DELIVERY_LOOKBACK_DAYS = 60
_RECONCILE_LOOKBACK = timedelta(days=2)
_ORDER_SYNC_MAX_ATTEMPTS = 5
_HEAL_GRACE = timedelta(minutes=2)
# Une demande Mobile Money / page carte reste validable « quelques minutes »
# (MaishaPay) : après 1 h, une autre tentative ne peut plus être encaissée.
_DUPLICATE_WINDOW = timedelta(hours=1)
_datetime = TypeAdapter(datetime)


def _parse_dt(value) -> datetime | None:
    if not value:
        return None
    try:
        return _datetime.validate_python(value)
    except Exception:  # noqa: BLE001
        return None


def refund_cut(tenant_net: Decimal, gross: Decimal, refunded: Decimal) -> Decimal:
    """Part retirée à la boutique : proportionnelle au montant rendu au client."""
    if gross <= 0 or refunded >= gross:
        return tenant_net
    return min(tenant_net, (tenant_net * refunded / gross).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


class SettlementService:
    def __init__(self, db: AsyncSession, fetch_order=fetch_order_payment_snapshot,
                 fetch_refunds=fetch_refunds_for_settlement):
        self.db = db
        self.repo = FinanceRepository(db)
        self.fetch_order = fetch_order
        self.fetch_refunds = fetch_refunds

    async def run_cycle(self) -> None:
        locked = (await self.db.execute(text("SELECT pg_try_advisory_lock(:id)"), {"id": _LOCK_ID})).scalar()
        if not locked:
            return
        try:
            await self.reconcile_pending_payments()
            await self.heal_paid_payments()
            await self.check_duplicate_charges()
            await self.sync_deliveries()
            frozen = await self.apply_refunds()
            if frozen is not None:          # order injoignable : rien n'est débloqué
                await self.release_due(frozen)
            await self.follow_delivery_links()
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
                    collection="online",
                    fees=meta.get("fees"),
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

    async def check_duplicate_charges(self, now: datetime | None = None) -> None:
        """Double débit : MaishaPay n'annule pas une ancienne tentative quand on en
        crée une nouvelle. Si le client valide les deux, le paiement est PAID par
        l'une et l'autre est aussi encaissée. Le callback de la seconde peut se
        perdre : on vérifie les autres références pendant _DUPLICATE_WINDOW."""
        from app.services.payment_service import PaymentService  # import tardif (cycle)

        now = now or datetime.now(timezone.utc)
        rows = await self.db.execute(
            select(Payment).where(
                Payment.status == "PAID",
                Payment.paid_at >= now - timedelta(days=2),
            ).limit(200)
        )
        service = PaymentService(self.db)
        for payment in list(rows.scalars().all()):
            meta = payment.metadata_ or {}
            if meta.get("dup_check_done") or meta.get("collected") == "cash":
                continue
            refs = service.other_references(payment)
            provider = service.card if payment.payment_method == "CARD" else service.mobile_money
            try:
                for ref in refs:
                    await service._check_duplicate(provider, payment, ref)
            except Exception as exc:  # noqa: BLE001 — lookup indisponible : prochain cycle
                await self.db.rollback()
                logger.warning("règlement : contrôle double débit %s échoué : %s", payment.id, exc)
                continue
            paid_at = payment.paid_at or now
            if not refs or now - paid_at >= _DUPLICATE_WINDOW:
                payment.metadata_ = {**(payment.metadata_ or {}), "dup_check_done": True}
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
                    remaining = Decimal(str(tx.tenant_net_amount)) - Decimal(str(getattr(tx, "refund_cut", 0) or 0))
                    await self.repo.cancel_pending(tx.tenant_id, remaining)
                    logger.warning(
                        "règlement : commande %s annulée après paiement — %s %s à rembourser au client",
                        tx.order_id, tx.gross_amount, tx.currency,
                    )
                await self.db.commit()

    async def apply_refunds(self) -> set[str] | None:
        """Applique les remboursements accordés à la part des boutiques.
        Retourne les commandes dont les fonds sont gelés (réclamation en attente),
        ou None si order est injoignable."""
        try:
            data = await self.fetch_refunds()
        except Exception as exc:  # noqa: BLE001
            logger.warning("règlement : réclamations illisibles (%s) — aucun déblocage ce cycle", exc)
            return None

        for item in data.get("decided") or []:
            if item.get("payment_mode") != "online" or not item.get("amount_approved"):
                continue   # espèces : la boutique rembourse elle-même le client
            try:
                await self._apply_refund(item)
            except Exception as exc:  # noqa: BLE001
                await self.db.rollback()
                logger.error("règlement : remboursement order=%s non appliqué : %s", item.get("order_id"), exc)
        return set(data.get("frozen_order_ids") or [])

    async def _apply_refund(self, item: dict) -> None:
        tx = (await self.db.execute(
            select(PlatformTransaction)
            .where(
                PlatformTransaction.order_id == str(item["order_id"]),
                PlatformTransaction.collection == "online",
                PlatformTransaction.refunded_amount.is_(None),
            )
            .with_for_update(skip_locked=True)
        )).scalar_one_or_none()
        if tx is None:
            return                     # déjà appliqué, ou pas encore comptabilisé
        refunded = Decimal(str(item["amount_approved"]))
        net, gross = Decimal(str(tx.tenant_net_amount)), Decimal(str(tx.gross_amount))
        cut = refund_cut(net, gross, refunded)

        if tx.status == "pending":
            if cut >= net:
                tx.status, tx.settled_at = "cancelled", datetime.now(timezone.utc)
            await self.repo.cancel_pending(tx.tenant_id, cut)
        elif tx.status == "available":
            # Déjà débloqués : repris sur le disponible, le reste devient une dette
            await self.repo.add_commission_due(tx.tenant_id, cut, tx.currency)
        else:
            cut = Decimal("0")          # annulée : la boutique n'a rien touché
        tx.refunded_amount, tx.refund_cut = refunded, cut
        await self.db.commit()
        logger.warning(
            "règlement : remboursement %s %s order=%s — part boutique réduite de %s (tenant=%s)",
            refunded, tx.currency, tx.order_id, cut, tx.tenant_id,
        )

    async def release_due(self, frozen: set[str] | frozenset = frozenset(), now: datetime | None = None) -> None:
        now = now or datetime.now(timezone.utc)
        for tx in await self.repo.list_due_for_release(now):
            if str(tx.order_id) in frozen:
                continue               # réclamation en attente : fonds gelés
            if await self.repo.transition_pending(tx.id, "available"):
                amount = Decimal(str(tx.tenant_net_amount)) - Decimal(str(getattr(tx, "refund_cut", 0) or 0))
                if amount > 0:
                    await self.repo.release_pending(tx.tenant_id, amount)
                logger.info("règlement : %s %s débloqués tenant=%s", amount, tx.currency, tx.tenant_id)
            await self.db.commit()

    async def follow_delivery_links(self, now: datetime | None = None) -> None:
        """Paiements « à la livraison » encore ouverts. Il n'y a pas d'espèces : le
        client paie toujours avec son lien (Mobile Money ou carte), souvent après
        avoir reçu la commande.
        - commande annulée → lien fermé (EXPIRED) : on n'encaisse plus pour elle ;
        - commande livrée → lien valable PAYMENT_LINK_EXPIRY_DAYS jours à partir de
          la livraison, et relances par e-mail (PAYMENT_REMINDER_DAYS)."""
        from app.core.events import publish_notification_request  # import tardif (cycle)

        now = now or datetime.now(timezone.utc)
        since = now - timedelta(days=_DELIVERY_LOOKBACK_DAYS)
        rows = await self.db.execute(
            select(Payment)
            .where(
                Payment.payment_timing == "PAY_ON_DELIVERY",
                Payment.status.in_(("UNPAID", "PENDING", "FAILED")),
                Payment.payment_link_token.is_not(None),
                Payment.created_at >= since,
            )
            .limit(200)
        )
        for payment in list(rows.scalars().all()):
            meta = dict(payment.metadata_ or {})
            if meta.get("reminders_done"):
                continue
            order = await self._order(payment.order_id)
            if not order:
                continue
            status = order.get("status")
            values: dict = {}
            if status == "CANCELLED":
                values = {"status": "EXPIRED", "payment_link_expires_at": now}
                logger.info("règlement : lien de paiement fermé, commande %s annulée", payment.order_id)
            elif status == "DELIVERED":
                delivered = _parse_dt(meta.get("delivered_at")) or _parse_dt(order.get("delivered_at")) or now
                if not meta.get("delivered_at"):
                    meta["delivered_at"] = delivered.isoformat()
                    values["payment_link_expires_at"] = delivered + timedelta(days=settings.PAYMENT_LINK_EXPIRY_DAYS)
                sent = list(meta.get("reminders_sent") or [])
                due = [d for d in settings.PAYMENT_REMINDER_DAYS
                       if d not in sent and delivered + timedelta(days=d) <= now < delivered + timedelta(days=d + 1)]
                if due:
                    await self._send_reminder(payment, order, delivered, publish_notification_request)
                    sent.extend(due)
                    meta["reminders_sent"] = sent
                if now >= delivered + timedelta(days=max(settings.PAYMENT_REMINDER_DAYS, default=0) + 1):
                    meta["reminders_done"] = True   # plus rien à faire : on ne relit plus la commande
                values["metadata_"] = meta
            else:
                continue
            await self.db.execute(
                update(Payment)
                .where(Payment.id == payment.id, Payment.status.in_(("UNPAID", "PENDING", "FAILED")))
                .values(**values)
            )
            await self.db.commit()

    @staticmethod
    async def _send_reminder(payment: Payment, order: dict, delivered: datetime, publish) -> None:
        meta = payment.metadata_ or {}
        email = meta.get("customer_email")
        if not email or not payment.payment_link_token:
            return
        expires = delivered + timedelta(days=settings.PAYMENT_LINK_EXPIRY_DAYS)
        await publish({
            "event_type": "payment.reminder",
            "template_key": "payment_reminder",
            "locale": "fr",
            "channels": ["email"],
            "recipients": {"email": [email]},
            "variables": {
                "customer_name": meta.get("customer_name") or "Client",
                "order_number": payment.order_code or str(payment.order_id)[-8:].upper(),
                "order_id": str(payment.order_id),
                "amount": str(payment.amount),
                "currency": payment.currency,
                "payment_link": f"{settings.FRONTEND_URL}/paiement/{payment.payment_link_token}",
                "expires_on": expires.strftime("%d/%m/%Y"),
            },
        })
        logger.info("règlement : relance de paiement envoyée commande %s", payment.order_id)
