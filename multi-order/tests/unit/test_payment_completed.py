"""payment.completed : le paiement est toujours reflété sur la commande."""
from decimal import Decimal
from types import SimpleNamespace

import pytest

from app.core.events import apply_payment_completed


def _order(status, payment_status="UNPAID", total="135.00"):
    return SimpleNamespace(
        id="o1", status=status, payment_status=payment_status, total=Decimal(total),
        currency="USD", cancelled_by="system:order-expiry",
    )


DATA = {"order_id": "o1", "amount": "135.00", "currency": "USD"}


def test_pending_order_is_paid_and_confirmed():
    order = _order("PENDING")
    event = apply_payment_completed(order, DATA)
    assert (order.status, order.payment_status) == ("CONFIRMED", "PAID")
    assert event.event_type == "CONFIRMED"


@pytest.mark.parametrize("status", ["CONFIRMED", "SHIPPED", "DELIVERED"])
def test_order_in_progress_is_marked_paid_without_status_change(status):
    # Cas réel : commande livrée dont le paiement carte est confirmé après coup.
    order = _order(status)
    assert apply_payment_completed(order, DATA) is None
    assert (order.status, order.payment_status) == (status, "PAID")


def test_cancelled_order_paid_late_requires_refund():
    order = _order("CANCELLED")
    event = apply_payment_completed(order, DATA)
    assert order.payment_status == "PAID" and order.status == "CANCELLED"
    assert event.metadata_["action"] == "refund_required"


def test_amount_mismatch_never_marks_paid():
    order = _order("PENDING")
    assert apply_payment_completed(order, {**DATA, "amount": "0.01"}) is None
    assert (order.status, order.payment_status) == ("PENDING", "UNPAID")


def test_redelivery_is_idempotent():
    order = _order("CONFIRMED", payment_status="PAID")
    assert apply_payment_completed(order, DATA) is None
