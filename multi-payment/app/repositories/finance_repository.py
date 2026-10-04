from datetime import datetime, timezone, timedelta
from decimal import Decimal
from typing import Optional

from sqlalchemy import func, select, update, and_
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models.platform_transaction import PlatformTransaction
from app.db.models.tenant_balance import TenantBalance
from app.db.models.payout_request import PayoutRequest
from app.db.models.platform_settings import PlatformSettings, SETTINGS_ROW_ID
from app.core.logging import get_logger

logger = get_logger("finance_repository")


class FinanceRepository:
    def __init__(self, db: AsyncSession):
        self.db = db

    # ── PlatformSettings ──────────────────────────────────────────────────────

    async def get_settings(self) -> PlatformSettings | None:
        return await self.db.get(PlatformSettings, SETTINGS_ROW_ID)

    async def save_settings(self, values: dict, updated_by: str) -> PlatformSettings:
        row = await self.get_settings()
        if row is None:
            row = PlatformSettings(id=SETTINGS_ROW_ID)
            self.db.add(row)
        for key, value in values.items():
            setattr(row, key, value)
        row.updated_by = updated_by
        await self.db.flush()
        await self.db.refresh(row)
        return row

    # ── PlatformTransaction ───────────────────────────────────────────────────

    async def create_transaction(self, tx: PlatformTransaction) -> PlatformTransaction:
        self.db.add(tx)
        await self.db.flush()
        await self.db.refresh(tx)
        return tx

    async def get_transaction_by_payment_id(self, payment_id: str) -> PlatformTransaction | None:
        result = await self.db.execute(
            select(PlatformTransaction).where(PlatformTransaction.payment_id == payment_id)
        )
        return result.scalar_one_or_none()

    async def list_transactions(
        self,
        tenant_id: Optional[int] = None,
        status: Optional[str] = None,
        page: int = 1,
        limit: int = 20,
    ) -> tuple[list[PlatformTransaction], int]:
        q = select(PlatformTransaction)
        if tenant_id is not None:
            q = q.where(PlatformTransaction.tenant_id == tenant_id)
        if status:
            q = q.where(PlatformTransaction.status == status)

        total_q = select(func.count()).select_from(q.subquery())
        total = (await self.db.execute(total_q)).scalar_one()

        q = q.order_by(PlatformTransaction.created_at.desc())
        q = q.offset((page - 1) * limit).limit(limit)
        rows = (await self.db.execute(q)).scalars().all()
        return list(rows), total

    async def get_admin_overview(self) -> dict:
        now = datetime.now(timezone.utc)
        since_30d = now - timedelta(days=30)

        def _agg(col, since=None):
            q = select(func.coalesce(func.sum(col), 0))
            if since:
                q = q.where(PlatformTransaction.created_at >= since)
            return q

        gmv_total = (await self.db.execute(_agg(PlatformTransaction.gross_amount))).scalar_one()
        gmv_30d = (await self.db.execute(_agg(PlatformTransaction.gross_amount, since_30d))).scalar_one()
        rev_total = (await self.db.execute(_agg(PlatformTransaction.platform_net_amount))).scalar_one()
        rev_30d = (await self.db.execute(_agg(PlatformTransaction.platform_net_amount, since_30d))).scalar_one()
        mp_total = (await self.db.execute(_agg(PlatformTransaction.maishapay_fee_amount))).scalar_one()
        mp_30d = (await self.db.execute(_agg(PlatformTransaction.maishapay_fee_amount, since_30d))).scalar_one()

        cnt_30d = (await self.db.execute(
            select(func.count()).select_from(PlatformTransaction).where(PlatformTransaction.created_at >= since_30d)
        )).scalar_one()

        # Payout stats
        payout_paid = (await self.db.execute(
            select(func.coalesce(func.sum(PayoutRequest.amount), 0))
            .where(PayoutRequest.status == "completed")
        )).scalar_one()
        pending_count = (await self.db.execute(
            select(func.count()).select_from(PayoutRequest).where(PayoutRequest.status == "pending")
        )).scalar_one()
        pending_amount = (await self.db.execute(
            select(func.coalesce(func.sum(PayoutRequest.amount), 0))
            .where(PayoutRequest.status == "pending")
        )).scalar_one()

        return {
            "gmv_total": Decimal(str(gmv_total)),
            "gmv_30d": Decimal(str(gmv_30d)),
            "platform_revenue_total": Decimal(str(rev_total)),
            "platform_revenue_30d": Decimal(str(rev_30d)),
            "maishapay_fees_total": Decimal(str(mp_total)),
            "maishapay_fees_30d": Decimal(str(mp_30d)),
            "tenant_payouts_total": Decimal(str(payout_paid)),
            "pending_payouts": int(pending_count),
            "pending_payouts_amount": Decimal(str(pending_amount)),
            "transactions_count_30d": int(cnt_30d),
        }

    async def get_daily_revenue(self, days: int = 30) -> list[dict]:
        since = datetime.now(timezone.utc) - timedelta(days=days)
        q = (
            select(
                func.date(PlatformTransaction.created_at).label("date"),
                func.sum(PlatformTransaction.gross_amount).label("gmv"),
                func.sum(PlatformTransaction.platform_net_amount).label("platform_net"),
                func.sum(PlatformTransaction.tenant_net_amount).label("tenant_net"),
            )
            .where(PlatformTransaction.created_at >= since)
            .group_by(func.date(PlatformTransaction.created_at))
            .order_by(func.date(PlatformTransaction.created_at))
        )
        rows = (await self.db.execute(q)).all()
        return [
            {
                "date": str(r.date),
                "gmv": Decimal(str(r.gmv)),
                "platform_net": Decimal(str(r.platform_net)),
                "tenant_net": Decimal(str(r.tenant_net)),
            }
            for r in rows
        ]

    # ── TenantBalance ─────────────────────────────────────────────────────────

    async def get_balance(self, tenant_id: int) -> TenantBalance | None:
        result = await self.db.execute(
            select(TenantBalance).where(TenantBalance.tenant_id == tenant_id)
        )
        return result.scalar_one_or_none()

    # Tous les mouvements sont des UPDATE atomiques (plusieurs workers uvicorn
    # traitent les paiements en parallèle) : jamais de lecture-modification-
    # écriture en Python. Dans un même UPDATE, chaque expression lit les
    # valeurs d'AVANT la mise à jour.

    async def add_pending(self, tenant_id: int, amount: Decimal, currency: str = "USD") -> None:
        """Paiement en ligne confirmé : fonds bloqués jusqu'à livraison + délai.
        `currency` ne sert qu'à la création de la ligne (devise du 1er revenu)."""
        await self.db.execute(
            pg_insert(TenantBalance)
            .values(tenant_id=tenant_id, pending_amount=amount, currency=currency)
            .on_conflict_do_update(
                index_elements=[TenantBalance.tenant_id],
                set_={
                    TenantBalance.pending_amount: TenantBalance.pending_amount + amount,
                    TenantBalance.updated_at: datetime.now(timezone.utc),
                },
            )
        )

    async def release_pending(self, tenant_id: int, amount: Decimal) -> None:
        """Déblocage : bloqué → disponible, après remboursement des commissions dues."""
        offset = func.least(amount, TenantBalance.commission_due)
        await self.db.execute(
            update(TenantBalance)
            .where(TenantBalance.tenant_id == tenant_id)
            .values(
                pending_amount=TenantBalance.pending_amount - amount,
                available_amount=TenantBalance.available_amount + amount - offset,
                commission_due=TenantBalance.commission_due - offset,
                total_earned=TenantBalance.total_earned + amount,
                updated_at=datetime.now(timezone.utc),
            )
        )

    async def cancel_pending(self, tenant_id: int, amount: Decimal) -> None:
        """Commande annulée avant déblocage : les fonds ne reviennent pas à la boutique."""
        await self.db.execute(
            update(TenantBalance)
            .where(TenantBalance.tenant_id == tenant_id)
            .values(
                pending_amount=TenantBalance.pending_amount - amount,
                updated_at=datetime.now(timezone.utc),
            )
        )

    async def add_commission_due(self, tenant_id: int, amount: Decimal, currency: str = "USD") -> None:
        """Commande payée en espèces à la boutique : la commission est prise sur
        le disponible s'il y en a, le reste devient une dette."""
        taken = func.least(TenantBalance.available_amount, amount)
        await self.db.execute(
            pg_insert(TenantBalance)
            .values(tenant_id=tenant_id, commission_due=amount, currency=currency)
            .on_conflict_do_update(
                index_elements=[TenantBalance.tenant_id],
                set_={
                    TenantBalance.available_amount: TenantBalance.available_amount - taken,
                    TenantBalance.commission_due: TenantBalance.commission_due + amount - taken,
                    TenantBalance.updated_at: datetime.now(timezone.utc),
                },
            )
        )

    async def restore_available_balance(self, tenant_id: int, amount: Decimal) -> None:
        """Versement refusé : le montant revient au disponible (après remboursement
        des commissions dues). Ne touche pas total_earned : ce n'est pas un revenu."""
        offset = func.least(amount, TenantBalance.commission_due)
        await self.db.execute(
            update(TenantBalance)
            .where(TenantBalance.tenant_id == tenant_id)
            .values(
                available_amount=TenantBalance.available_amount + amount - offset,
                commission_due=TenantBalance.commission_due - offset,
                updated_at=datetime.now(timezone.utc),
            )
        )

    # ── Déblocage (worker) ────────────────────────────────────────────────────

    async def list_awaiting_delivery(self, limit: int = 200) -> list[PlatformTransaction]:
        rows = await self.db.execute(
            select(PlatformTransaction)
            .where(
                PlatformTransaction.status == "pending",
                PlatformTransaction.release_at.is_(None),
            )
            .order_by(PlatformTransaction.created_at)
            .limit(limit)
        )
        return list(rows.scalars().all())

    async def list_due_for_release(self, now: datetime, limit: int = 200) -> list[PlatformTransaction]:
        rows = await self.db.execute(
            select(PlatformTransaction)
            .where(
                PlatformTransaction.status == "pending",
                PlatformTransaction.release_at.is_not(None),
                PlatformTransaction.release_at <= now,
            )
            .limit(limit)
        )
        return list(rows.scalars().all())

    async def set_release_at(self, tx_id: str, release_at: datetime) -> None:
        await self.db.execute(
            update(PlatformTransaction)
            .where(PlatformTransaction.id == tx_id, PlatformTransaction.release_at.is_(None))
            .values(release_at=release_at)
        )

    async def transition_pending(self, tx_id: str, new_status: str) -> PlatformTransaction | None:
        """pending → available | cancelled, une seule fois (garde contre les
        workers concurrents). None si déjà traitée."""
        result = await self.db.execute(
            update(PlatformTransaction)
            .where(PlatformTransaction.id == tx_id, PlatformTransaction.status == "pending")
            .values(status=new_status, settled_at=datetime.now(timezone.utc))
            .returning(PlatformTransaction)
        )
        return result.scalar_one_or_none()

    async def deduct_balance(self, tenant_id: int, amount: Decimal) -> TenantBalance:
        """
        Déduit `amount` du solde disponible (lors d'un payout).
        Atomique : la décrémentation et le garde-fou de solde (available_amount >= amount)
        sont faits dans une seule requête UPDATE pour éviter les race conditions
        entre deux payouts concurrents sur le même tenant.
        """
        result = await self.db.execute(
            update(TenantBalance)
            .where(
                TenantBalance.tenant_id == tenant_id,
                TenantBalance.available_amount >= amount,
            )
            .values(
                available_amount=TenantBalance.available_amount - amount,
                updated_at=datetime.now(timezone.utc),
            )
            .returning(TenantBalance)
        )
        balance = result.scalar_one_or_none()
        if balance is None:
            # Soit le tenant n'a pas de solde, soit le solde est insuffisant.
            existing = await self.get_balance(tenant_id)
            if existing is None:
                raise ValueError(f"No balance for tenant_id={tenant_id}")
            raise ValueError(
                f"Insufficient balance for tenant_id={tenant_id} "
                f"(available={existing.available_amount}, requested={amount})"
            )
        return balance

    async def list_balances(self, page: int = 1, limit: int = 20) -> tuple[list[TenantBalance], int]:
        total = (await self.db.execute(select(func.count()).select_from(TenantBalance))).scalar_one()
        q = select(TenantBalance).order_by(TenantBalance.available_amount.desc())
        q = q.offset((page - 1) * limit).limit(limit)
        rows = (await self.db.execute(q)).scalars().all()
        return list(rows), total

    # ── PayoutRequest ─────────────────────────────────────────────────────────

    async def create_payout(self, payout: PayoutRequest) -> PayoutRequest:
        self.db.add(payout)
        await self.db.flush()
        await self.db.refresh(payout)
        return payout

    async def get_payout(self, payout_id: str) -> PayoutRequest | None:
        result = await self.db.execute(
            select(PayoutRequest).where(PayoutRequest.id == payout_id)
        )
        return result.scalar_one_or_none()

    async def list_payouts(
        self,
        tenant_id: Optional[int] = None,
        status: Optional[str] = None,
        page: int = 1,
        limit: int = 20,
    ) -> tuple[list[PayoutRequest], int]:
        q = select(PayoutRequest)
        if tenant_id is not None:
            q = q.where(PayoutRequest.tenant_id == tenant_id)
        if status:
            q = q.where(PayoutRequest.status == status)

        total = (await self.db.execute(select(func.count()).select_from(q.subquery()))).scalar_one()
        q = q.order_by(PayoutRequest.requested_at.desc()).offset((page - 1) * limit).limit(limit)
        rows = (await self.db.execute(q)).scalars().all()
        return list(rows), total

    async def update_payout(self, payout: PayoutRequest) -> PayoutRequest:
        await self.db.flush()
        await self.db.refresh(payout)
        return payout

    async def review_payout_atomic(
        self,
        payout_id: str,
        *,
        new_status: str,
        admin_user_id: str,
        provider_reference: Optional[str] = None,
        admin_notes: Optional[str] = None,
    ) -> PayoutRequest | None:
        """
        Traite un payout de façon atomique : ne met à jour la ligne que si elle est
        encore 'pending'. Le `WHERE status='pending'` + verified rowcount garantit
        qu'un seul reviewer (parmi plusieurs admins concurrents) aboutira.
        Retourne None si le payout n'existe pas ou a déjà été traité.
        """
        values = {
            "status": new_status,
            "processed_by": admin_user_id,
            "processed_at": datetime.now(timezone.utc),
        }
        if provider_reference:
            values["provider_reference"] = provider_reference
        if admin_notes:
            values["admin_notes"] = admin_notes

        result = await self.db.execute(
            update(PayoutRequest)
            .where(
                PayoutRequest.id == payout_id,
                PayoutRequest.status == "pending",
            )
            .values(**values)
            .returning(PayoutRequest)
        )
        payout = result.scalar_one_or_none()
        if payout is not None:
            await self.db.flush()
            await self.db.refresh(payout)
        return payout
