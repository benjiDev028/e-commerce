"""Relances email : règles des alertes favoris, lien de désinscription, anti-doublon."""
from decimal import Decimal
import uuid
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.core.unsubscribe import is_valid_unsubscribe_token, unsubscribe_path, unsubscribe_token
from app.services.engagement_service import EngagementService, wishlist_alerts_for

PID = str(uuid.uuid4())


def _item(**snap):
    base = {"id": PID, "price": "100.00", "currency": "USD", "stock": 3}
    return SimpleNamespace(product_id=uuid.UUID(PID), snapshot=base | snap)


def _current(**over):
    base = {"id": PID, "title": "Robe", "price": "100.00", "currency": "USD", "stock": 3, "available": True}
    return {PID: base | over}


@pytest.mark.parametrize("price,expected", [("90.00", "price_drop"), ("90.01", None), ("50", "price_drop")])
def test_price_drop_threshold_is_10_percent(price, expected):
    alerts = wishlist_alerts_for([_item()], _current(price=price))
    assert [a[2] for a in alerts] == ([expected] if expected else [])


def test_no_price_alert_across_currencies_or_when_sold_out():
    assert wishlist_alerts_for([_item()], _current(price="10", currency="CDF")) == []
    assert wishlist_alerts_for([_item()], _current(price="10", stock=0)) == []


def test_back_in_stock_only_after_being_seen_sold_out():
    assert [a[2] for a in wishlist_alerts_for([_item(stock=0)], _current(stock=2))] == ["back_in_stock"]
    assert wishlist_alerts_for([_item(stock=None)], _current(stock=2)) == []


def test_unavailable_or_deleted_products_ignored():
    assert wishlist_alerts_for([_item(stock=0)], _current(stock=2, available=False)) == []
    assert wishlist_alerts_for([_item(stock=0)], {}) == []


def test_unsubscribe_token_is_bound_to_user():
    uid, other = uuid.uuid4(), uuid.uuid4()
    token = unsubscribe_token(uid)
    assert is_valid_unsubscribe_token(uid, token)
    assert not is_valid_unsubscribe_token(other, token)
    assert not is_valid_unsubscribe_token(uid, "")
    assert unsubscribe_path(uid) == f"/unsubscribe?uid={uid}&token={token}"


@pytest.mark.asyncio
async def test_cart_reminder_sent_once_and_skips_opted_out_users():
    uid, opted_out = uuid.uuid4(), uuid.uuid4()
    carts = [
        {"cart_id": "c1", "user_id": str(uid), "last_activity": "2026-10-10T10:00:00",
         "items": [{"product_id": PID, "title": "Robe", "image": None, "qty": 2, "unit_price": "10.00", "currency": "USD"}]},
        {"cart_id": "c2", "user_id": str(opted_out), "last_activity": "2026-10-10T10:00:00",
         "items": [{"product_id": PID, "title": "Robe", "image": None, "qty": 1, "unit_price": "10.00", "currency": "USD"}]},
    ]
    notifier = SimpleNamespace(send_email=AsyncMock())
    svc = EngagementService(db=SimpleNamespace(), notifier=notifier)
    svc._recipients = AsyncMock(return_value={uid: SimpleNamespace(id=uid)})
    svc._claim = AsyncMock(side_effect=[True, False])

    response = SimpleNamespace(json=lambda: carts, raise_for_status=lambda: None)
    client = SimpleNamespace(get=AsyncMock(return_value=response))
    ctx = MagicMock()
    ctx.__aenter__ = AsyncMock(return_value=client)
    ctx.__aexit__ = AsyncMock(return_value=False)
    with patch("app.services.engagement_service.httpx.AsyncClient", return_value=ctx):
        assert await svc.send_cart_reminders() == 1
        assert await svc.send_cart_reminders() == 0  # déjà envoyé (claim refusé)

    kwargs = notifier.send_email.call_args.kwargs
    assert kwargs["template_key"] == "cart_reminder"
    assert kwargs["variables"]["items"][0]["price"] == "20.00 USD"
    assert kwargs["variables"]["unsubscribe_path"].startswith(f"/unsubscribe?uid={uid}")


def test_alert_email_old_price_shown_with_client_fees():
    from app.services.engagement_service import _old_client_price
    product = {"price": "20.00", "client_price": "21.14"}
    assert _old_client_price({"price": "30.00", "client_price": "31.71"}, product) == Decimal("31.71")
    # Favori enregistré avant les frais client : frais du jour appliqués à l'ancien prix vendeur
    assert _old_client_price({"price": "30.00"}, product) == Decimal("31.71")
    assert _old_client_price({"price": "30.00"}, {"price": "20.00"}) == Decimal("30.00")
