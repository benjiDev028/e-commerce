import json

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, status
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import UUID

from app.core.config import settings
from app.core.dependencies.auth import get_current_user
from app.core.logging import get_logger
from app.db.database import get_db
from app.db.schemas.payment import (
    PaymentInitiateRequest,
    PaymentListResponse,
    PaymentRead,
)
from app.services.flutterwave_client import FlutterwaveClient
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


@router.post("/webhook/flutterwave", status_code=status.HTTP_200_OK)
async def flutterwave_webhook(
    request: Request,
    verif_hash: str | None = Header(None, alias="verif-hash"),
    db: AsyncSession = Depends(get_db),
):
    raw_body = await request.body()

    flw = FlutterwaveClient()
    if not flw.verify_webhook_signature(raw_body, verif_hash or ""):
        logger.warning("Webhook Flutterwave — signature invalide")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid webhook signature",
        )

    try:
        payload = json.loads(raw_body)
    except json.JSONDecodeError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid JSON payload",
        )

    service = PaymentService(db)
    return await service.handle_webhook(payload)
