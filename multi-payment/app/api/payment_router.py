from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import UUID

from app.core.dependencies.auth import get_current_user
from app.core.logging import get_logger
from app.db.database import get_db
from app.db.schemas.payment import (
    PaymentInitiateRequest,
    PaymentListResponse,
    PaymentRead,
)
from app.services.payment_service import PaymentService

router = APIRouter(prefix="/v1/payments", tags=["payments"])
logger = get_logger("payment_router")


@router.post("", response_model=PaymentRead, status_code=status.HTTP_201_CREATED)
async def initiate_payment(
    data: PaymentInitiateRequest,
    actor: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = PaymentService(db)
    return await service.initiate_payment(data, actor=actor)


@router.get("/me", response_model=PaymentListResponse)
async def list_my_payments(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    actor: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = PaymentService(db)
    return await service.list_my_payments(actor=actor, page=page, limit=limit)


@router.get("/order/{order_id}", response_model=PaymentRead)
async def get_payment_by_order(
    order_id: UUID,
    actor: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = PaymentService(db)
    return await service.get_payment_by_order(order_id, actor=actor)


@router.get("/{payment_id}", response_model=PaymentRead)
async def get_payment(
    payment_id: UUID,
    actor: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = PaymentService(db)
    return await service.get_payment(payment_id, actor=actor)


@router.post("/webhook/maishapay", status_code=200, include_in_schema=False)
async def maishapay_webhook(
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    """
    Webhook MaishaPay — reçoit les confirmations de paiement asynchrones.
    MaishaPay appelle cette URL quand le statut d'une transaction change.
    """
    payload = await request.json()
    logger.info("MaishaPay webhook reçu: %s", payload)

    service = PaymentService(db)
    await service.handle_maishapay_webhook(payload)
    return {"ok": True}
