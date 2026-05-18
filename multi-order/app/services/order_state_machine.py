from fastapi import HTTPException, status

from app.enums.order_action import OrderAction
from app.enums.order_event_type import OrderEventType
from app.enums.order_status import OrderStatus
from app.enums.user_role import UserRole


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

STATUS_TRANSITIONS_BY_ROLE: dict[OrderStatus, dict[OrderStatus, set[str]]] = {
    OrderStatus.PENDING: {
        OrderStatus.CONFIRMED: {UserRole.owner.value, UserRole.admin.value},
        OrderStatus.CANCELLED: {
            UserRole.customer.value,
            UserRole.owner.value,
            UserRole.admin.value,
        },
    },
    OrderStatus.CONFIRMED: {
        OrderStatus.SHIPPED: {UserRole.owner.value, UserRole.admin.value},
        OrderStatus.CANCELLED: {UserRole.admin.value},
    },
    OrderStatus.SHIPPED: {
        OrderStatus.DELIVERED: {UserRole.owner.value, UserRole.admin.value},
    },
    OrderStatus.DELIVERED: {},
    OrderStatus.CANCELLED: {},
}


def is_valid_transition(current: OrderStatus, new: OrderStatus, role: str) -> bool:
    allowed_roles = STATUS_TRANSITIONS_BY_ROLE.get(current, {}).get(new, set())
    return role in allowed_roles


def next_status(current_status: str, action: OrderAction) -> OrderStatus:
    current = OrderStatus(current_status)
    target = TRANSITIONS[current].get(action)
    if target is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Action {action.value} is not allowed from status {current.value}",
        )
    return target
