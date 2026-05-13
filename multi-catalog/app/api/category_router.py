import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from app.db.schemas.category import CategoryAttributeRead
from app.services.category_service import CategoryService

router = APIRouter(prefix="/categories", tags=["categories"])


@router.get("")
async def get_categories(
    tree: bool = Query(False),
    db: AsyncSession = Depends(get_db),
):
    service = CategoryService(db)
    return await service.get_categories(tree=tree)


@router.get("/{category_id}/attributes", response_model=list[CategoryAttributeRead])
async def get_category_attributes(
    category_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
):
    service = CategoryService(db)
    return await service.get_attributes(category_id)
