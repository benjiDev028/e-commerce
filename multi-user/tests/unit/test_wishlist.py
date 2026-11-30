"""Favoris liés au compte : ajout, limite, fusion à la connexion."""
import uuid
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest
from fastapi import HTTPException

from app.db.schemas.wishlist import WISHLIST_MAX_ITEMS, WishlistMerge, WishlistProduct
from app.services.wishlist_service import WishlistService

USER = uuid.uuid4()


def _product(pid=None, **over):
    data = dict(id=pid or uuid.uuid4(), title="Robe wax", price="25.00", currency="USD",
                main_image="/uploads/robe.webp", tenant_id=3, tenant_name="Mama Sarah",
                category={"id": str(uuid.uuid4()), "name": "Mode"}, stock=4)
    data.update(over)
    return WishlistProduct(**data)


def _row(product):
    return SimpleNamespace(product_id=product.id, snapshot=product.model_dump(mode="json"),
                           created_at=datetime.now(timezone.utc))


def _service(existing=()):
    svc = WishlistService.__new__(WishlistService)
    svc.repo = Mock(list_for_user=AsyncMock(return_value=[_row(p) for p in existing]),
                    upsert_many=AsyncMock(), remove=AsyncMock())
    return svc


@pytest.mark.asyncio
async def test_add_stores_json_snapshot():
    svc, p = _service(), _product()
    await svc.add(USER, p)
    (user_id, snapshots), _ = svc.repo.upsert_many.call_args
    assert user_id == USER and snapshots[0]["id"] == str(p.id) and snapshots[0]["price"] == "25.00"


@pytest.mark.asyncio
async def test_add_rejected_when_limit_reached():
    svc = _service([_product() for _ in range(WISHLIST_MAX_ITEMS)])
    with pytest.raises(HTTPException) as exc:
        await svc.add(USER, _product())
    assert exc.value.status_code == 409
    svc.repo.upsert_many.assert_not_called()


@pytest.mark.asyncio
async def test_add_existing_product_allowed_at_limit():
    items = [_product() for _ in range(WISHLIST_MAX_ITEMS)]
    svc = _service(items)
    await svc.add(USER, _product(items[0].id, price="20.00"))
    svc.repo.upsert_many.assert_awaited_once()


@pytest.mark.asyncio
async def test_merge_skips_existing_and_duplicates():
    kept = _product()
    svc = _service([kept])
    new = _product()
    await svc.merge(USER, [kept, new, new])
    (_, snapshots), _ = svc.repo.upsert_many.call_args
    assert [s["id"] for s in snapshots] == [str(new.id)]


def test_merge_payload_limited():
    with pytest.raises(ValueError):
        WishlistMerge(items=[_product() for _ in range(WISHLIST_MAX_ITEMS + 1)])


def test_snapshot_rejects_negative_price():
    with pytest.raises(ValueError):
        _product(price="-1")
