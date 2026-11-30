"""Commande payée : la boutique confirme ; le client ne peut plus l'annuler seul."""
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app.core.confirmation_reminder import due_actions
from app.services.order_service import OrderService

NOW = datetime(2026, 11, 16, 12, tzinfo=timezone.utc)


def test_customer_cannot_cancel_paid_order():
    with pytest.raises(HTTPException) as exc:
        OrderService._ensure_customer_may_cancel(SimpleNamespace(payment_status="PAID"), "customer")
    assert exc.value.status_code == 409 and "refund@" in exc.value.detail


@pytest.mark.parametrize("role, payment_status", [
    ("customer", "UNPAID"), ("owner", "PAID"), ("admin", "PAID"),
])
def test_other_cancellations_allowed(role, payment_status):
    OrderService._ensure_customer_may_cancel(SimpleNamespace(payment_status=payment_status), role)


@pytest.mark.parametrize("hours, meta, expected", [
    (10, {}, []),
    (25, {}, ["owner"]),
    (30, {"owner_reminded_at": "x"}, []),
    (49, {"owner_reminded_at": "x"}, ["admin"]),
    (49, {}, ["owner", "admin"]),
    (60, {"owner_reminded_at": "x", "admin_alerted_at": "y"}, []),
])
def test_reminder_schedule(hours, meta, expected):
    assert due_actions(NOW - timedelta(hours=hours), meta, NOW) == expected


def test_invoice_uses_payment_time():
    from app.services.invoice_service import _payment_details

    paid = datetime(2026, 11, 16, 9, tzinfo=timezone.utc)
    order = SimpleNamespace(
        payment_method={"method": "mobile_money"}, payment_timing="PAY_NOW",
        events=[SimpleNamespace(event_type="PAID", created_at=paid, triggered_by="payment-service"),
                SimpleNamespace(event_type="CONFIRMED", created_at=paid + timedelta(hours=5), triggered_by="u1")],
    )
    assert _payment_details(order)[1] == paid
