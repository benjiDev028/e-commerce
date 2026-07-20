"""Internal endpoints — service-to-service only, no user auth required."""
import uuid
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from app.repositories.product_repository import ProductRepository
from app.core.logging import get_logger

logger = get_logger("internal_router")

router = APIRouter(prefix="/internal", tags=["internal"])


class StockDecrementItem(BaseModel):
    product_id: uuid.UUID
    qty: int = Field(gt=0)
    variant_id: Optional[uuid.UUID] = None


@router.post("/products/stock/decrement", status_code=204)
async def decrement_stock(
    items: list[StockDecrementItem],
    db: AsyncSession = Depends(get_db),
):
    """Décrémente le stock de plusieurs produits. Appelé par cart-service après checkout."""
    if not items:
        return

    repo = ProductRepository(db)
    try:
        await repo.decrement_stock_batch(
            [{"product_id": item.product_id, "qty": item.qty, "variant_id": item.variant_id} for item in items]
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(e))
    except RuntimeError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@router.post("/products/stock/restore", status_code=204)
async def restore_stock(
    items: list[StockDecrementItem],
    db: AsyncSession = Depends(get_db),
):
    """Réincrémente le stock après annulation de commande. Appelé par order-service."""
    if not items:
        return

    repo = ProductRepository(db)
    try:
        await repo.restore_stock_batch(
            [{"product_id": item.product_id, "qty": item.qty, "variant_id": item.variant_id} for item in items]
        )
    except RuntimeError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))
