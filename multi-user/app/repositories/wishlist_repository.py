# app/repositories/wishlist_repository.py
import logging
from uuid import UUID

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models.wishlist import WishlistItem

logger = logging.getLogger("wishlist_repository")


class WishlistRepository:
    """Favoris d'un utilisateur (table wishlist_items)."""

    def __init__(self, db: AsyncSession):
        self.db = db

    async def list_for_user(self, user_id: UUID) -> list[WishlistItem]:
        result = await self.db.execute(
            select(WishlistItem)
            .where(WishlistItem.user_id == user_id)
            .order_by(WishlistItem.created_at.desc())
        )
        return list(result.scalars().all())

    async def upsert_many(self, user_id: UUID, snapshots: list[dict]) -> None:
        """Ajoute ou met à jour l'aperçu des produits (idempotent)."""
        if not snapshots:
            return
        try:
            stmt = insert(WishlistItem).values(
                [{"user_id": user_id, "product_id": s["id"], "snapshot": s} for s in snapshots]
            )
            stmt = stmt.on_conflict_do_update(
                constraint="pk_wishlist_items",
                set_={"snapshot": stmt.excluded.snapshot},
            )
            await self.db.execute(stmt)
            await self.db.commit()
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur upsert favoris user={user_id}: {e}")
            raise

    async def remove(self, user_id: UUID, product_id: UUID) -> None:
        try:
            await self.db.execute(
                delete(WishlistItem).where(
                    WishlistItem.user_id == user_id, WishlistItem.product_id == product_id
                )
            )
            await self.db.commit()
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur suppression favori user={user_id}: {e}")
            raise
