from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db.models.order import Order
from app.db.models.order_item import OrderItem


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

    async def save(self, order: Order) -> Order:
        await self.db.commit()
        return await self.get_by_id(str(order.id))

    async def count_by_user(self, user_id: str, status_filter: str | None = None) -> int:
        statement = select(func.count(Order.id)).where(Order.user_id == user_id)

        if status_filter:
            statement = statement.where(Order.status == status_filter)

        result = await self.db.execute(statement)
        return int(result.scalar_one())

    async def count_by_tenant(self, tenant_id: int, status_filter: str | None = None) -> int:
        statement = select(func.count(Order.id)).where(Order.tenant_id == tenant_id)

        if status_filter:
            statement = statement.where(Order.status == status_filter)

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
    ) -> int:
        statement = select(func.count(Order.id))
        statement = self._apply_admin_filters(
            statement,
            tenant_id=tenant_id,
            user_id=user_id,
            status_filter=status_filter,
            from_created_at=from_created_at,
            to_created_at=to_created_at,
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
        limit: int,
        offset: int,
    ) -> list[Order]:
        statement = select(Order)
        statement = self._apply_admin_filters(
            statement,
            tenant_id=tenant_id,
            user_id=user_id,
            status_filter=status_filter,
            from_created_at=from_created_at,
            to_created_at=to_created_at,
        )
        statement = statement.order_by(Order.created_at.desc()).limit(limit).offset(offset)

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
    ):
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
