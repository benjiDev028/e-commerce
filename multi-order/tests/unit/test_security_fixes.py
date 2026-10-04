"""Régressions sécurité : création de commande et montant de paiement."""
from decimal import Decimal
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app.core.dependencies.auth import get_order_create_actor
from app.core.events import payment_covers_order


def _request(user=None, service=None):
    return SimpleNamespace(state=SimpleNamespace(user=user, service=service, token="t"))


# ─── POST /orders réservé au service cart ────────────────────────────────────

def test_order_create_rejects_customer_token():
    req = _request(user={"user_id": "00000000-0000-0000-0000-000000000001", "role": "customer"})
    with pytest.raises(HTTPException) as exc:
        get_order_create_actor(req)
    assert exc.value.status_code == 403


def test_order_create_rejects_admin_token():
    req = _request(user={"user_id": "00000000-0000-0000-0000-000000000001", "role": "admin"})
    with pytest.raises(HTTPException) as exc:
        get_order_create_actor(req)
    assert exc.value.status_code == 403


def test_order_create_rejects_anonymous():
    with pytest.raises(HTTPException) as exc:
        get_order_create_actor(_request())
    assert exc.value.status_code == 401


def test_order_create_rejects_service_without_scope():
    req = _request(service={"service": "cart-service", "scopes": ["orders:rollback"]})
    with pytest.raises(HTTPException) as exc:
        get_order_create_actor(req)
    assert exc.value.status_code == 403


def test_order_create_accepts_cart_service():
    req = _request(service={"service": "cart-service", "scopes": ["orders:create", "orders:rollback"]})
    actor = get_order_create_actor(req)
    assert actor["actor_type"] == "service"


# ─── payment.completed : montant/devise == commande ──────────────────────────

def test_payment_covers_exact_amount():
    assert payment_covers_order("500.00", "USD", Decimal("500"), "USD")


def test_payment_covers_currency_case_insensitive():
    assert payment_covers_order("12.5", "usd", Decimal("12.50"), "USD")


@pytest.mark.parametrize("amount,currency", [
    ("0.01", "USD"),       # sous-paiement
    ("500.00", "CDF"),     # mauvaise devise
    (None, "USD"),         # montant absent
    ("abc", "USD"),        # montant invalide
    ("500.00", None),      # devise absente
])
def test_payment_does_not_cover_order(amount, currency):
    assert not payment_covers_order(amount, currency, Decimal("500.00"), "USD")


def test_order_service_rejects_user_actor():
    from unittest.mock import Mock

    from app.services.order_service import OrderService

    with pytest.raises(HTTPException) as exc:
        OrderService(Mock())._validate_create_actor(
            data=Mock(), actor={"actor_type": "user", "role": "customer"},
        )
    assert exc.value.status_code == 403


def test_internal_payment_snapshot_route_registered(monkeypatch):
    from fastapi.testclient import TestClient

    from app.api.v1 import internal_router
    from app.main import create_app

    monkeypatch.setattr(internal_router.settings, "internal_api_key", "secret-key")
    resp = TestClient(create_app()).get(
        "/internal/orders/00000000-0000-4000-8000-000000000000/payment-snapshot"
    )
    assert resp.status_code == 401  # route montée et protégée (404 sinon)


def test_internal_key_required_when_configured(monkeypatch):
    from app.api.v1 import internal_router

    monkeypatch.setattr(internal_router.settings, "internal_api_key", "secret-key")
    with pytest.raises(HTTPException) as exc:
        internal_router.require_internal_key("wrong")
    assert exc.value.status_code == 401
    internal_router.require_internal_key("secret-key")  # ne lève pas


def test_internal_key_fail_closed_in_production(monkeypatch):
    from app.api.v1 import internal_router

    monkeypatch.setattr(internal_router.settings, "internal_api_key", "")
    monkeypatch.setattr(internal_router.settings, "environment", "production")
    with pytest.raises(HTTPException) as exc:
        internal_router.require_internal_key("")
    assert exc.value.status_code == 401
