from datetime import datetime, timezone

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models.payment import Payment
from app.db.models.payment_event import PaymentEvent


class PaymentRepository:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def create(self, payment: Payment) -> Payment:
        self.db.add(payment)
        await self.db.flush()
        await self.db.refresh(payment)
        return payment

    async def get_by_id(self, payment_id: str) -> Payment | None:
        result = await self.db.execute(
            select(Payment).where(Payment.id == payment_id)
        )
        return result.scalar_one_or_none()

    async def lock(self, payment: Payment) -> Payment:
        """Verrouille la ligne du paiement (SELECT … FOR UPDATE) jusqu'au prochain
        commit/rollback et relit son état : deux requêtes simultanées sur le même
        paiement (double clic, deux onglets, callback + poll) passent l'une après
        l'autre et la seconde voit ce qu'a fait la première."""
        result = await self.db.execute(
            select(Payment)
            .where(Payment.id == payment.id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        return result.scalar_one()

    async def get_by_order_id(self, order_id: str) -> Payment | None:
        result = await self.db.execute(
            select(Payment).where(Payment.order_id == order_id)
        )
        return result.scalar_one_or_none()

    async def get_by_transaction_reference(self, reference: str) -> Payment | None:
        """Retrouve un paiement par la référence envoyée à MaishaPay (callback v2)."""
        result = await self.db.execute(
            select(Payment).where(Payment.transaction_reference == reference)
        )
        return result.scalar_one_or_none()

    async def get_by_provider_reference(self, reference: str) -> Payment | None:
        """Retrouve un paiement par la transactionId retournée par MaishaPay (callback v3/GET)."""
        result = await self.db.execute(
            select(Payment).where(Payment.provider_reference == reference)
        )
        return result.scalar_one_or_none()

    async def find_by_any_reference(self, reference: str) -> tuple[Payment | None, str | None]:
        """Retrouve un paiement par n'importe laquelle de ses références : la tentative
        en cours (notre référence ou celle de MaishaPay) ou une tentative précédente
        (metadata_.previous_references). Renvoie aussi NOTRE référence correspondante,
        celle à vérifier par Transaction Lookup."""
        payment = await self.get_by_transaction_reference(reference)
        if payment:
            return payment, payment.transaction_reference
        payment = await self.get_by_provider_reference(reference)
        if payment:
            return payment, payment.transaction_reference
        for key in ("ref", "provider_ref"):
            result = await self.db.execute(
                select(Payment).where(
                    Payment.metadata_["previous_references"].contains([{key: reference}])
                )
            )
            payment = result.scalars().first()
            if payment:
                match = next(p for p in payment.metadata_["previous_references"] if p.get(key) == reference)
                return payment, match["ref"]
        return None, None

    async def get_by_payment_link_token(self, token: str) -> Payment | None:
        """Retrouve un paiement par son token de lien de livraison (route /paiement/{token})."""
        result = await self.db.execute(
            select(Payment).where(Payment.payment_link_token == token)
        )
        return result.scalar_one_or_none()

    async def update_status(self, payment: Payment, new_status: str) -> Payment:
        payment.status = new_status
        if new_status == "PAID":
            payment.paid_at = datetime.now(timezone.utc)
        payment.updated_at = datetime.now(timezone.utc)
        await self.db.flush()
        return payment

    async def save(self, payment: Payment) -> Payment:
        await self.db.flush()
        await self.db.refresh(payment)
        return payment

    async def add_event(
        self,
        payment_id: str,
        event_type: str,
        metadata: dict | None = None,
    ) -> PaymentEvent:
        event = PaymentEvent(
            payment_id=payment_id,
            event_type=event_type,
            metadata_=metadata,
        )
        self.db.add(event)
        await self.db.flush()
        return event

    async def list_by_user(
        self, user_id: str, limit: int = 20, offset: int = 0
    ) -> list[Payment]:
        result = await self.db.execute(
            select(Payment)
            .where(Payment.user_id == user_id)
            .order_by(Payment.created_at.desc())
            .limit(limit)
            .offset(offset)
        )
        return list(result.scalars().all())

    async def count_by_user(self, user_id: str) -> int:
        result = await self.db.execute(
            select(func.count()).select_from(Payment).where(Payment.user_id == user_id)
        )
        return result.scalar_one()

    async def list_all(
        self, limit: int = 20, offset: int = 0
    ) -> tuple[list[Payment], int]:
        total_result = await self.db.execute(
            select(func.count()).select_from(Payment)
        )
        total = total_result.scalar_one()
        result = await self.db.execute(
            select(Payment)
            .order_by(Payment.created_at.desc())
            .limit(limit)
            .offset(offset)
        )
        return list(result.scalars().all()), total
