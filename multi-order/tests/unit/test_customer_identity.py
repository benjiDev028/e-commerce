"""Commande invitée : noms et e-mail du client mis en forme à l'enregistrement."""
from decimal import Decimal

from app.db.schemas.order import OrderCreateRequest

ITEM = {"product_id": "00000000-0000-0000-0000-000000000001", "title_snapshot": "T-shirt",
        "unit_price_snapshot": Decimal("10.00"), "qty": 1}


def _order(snapshot):
    return OrderCreateRequest(tenant_id=1, currency="usd", customer_snapshot=snapshot,
                              address_snapshot={"city": "Kinshasa"}, items=[ITEM])


def test_guest_names_and_email_normalized():
    order = _order({"first_name": "  jean-PAUL ", "last_name": "d'ALMEIDA", "email": " Jean.P@Mail.COM "})
    assert order.customer_snapshot == {"first_name": "Jean-Paul", "last_name": "D'Almeida", "email": "jean.p@mail.com"}


def test_other_snapshot_keys_kept():
    order = _order({"email": "A@B.CD", "user_id": "u1"})
    assert order.customer_snapshot == {"email": "a@b.cd", "user_id": "u1"}


def test_no_snapshot():
    assert _order(None).customer_snapshot is None
