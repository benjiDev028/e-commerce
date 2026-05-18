from fastapi import HTTPException, status

from app.enums.order_action import OrderAction
from app.enums.order_event_type import OrderEventType
from app.enums.order_status import OrderStatus


TRANSITIONS: dict[OrderStatus, dict[OrderAction, OrderStatus]] = {
    OrderStatus.PENDING: {
        OrderAction.CONFIRM: OrderStatus.CONFIRMED,
        OrderAction.CANCEL: OrderStatus.CANCELLED,
    },
    OrderStatus.CONFIRMED: {
        OrderAction.SHIP: OrderStatus.SHIPPED,
        OrderAction.CANCEL: OrderStatus.CANCELLED,
    },
    OrderStatus.SHIPPED: {
        OrderAction.DELIVER: OrderStatus.DELIVERED,
    },
    OrderStatus.DELIVERED: {},
    OrderStatus.CANCELLED: {},
}


EVENT_BY_STATUS: dict[OrderStatus, OrderEventType] = {
    OrderStatus.PENDING: OrderEventType.CREATED,
    OrderStatus.CONFIRMED: OrderEventType.CONFIRMED,
    OrderStatus.SHIPPED: OrderEventType.SHIPPED,
    OrderStatus.DELIVERED: OrderEventType.DELIVERED,
    OrderStatus.CANCELLED: OrderEventType.CANCELLED,
}


def next_status(current_status: str, action: OrderAction) -> OrderStatus:
    current = OrderStatus(current_status)
    target = TRANSITIONS[current].get(action)
    if target is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Action {action.value} is not allowed from status {current.value}",
        )
    return target
