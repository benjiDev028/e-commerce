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


def test_pending_order_is_paid_but_waits_for_the_shop():
    """La boutique confirme elle-même : la commande payée reste en attente."""
    order = _order("PENDING")
    event = apply_payment_completed(order, DATA)
    assert (order.status, order.payment_status) == ("PENDING", "PAID")
    assert event.event_type == "PAID" and event.triggered_by == "payment-service"


@pytest.mark.parametrize("status", ["CONFIRMED", "SHIPPED", "DELIVERED"])
def test_order_in_progress_is_marked_paid_without_status_change(status):
    # Cas réel : commande livrée dont le paiement carte est confirmé après coup.
    order = _order(status)
    event = apply_payment_completed(order, DATA)
    assert event.event_type == "PAID"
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


def test_delivery_payment_method_chosen_on_link_is_recorded():
    order = _order("DELIVERED")
    order.payment_method = None
    apply_payment_completed(order, {**DATA, "payment_method": "CARD", "card_type": "amex", "operator": None})
    assert order.payment_method == {"method": "card", "card_type": "amex"}


def test_known_payment_method_is_kept():
    order = _order("CONFIRMED")
    order.payment_method = {"method": "mobile_money", "operator": "mpesa"}
    apply_payment_completed(order, {**DATA, "payment_method": "CARD"})
    assert order.payment_method == {"method": "mobile_money", "operator": "mpesa"}
