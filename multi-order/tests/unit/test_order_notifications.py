"""« Payer maintenant » : la boutique n'est prévenue qu'une fois la commande payée."""
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest

from app.services.order_service import OrderService


def _service():
    svc = OrderService.__new__(OrderService)
    svc.notifications = MagicMock(send_order_email=AsyncMock())
    svc._get_tenant_owner_contact = AsyncMock(return_value=("contact", SimpleNamespace(first_name="A", last_name="B", email="o@b.cd", phone_number=None)))
    svc._notify_tenant_order_received = AsyncMock()
    return svc


@pytest.mark.asyncio
async def test_pay_now_order_creation_notifies_nobody():
    svc = _service()
    await svc._notify_order_created(SimpleNamespace(payment_timing="PAY_NOW"))
    svc.notifications.send_order_email.assert_not_awaited()
    svc._notify_tenant_order_received.assert_not_awaited()


@pytest.mark.asyncio
async def test_pay_on_delivery_creation_notifies_customer_and_shop():
    svc = _service()
    await svc._notify_order_created(SimpleNamespace(payment_timing="PAY_ON_DELIVERY", id="o1"))
    svc.notifications.send_order_email.assert_awaited_once()
    svc._notify_tenant_order_received.assert_awaited_once()


@pytest.mark.asyncio
async def test_paid_order_notifies_shop():
    svc = _service()
    order = SimpleNamespace(id="o1")
    svc.repository = MagicMock(get_by_id=AsyncMock(return_value=order))
    await svc.notify_paid_order_to_tenant("o1")
    svc._notify_tenant_order_received.assert_awaited_once_with(order)
