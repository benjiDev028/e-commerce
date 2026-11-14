from datetime import datetime
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db.models.order import Order
from app.db.models.order_item import OrderItem

# Livrée mais pas encore payée (le client paie avec son lien, jamais en espèces)
UNPAID_DELIVERED = (Order.status == "DELIVERED", Order.payment_status.in_(("UNPAID", "PENDING")))


class OrderRepository:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def create(self, order: Order) -> Order:
        self.db.add(order)
        await self.db.commit()
        return await self.get_by_id(str(order.id))

    async def get_by_id(self, order_id: str) -> Order | None:
        result = await self.db.execute(
            select(Order)
            .options(selectinload(Order.items), selectinload(Order.events))
            .where(Order.id == order_id)
        )
        return result.scalar_one_or_none()

    async def get_by_id_without_details(self, order_id: str) -> Order | None:
        result = await self.db.execute(select(Order).where(Order.id == order_id))
        return result.scalar_one_or_none()

    async def get_by_idempotency(self, idempotency_key: str) -> Order | None:
        """Retourne la commande déjà créée pour cette clé d'idempotency (F5)."""
        result = await self.db.execute(
            select(Order)
            .options(selectinload(Order.items), selectinload(Order.events))
            .where(Order.idempotency_key == idempotency_key)
        )
        return result.scalar_one_or_none()

    async def get_by_order_code(self, order_code: str) -> Order | None:
        """Suivi guest (F7) : retrouve la commande par son order_code (unique)."""
        result = await self.db.execute(
            select(Order)
            .options(selectinload(Order.items), selectinload(Order.events))
            .where(Order.order_code == order_code)
        )
        return result.scalar_one_or_none()

    async def save(self, order: Order) -> Order:
        await self.db.commit()
        return await self.get_by_id(str(order.id))

    async def count_by_user(self, user_id: str, status_filter: str | None = None) -> int:
        statement = select(func.count(Order.id)).where(Order.user_id == user_id)

        if status_filter:
            statement = statement.where(Order.status == status_filter)

        result = await self.db.execute(statement)
        return int(result.scalar_one())

    async def count_by_tenant(
        self, tenant_id: int, status_filter: str | None = None, unpaid_delivered: bool = False,
    ) -> int:
        statement = select(func.count(Order.id)).where(Order.tenant_id == tenant_id)

        if status_filter:
            statement = statement.where(Order.status == status_filter)
        if unpaid_delivered:
            statement = statement.where(*UNPAID_DELIVERED)

        result = await self.db.execute(statement)
        return int(result.scalar_one())

    async def list_by_user(
        self,
        *,
        user_id: str,
        status_filter: str | None,
        limit: int,
        offset: int,
    ) -> list[tuple[Order, int]]:
        items_count = (
            select(
                OrderItem.order_id.label("order_id"),
                func.count(OrderItem.id).label("items_count"),
            )
            .group_by(OrderItem.order_id)
            .subquery()
        )

        statement = (
            select(Order, func.coalesce(items_count.c.items_count, 0).label("items_count"))
            .outerjoin(items_count, items_count.c.order_id == Order.id)
            .where(Order.user_id == user_id)
            .order_by(Order.created_at.desc())
            .limit(limit)
            .offset(offset)
        )
        if status_filter:
            statement = statement.where(Order.status == status_filter)

        result = await self.db.execute(statement)
        return [(order, int(count)) for order, count in result.all()]

    async def list_by_tenant(
        self,
        *,
        tenant_id: int,
        status_filter: str | None,
        limit: int,
        offset: int,
        sort: str,
        unpaid_delivered: bool = False,
    ) -> list[Order]:
        order_by = Order.created_at.asc() if sort == "oldest" else Order.created_at.desc()
        statement = (
            select(Order)
            .options(selectinload(Order.items))
            .where(Order.tenant_id == tenant_id)
            .order_by(order_by)
            .limit(limit)
            .offset(offset)
        )
        if status_filter:
            statement = statement.where(Order.status == status_filter)
        if unpaid_delivered:
            statement = statement.where(*UNPAID_DELIVERED)

        result = await self.db.execute(statement)
        return list(result.scalars().all())

    async def count_for_admin(
        self,
        *,
        tenant_id: int | None,
        user_id: str | None,
        status_filter: str | None,
        from_created_at: datetime | None,
        to_created_at: datetime | None,
        refund_required: bool = False,
        unpaid_delivered: bool = False,
    ) -> int:
        statement = select(func.count(Order.id))
        statement = self._apply_admin_filters(
            statement,
            unpaid_delivered=unpaid_delivered,
            tenant_id=tenant_id,
            user_id=user_id,
            status_filter=status_filter,
            from_created_at=from_created_at,
            to_created_at=to_created_at,
            refund_required=refund_required,
        )

        result = await self.db.execute(statement)
        return int(result.scalar_one())

    async def list_for_admin(
        self,
        *,
        tenant_id: int | None,
        user_id: str | None,
        status_filter: str | None,
        from_created_at: datetime | None,
        to_created_at: datetime | None,
        refund_required: bool = False,
        unpaid_delivered: bool = False,
        limit: int,
        offset: int,
    ) -> list[Order]:
        statement = select(Order)
        statement = self._apply_admin_filters(
            statement,
            unpaid_delivered=unpaid_delivered,
            tenant_id=tenant_id,
            user_id=user_id,
            status_filter=status_filter,
            from_created_at=from_created_at,
            to_created_at=to_created_at,
            refund_required=refund_required,
        )
        statement = statement.order_by(Order.created_at.desc()).limit(limit).offset(offset)

        result = await self.db.execute(statement)
        return list(result.scalars().all())

    async def count_by_status_for_admin_stats(
        self,
        *,
        from_created_at: datetime | None,
        to_created_at: datetime | None,
    ) -> dict[str, int]:
        statement = select(Order.status, func.count(Order.id)).group_by(Order.status)
        statement = self._apply_period_filter(
            statement,
            from_created_at=from_created_at,
            to_created_at=to_created_at,
        )

        result = await self.db.execute(statement)
        return {status: int(count) for status, count in result.all()}

    async def delivered_revenue_for_admin_stats(
        self,
        *,
        from_created_at: datetime | None,
        to_created_at: datetime | None,
    ) -> Decimal:
        statement = select(func.coalesce(func.sum(Order.total), 0)).where(
            Order.status == "DELIVERED"
        )
        statement = self._apply_period_filter(
            statement,
            from_created_at=from_created_at,
            to_created_at=to_created_at,
        )

        result = await self.db.execute(statement)
        return Decimal(result.scalar_one())

    async def revenue_for_tenant(self, tenant_id: int) -> Decimal:
        statement = select(func.coalesce(func.sum(Order.total), 0)).where(
            Order.tenant_id == tenant_id,
            Order.status == "DELIVERED",
        )
        result = await self.db.execute(statement)
        return Decimal(result.scalar_one())

    async def count_late_confirmed_orders(self, *, cutoff: datetime) -> int:
        statement = (
            select(func.count(Order.id))
            .where(Order.status == "CONFIRMED")
            .where(Order.created_at < cutoff)
        )

        result = await self.db.execute(statement)
        return int(result.scalar_one())

    async def find_expirable_pending_orders(self, *, before: datetime, limit: int = 50) -> list[Order]:
        """Commandes PAY_NOW jamais payées et devenues expirables :
        status PENDING + timing PAY_NOW + payment_status UNPAID/PENDING + créées avant `before`.
        Le worker d'expiration les annule et restaure le stock."""
        statement = (
            select(Order)
            .options(selectinload(Order.items), selectinload(Order.events))
            .where(Order.status == "PENDING")
            .where(Order.payment_timing == "PAY_NOW")
            .where(Order.payment_status.in_(["UNPAID", "PENDING"]))
            .where(Order.created_at < before)
            .order_by(Order.created_at.asc())
            .limit(limit)
        )

        result = await self.db.execute(statement)
        return list(result.scalars().all())

    def _apply_admin_filters(
        self,
        statement,
        *,
        tenant_id: int | None,
        user_id: str | None,
        status_filter: str | None,
        from_created_at: datetime | None,
        to_created_at: datetime | None,
        refund_required: bool = False,
        unpaid_delivered: bool = False,
    ):
        if unpaid_delivered:
            statement = statement.where(*UNPAID_DELIVERED)
        if refund_required:
            # Payée mais annulée (paiement arrivé après l'expiration, annulation…) :
            # l'argent est encaissé, le client doit être remboursé.
            statement = statement.where(Order.status == "CANCELLED", Order.payment_status == "PAID")
        if tenant_id is not None:
            statement = statement.where(Order.tenant_id == tenant_id)
        if user_id is not None:
            statement = statement.where(Order.user_id == user_id)
        if status_filter:
            statement = statement.where(Order.status == status_filter)
        if from_created_at is not None:
            statement = statement.where(Order.created_at >= from_created_at)
        if to_created_at is not None:
            statement = statement.where(Order.created_at <= to_created_at)
        return statement

    def _apply_period_filter(
        self,
        statement,
        *,
        from_created_at: datetime | None,
        to_created_at: datetime | None,
    ):
        if from_created_at is not None:
            statement = statement.where(Order.created_at >= from_created_at)
        if to_created_at is not None:
            statement = statement.where(Order.created_at <= to_created_at)
        return statement
