"""Numéros mobile money RDC : format et cohérence avec l'opérateur choisi."""
import pytest
from pydantic import ValidationError

from app.db.schemas.finance import PayoutRequestCreate
from app.db.schemas.payment import PaymentInitiateRequest, PaymentRetryRequest

ORDER = "00000000-0000-0000-0000-000000000001"


def _pay(**over):
    return PaymentInitiateRequest(order_id=ORDER, payment_method="MOBILE_MONEY", **over)


@pytest.mark.parametrize("phone, operator", [
    ("0812345678", "mpesa"), ("+243 97 123 4567", "airtel"), ("0851234567", "orange"), ("0891234567", "ORANGE"),
])
def test_matching_operator_accepted(phone, operator):
    p = _pay(phone_number=phone, operator=operator)
    assert p.phone_number.startswith("+243") and len(p.phone_number) == 13


@pytest.mark.parametrize("phone, operator", [("0812345678", "airtel"), ("0991234567", "mpesa"), ("0901234567", "orange")])
def test_wrong_operator_rejected(phone, operator):
    with pytest.raises(ValidationError, match="choisissez le bon opérateur"):
        _pay(phone_number=phone, operator=operator)
    with pytest.raises(ValidationError):
        PaymentRetryRequest(phone_number=phone, operator=operator)


@pytest.mark.parametrize("phone", ["+33612345678", "0712345678", "12345"])
def test_non_drc_rejected(phone):
    with pytest.raises(ValidationError, match="mobile RDC"):
        _pay(phone_number=phone, operator="mpesa")


def test_card_payment_without_phone():
    p = PaymentInitiateRequest(order_id=ORDER, payment_method="CARD", customer_email=" Jane@Mail.COM ",
                               customer_name="jean-PAUL kabila")
    assert (p.phone_number, p.customer_email, p.customer_name) == (None, "jane@mail.com", "Jean-Paul Kabila")


def test_payout_phone_required_and_normalized():
    assert PayoutRequestCreate(amount=10, phone_number="081 234 5678").phone_number == "+243812345678"
    with pytest.raises(ValidationError):
        PayoutRequestCreate(amount=10, phone_number=" ")
