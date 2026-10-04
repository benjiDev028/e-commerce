"""fetch_order_payment_snapshot : fail-closed + clé interne transmise."""
from decimal import Decimal

import httpx
import pytest
from fastapi import HTTPException

from app.core import order_client


def _patch_transport(monkeypatch, handler):
    real = httpx.AsyncClient

    def factory(*args, **kwargs):
        kwargs["transport"] = httpx.MockTransport(handler)
        return real(*args, **kwargs)

    monkeypatch.setattr(order_client.httpx, "AsyncClient", factory)


@pytest.mark.asyncio
async def test_snapshot_ok_sends_internal_key(monkeypatch):
    monkeypatch.setattr(order_client.settings, "INTERNAL_API_KEY", "k-123")
    seen = {}

    def handler(request):
        seen["key"] = request.headers.get("X-Internal-Api-Key")
        seen["path"] = request.url.path
        return httpx.Response(200, json={"order_id": "o1", "total": "42.50", "currency": "USD"})

    _patch_transport(monkeypatch, handler)
    snap = await order_client.fetch_order_payment_snapshot("o1")
    assert snap["total"] == Decimal("42.50")
    assert seen == {"key": "k-123", "path": "/internal/orders/o1/payment-snapshot"}


@pytest.mark.asyncio
async def test_snapshot_not_found(monkeypatch):
    _patch_transport(monkeypatch, lambda r: httpx.Response(404, json={}))
    with pytest.raises(HTTPException) as exc:
        await order_client.fetch_order_payment_snapshot("o1")
    assert exc.value.status_code == 404


@pytest.mark.asyncio
async def test_snapshot_unauthorized_is_fail_closed(monkeypatch):
    _patch_transport(monkeypatch, lambda r: httpx.Response(401, json={}))
    with pytest.raises(HTTPException) as exc:
        await order_client.fetch_order_payment_snapshot("o1")
    assert exc.value.status_code == 503


@pytest.mark.asyncio
async def test_snapshot_unreachable_is_fail_closed(monkeypatch):
    def handler(request):
        raise httpx.ConnectError("down", request=request)

    _patch_transport(monkeypatch, handler)
    with pytest.raises(HTTPException) as exc:
        await order_client.fetch_order_payment_snapshot("o1")
    assert exc.value.status_code == 503
