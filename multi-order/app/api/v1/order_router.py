from uuid import UUID

from fastapi import APIRouter, Body, Depends, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies.auth import get_current_user, get_order_create_actor
from app.db.database import get_db
from app.db.models.order import Order
from app.db.schemas.order import (
    OrderActionContext,
    OrderCancelRequest,
    OrderCreateRead,
    OrderCreateRequest,
    OrderRead,
    OrderTransitionRequest,
)
from app.enums.order_action import OrderAction
from app.services.order_service import OrderService

router = APIRouter(prefix="/orders", tags=["orders"])


@router.post("", response_model=OrderCreateRead, status_code=status.HTTP_201_CREATED)
async def create_order(
    data: OrderCreateRequest,
    actor: dict = Depends(get_order_create_actor),
    db: AsyncSession = Depends(get_db),
) -> Order:
    return await OrderService(db).create_order(data, actor=actor)


@router.get("/{order_id}", response_model=OrderRead)
async def get_order(
    order_id: UUID,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Order:
    return await OrderService(db).get_order_for_actor(order_id, current_user)


@router.post("/{order_id}/transition", response_model=OrderRead)
async def transition_order(
    order_id: UUID,
    data: OrderTransitionRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Order:
    return await OrderService(db).transition_order(order_id, data, actor=current_user)


@router.post("/{order_id}/confirm", response_model=OrderRead)
async def confirm_order(
    order_id: UUID,
    data: OrderActionContext | None = Body(default=None),
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Order:
    context = data or OrderActionContext()
    request = OrderTransitionRequest(
        action=OrderAction.CONFIRM,
        triggered_by=context.triggered_by,
        metadata=context.metadata,
    )
    return await OrderService(db).transition_order(order_id, request, actor=current_user)


@router.post("/{order_id}/ship", response_model=OrderRead)
async def ship_order(
    order_id: UUID,
    data: OrderActionContext | None = Body(default=None),
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Order:
    context = data or OrderActionContext()
    request = OrderTransitionRequest(
        action=OrderAction.SHIP,
        triggered_by=context.triggered_by,
        metadata=context.metadata,
    )
    return await OrderService(db).transition_order(order_id, request, actor=current_user)


@router.post("/{order_id}/deliver", response_model=OrderRead)
async def deliver_order(
    order_id: UUID,
    data: OrderActionContext | None = Body(default=None),
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Order:
    context = data or OrderActionContext()
    request = OrderTransitionRequest(
        action=OrderAction.DELIVER,
        triggered_by=context.triggered_by,
        metadata=context.metadata,
    )
    return await OrderService(db).transition_order(order_id, request, actor=current_user)


@router.post("/{order_id}/cancel", response_model=OrderRead)
async def cancel_order_with_body(
    order_id: UUID,
    data: OrderCancelRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Order:
    return await OrderService(db).cancel_order(order_id, data, actor=current_user)


@router.delete("/{order_id}", status_code=status.HTTP_204_NO_CONTENT)
async def cancel_order(
    order_id: UUID,
    data: OrderCancelRequest | None = Body(default=None),
    db: AsyncSession = Depends(get_db),
) -> Response:
    await OrderService(db).cancel_order(order_id, data)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
