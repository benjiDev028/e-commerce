"""Expiration : jamais annuler une commande payée ou dont le paiement est en cours."""
from datetime import datetime, timedelta, timezone

import pytest

from app.core import payment_client
from app.core.order_expiry_worker import should_expire


def _patch(monkeypatch, result=None, exc=None):
    async def fake(order_id):
        if exc:
            raise exc
        return result
    monkeypatch.setattr(payment_client, "fetch_order_payment_status", fake)


def _ago(hours):
    return (datetime.now(timezone.utc) - timedelta(hours=hours)).isoformat()


@pytest.mark.asyncio
async def test_paid_is_not_expired(monkeypatch):
    _patch(monkeypatch, {"status": "PAID", "last_activity_at": _ago(10)})
    assert await should_expire("o1") is False


@pytest.mark.asyncio
async def test_recent_pending_is_not_expired(monkeypatch):
    _patch(monkeypatch, {"status": "PENDING", "last_activity_at": _ago(1)})
    assert await should_expire("o1") is False


@pytest.mark.asyncio
async def test_old_pending_is_expired(monkeypatch):
    _patch(monkeypatch, {"status": "PENDING", "last_activity_at": _ago(7)})
    assert await should_expire("o1") is True


@pytest.mark.asyncio
async def test_payment_unreachable_postpones(monkeypatch):
    _patch(monkeypatch, exc=payment_client.PaymentServiceUnavailable("down"))
    assert await should_expire("o1") is False


@pytest.mark.asyncio
@pytest.mark.parametrize("status", [None, "UNPAID", "FAILED"])
async def test_unpaid_is_expired(monkeypatch, status):
    _patch(monkeypatch, {"status": status, "last_activity_at": None})
    assert await should_expire("o1") is True
