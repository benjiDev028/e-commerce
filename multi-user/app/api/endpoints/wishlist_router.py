# app/api/endpoints/wishlist_router.py
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies.auth import get_current_user
from app.db.database import get_db
from app.db.schemas.wishlist import WishlistItemRead, WishlistMerge, WishlistProduct
from app.services.wishlist_service import WishlistService

router = APIRouter(prefix="/users/me/wishlist", tags=["wishlist"])


@router.get("", response_model=list[WishlistItemRead])
async def list_wishlist(
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await WishlistService(db).list_items(current_user["user_id"])


@router.put("/{product_id}", status_code=status.HTTP_204_NO_CONTENT)
async def add_to_wishlist(
    product_id: UUID,
    product: WishlistProduct,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if product.id != product_id:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Produit incohérent dans la requête.")
    await WishlistService(db).add(current_user["user_id"], product)


@router.delete("/{product_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_from_wishlist(
    product_id: UUID,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await WishlistService(db).remove(current_user["user_id"], product_id)


@router.post("/merge", response_model=list[WishlistItemRead])
async def merge_wishlist(
    data: WishlistMerge,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await WishlistService(db).merge(current_user["user_id"], data.items)
