from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.db.models.cart import Cart


class CartRepository:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def get_active_by_user(self, user_id: str, lock: bool = False) -> Cart | None:
        stmt = select(Cart).options(selectinload(Cart.items)).filter(
            Cart.user_id == user_id,
            Cart.status == "ACTIVE"
        )
        if lock:
            stmt = stmt.with_for_update()
        result = await self.db.execute(stmt)
        return result.scalars().first()

    async def get_active_by_token(self, cart_token: str, lock: bool = False) -> Cart | None:
        stmt = select(Cart).options(selectinload(Cart.items)).filter(
            Cart.cart_token == cart_token,
            Cart.status == "ACTIVE"
        )
        if lock:
            stmt = stmt.with_for_update()
        result = await self.db.execute(stmt)
        return result.scalars().first()

    async def create(self, cart: Cart) -> Cart:
        self.db.add(cart)
        await self.db.commit()
        await self.db.refresh(cart)
        await self.db.refresh(cart, attribute_names=["items"])
        return cart

    async def update_status(self, cart: Cart, status: str) -> Cart:
        cart.status = status
        await self.db.commit()
        await self.db.refresh(cart)
        await self.db.refresh(cart, attribute_names=["items"])
        return cart
