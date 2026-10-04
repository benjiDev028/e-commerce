"""« Payer maintenant » : pas de traitement de commande avant paiement confirmé."""
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app.enums.order_status import OrderStatus
from app.services.order_service import OrderService


def _order(timing, payment_status):
    return SimpleNamespace(payment_timing=timing, payment_status=payment_status)


@pytest.mark.parametrize("target", [OrderStatus.CONFIRMED, OrderStatus.SHIPPED, OrderStatus.DELIVERED])
@pytest.mark.parametrize("payment_status", ["UNPAID", "PENDING", "FAILED"])
def test_unpaid_pay_now_order_cannot_be_fulfilled(target, payment_status):
    with pytest.raises(HTTPException) as exc:
        OrderService._ensure_paid_before_fulfillment(_order("PAY_NOW", payment_status), target)
    assert exc.value.status_code == 409


@pytest.mark.parametrize("target", [OrderStatus.CONFIRMED, OrderStatus.SHIPPED, OrderStatus.DELIVERED])
def test_paid_pay_now_and_pay_on_delivery_are_allowed(target):
    OrderService._ensure_paid_before_fulfillment(_order("PAY_NOW", "PAID"), target)
    OrderService._ensure_paid_before_fulfillment(_order("PAY_ON_DELIVERY", "UNPAID"), target)


def test_unpaid_order_can_still_be_cancelled():
    OrderService._ensure_paid_before_fulfillment(_order("PAY_NOW", "UNPAID"), OrderStatus.CANCELLED)
