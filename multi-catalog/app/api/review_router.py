import uuid

from fastapi import APIRouter, Depends, Query, status
from app.core.rate_limit import RateLimit
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies.auth import get_current_user, require_roles
from app.db.database import get_db
from app.db.schemas.review import (
    MyReviewResponse, ReviewListResponse, ReviewRead, ReviewUpsert, ReviewVisibilityUpdate,
)
from app.enums.user_role import UserRole
from app.services.review_service import ReviewService

router = APIRouter(tags=["reviews"])


@router.get("/products/{product_id}/reviews", response_model=ReviewListResponse)
async def list_reviews(
    product_id: uuid.UUID,
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=50),
    db: AsyncSession = Depends(get_db),
):
    return await ReviewService(db).list_reviews(product_id, page, limit)


@router.get("/products/{product_id}/reviews/me", response_model=MyReviewResponse)
async def my_review(
    product_id: uuid.UUID,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await ReviewService(db).my_review(product_id, current_user["user_id"])


@router.put("/products/{product_id}/reviews/me", response_model=ReviewRead, dependencies=[Depends(RateLimit(20, 60))])
async def upsert_my_review(
    product_id: uuid.UUID,
    data: ReviewUpsert,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await ReviewService(db).upsert(product_id, current_user["user_id"], data)


@router.delete("/products/{product_id}/reviews/me", status_code=status.HTTP_204_NO_CONTENT)
async def delete_my_review(
    product_id: uuid.UUID,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await ReviewService(db).delete(product_id, current_user["user_id"])


@router.patch("/admin/reviews/{review_id}", status_code=status.HTTP_204_NO_CONTENT)
async def set_review_visibility(
    review_id: uuid.UUID,
    data: ReviewVisibilityUpdate,
    _=Depends(require_roles(UserRole.admin)),
    db: AsyncSession = Depends(get_db),
):
    """Admin : masquer (ou réafficher) un avis abusif."""
    await ReviewService(db).set_hidden(review_id, data.is_hidden)
