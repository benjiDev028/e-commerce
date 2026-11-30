import uuid

from sqlalchemy import delete, desc, func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.logging import get_logger
from app.db.models.product import Product
from app.db.models.product_review import ProductReview

logger = get_logger("review_repository")


class ReviewRepository:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def list_visible(self, product_id: uuid.UUID, page: int, limit: int) -> tuple[list[ProductReview], int]:
        cond = (ProductReview.product_id == product_id, ProductReview.is_hidden.is_(False))
        total = (await self.db.execute(select(func.count()).select_from(ProductReview).where(*cond))).scalar_one()
        rows = (await self.db.execute(
            select(ProductReview).where(*cond)
            .order_by(desc(ProductReview.created_at))
            .limit(limit).offset((page - 1) * limit)
        )).scalars().all()
        return list(rows), total

    async def distribution(self, product_id: uuid.UUID) -> dict[str, int]:
        rows = (await self.db.execute(
            select(ProductReview.rating, func.count())
            .where(ProductReview.product_id == product_id, ProductReview.is_hidden.is_(False))
            .group_by(ProductReview.rating)
        )).all()
        counts = {str(r): 0 for r in range(5, 0, -1)}
        counts.update({str(rating): n for rating, n in rows})
        return counts

    async def get_for_user(self, product_id: uuid.UUID, user_id: uuid.UUID) -> ProductReview | None:
        return (await self.db.execute(
            select(ProductReview).where(ProductReview.product_id == product_id, ProductReview.user_id == user_id)
        )).scalar_one_or_none()

    async def get(self, review_id: uuid.UUID) -> ProductReview | None:
        return await self.db.get(ProductReview, review_id)

    async def upsert(self, product_id: uuid.UUID, user_id: uuid.UUID, data: dict) -> None:
        stmt = insert(ProductReview).values(id=uuid.uuid4(), product_id=product_id, user_id=user_id, **data)
        stmt = stmt.on_conflict_do_update(
            constraint="uq_product_reviews_product_user",
            set_={**data, "updated_at": func.now()},
        )
        await self._write(stmt, product_id)

    async def delete_for_user(self, product_id: uuid.UUID, user_id: uuid.UUID) -> None:
        stmt = delete(ProductReview).where(ProductReview.product_id == product_id, ProductReview.user_id == user_id)
        await self._write(stmt, product_id)

    async def set_hidden(self, review: ProductReview, hidden: bool) -> None:
        stmt = update(ProductReview).where(ProductReview.id == review.id).values(is_hidden=hidden)
        await self._write(stmt, review.product_id)

    async def _write(self, stmt, product_id: uuid.UUID) -> None:
        """Écrit puis recalcule la note moyenne du produit, dans la même transaction."""
        visible = (ProductReview.product_id == product_id, ProductReview.is_hidden.is_(False))
        try:
            await self.db.execute(stmt)
            await self.db.execute(
                update(Product).where(Product.id == product_id).values(
                    rating_avg=func.coalesce(
                        select(func.round(func.avg(ProductReview.rating), 2)).where(*visible).scalar_subquery(), 0
                    ),
                    review_count=select(func.count()).select_from(ProductReview).where(*visible).scalar_subquery(),
                )
            )
            await self.db.commit()
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur écriture avis product_id={product_id}: {e}")
            raise RuntimeError("Database error while saving review") from e
