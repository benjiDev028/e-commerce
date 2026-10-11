# app/services/wishlist_service.py
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.schemas.wishlist import WISHLIST_MAX_ITEMS, WishlistItemRead, WishlistProduct
from app.repositories.wishlist_repository import WishlistRepository


def _to_read(item) -> WishlistItemRead:
    return WishlistItemRead(**item.snapshot, added_at=item.created_at)


class WishlistService:
    def __init__(self, db: AsyncSession):
        self.repo = WishlistRepository(db)

    async def list_items(self, user_id: UUID) -> list[WishlistItemRead]:
        return [_to_read(i) for i in await self.repo.list_for_user(user_id)]

    async def add(self, user_id: UUID, product: WishlistProduct) -> None:
        existing = {i.product_id for i in await self.repo.list_for_user(user_id)}
        if product.id not in existing and len(existing) >= WISHLIST_MAX_ITEMS:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Vous avez atteint la limite de {WISHLIST_MAX_ITEMS} favoris.",
            )
        await self.repo.upsert_many(user_id, [product.model_dump(mode="json")])

    async def remove(self, user_id: UUID, product_id: UUID) -> None:
        await self.repo.remove(user_id, product_id)

    async def merge(self, user_id: UUID, products: list[WishlistProduct]) -> list[WishlistItemRead]:
        """Fusionne les favoris du navigateur dans le compte (connexion)."""
        existing = {i.product_id for i in await self.repo.list_for_user(user_id)}
        room = max(0, WISHLIST_MAX_ITEMS - len(existing))
        # Dédoublonnage : un produit n'apparaît qu'une fois dans l'INSERT
        new = list({p.id: p for p in products if p.id not in existing}.values())[:room]
        await self.repo.upsert_many(user_id, [p.model_dump(mode="json") for p in new])
        return await self.list_items(user_id)
