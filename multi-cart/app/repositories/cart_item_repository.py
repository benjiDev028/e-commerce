from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models.cart_item import CartItem


class CartItemRepository:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def get_by_cart_and_product(
        self,
        cart_id: str,
        product_id: str,
        option_signature: str = "",
    ) -> CartItem | None:
        stmt = select(CartItem).where(
            CartItem.cart_id == cart_id,
            CartItem.product_id == product_id,
            CartItem.option_signature == option_signature,
        )
        result = await self.db.execute(stmt)
        return result.scalars().first()

    async def get_by_id(self, item_id: str) -> CartItem | None:
        stmt = select(CartItem).where(CartItem.id == item_id)
        result = await self.db.execute(stmt)
        return result.scalars().first()

    async def get_by_id_and_cart(self, item_id: str, cart_id: str) -> CartItem | None:
        stmt = select(CartItem).where(
            CartItem.id == item_id,
            CartItem.cart_id == cart_id,
        )
        result = await self.db.execute(stmt)
        return result.scalars().first()

    async def list_by_cart(self, cart_id: str, limit: int | None = None) -> list[CartItem]:
        stmt = (
            select(CartItem)
            .where(CartItem.cart_id == cart_id)
            .order_by(CartItem.tenant_id, CartItem.created_at)
        )
        if limit is not None:
            stmt = stmt.limit(limit)
        result = await self.db.execute(stmt)
        return list(result.scalars().all())

    async def create(self, cart_item: CartItem) -> CartItem:
        self.db.add(cart_item)
        await self.db.commit()
        await self.db.refresh(cart_item)
        return cart_item

    def stage_create(self, cart_item: CartItem) -> CartItem:
        """Stage cart item creation without committing (for atomic batch ops)."""
        self.db.add(cart_item)
        return cart_item

    async def update_quantity(self, cart_item: CartItem, qty: int) -> CartItem:
        cart_item.qty = qty
        await self.db.commit()
        await self.db.refresh(cart_item)
        return cart_item

    def stage_update_quantity(self, cart_item: CartItem, qty: int) -> CartItem:
        """Stage a quantity update without committing (for atomic batch ops)."""
        cart_item.qty = qty
        return cart_item

    async def delete(self, cart_item: CartItem) -> None:
        await self.db.delete(cart_item)
        await self.db.commit()
