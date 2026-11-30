import uuid

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clients.order_client import has_delivered_purchase
from app.db.models.product import Product
from app.db.schemas.review import MyReviewResponse, ReviewListResponse, ReviewRead, ReviewUpsert
from app.repositories.review_repository import ReviewRepository


class ReviewService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.repo = ReviewRepository(db)

    async def _product(self, product_id: uuid.UUID) -> Product:
        product = (await self.db.execute(
            select(Product).where(Product.id == product_id, Product.deleted_at.is_(None))
        )).scalar_one_or_none()
        if product is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Produit introuvable")
        return product

    async def list_reviews(self, product_id: uuid.UUID, page: int, limit: int) -> ReviewListResponse:
        product = await self._product(product_id)
        rows, total = await self.repo.list_visible(product_id, page, limit)
        return ReviewListResponse(
            data=[ReviewRead.model_validate(r) for r in rows],
            total=total, page=page, limit=limit,
            rating_avg=product.rating_avg, review_count=product.review_count,
            distribution=await self.repo.distribution(product_id),
        )

    async def my_review(self, product_id: uuid.UUID, user_id: uuid.UUID) -> MyReviewResponse:
        await self._product(product_id)
        review = await self.repo.get_for_user(product_id, user_id)
        if review is not None:
            return MyReviewResponse(can_review=True, review=ReviewRead.model_validate(review))
        return MyReviewResponse(can_review=await has_delivered_purchase(user_id, product_id))

    async def upsert(self, product_id: uuid.UUID, user_id: uuid.UUID, data: ReviewUpsert) -> ReviewRead:
        await self._product(product_id)
        if not await has_delivered_purchase(user_id, product_id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Seuls les clients ayant reçu ce produit peuvent laisser un avis.",
            )
        await self.repo.upsert(product_id, user_id, data.model_dump())
        return ReviewRead.model_validate(await self.repo.get_for_user(product_id, user_id))

    async def delete(self, product_id: uuid.UUID, user_id: uuid.UUID) -> None:
        await self.repo.delete_for_user(product_id, user_id)

    async def set_hidden(self, review_id: uuid.UUID, hidden: bool) -> None:
        review = await self.repo.get(review_id)
        if review is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Avis introuvable")
        await self.repo.set_hidden(review, hidden)
