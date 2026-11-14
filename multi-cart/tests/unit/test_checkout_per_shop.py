"""Commande boutique par boutique : les autres articles restent dans le panier."""
import uuid
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest

from app.db.schemas.cart import CartCheckoutRequest
from app.services.cart_service import CartService, checkout_idempotency_key, split_checkout_items


def _item(tenant_id, qty=1, price="10.00"):
    return SimpleNamespace(
        id=str(uuid.uuid4()), tenant_id=tenant_id, product_id=str(uuid.uuid4()), variant_id=None,
        selected_attributes=None, title_snapshot="Robe", image_snapshot=None,
        unit_price_snapshot=price, qty=qty, currency="USD",
    )


def test_split_by_shop():
    a, b = _item(1), _item(2)
    assert split_checkout_items([a, b], 1) == ([a], [b])
    assert split_checkout_items([a, b], None) == ([a, b], [])


def test_idempotency_key_changes_with_items():
    a, b = _item(1), _item(1)
    k1 = checkout_idempotency_key("c1", 1, [a, b])
    assert k1 == checkout_idempotency_key("c1", 1, [b, a])      # ordre indifférent
    assert k1 != checkout_idempotency_key("c1", 1, [a])         # autres articles
    a.qty = 3
    assert k1 != checkout_idempotency_key("c1", 1, [a, b])      # autre quantité
    assert len(k1) <= 128


def _service(items):
    svc = CartService(Mock(delete=AsyncMock(), commit=AsyncMock()))
    cart = SimpleNamespace(id=uuid.uuid4())
    svc.resolve_active_cart = AsyncMock(return_value=cart)
    svc.item_repository = Mock(list_by_cart=AsyncMock(return_value=items))
    svc.repository = Mock(update_status=AsyncMock())
    svc.catalog_client = Mock(
        get_active_product=AsyncMock(return_value=SimpleNamespace(stock=99, title="Robe")),
        decrement_stock_batch=AsyncMock(), restore_stock_batch=AsyncMock(),
    )
    svc.tenant_client = Mock(get_public_tenant=AsyncMock(return_value=SimpleNamespace(name="Mama Sarah")))
    svc.order_client = Mock(create_order=AsyncMock(
        return_value=SimpleNamespace(order_id=uuid.uuid4(), order_code="AB12CD34", status="PENDING")))
    return svc


REQ = dict(delivery_method="HOME", address_snapshot={"city": "Kinshasa"}, payment_timing="PAY_NOW")


@pytest.mark.asyncio
async def test_checkout_one_shop_keeps_the_others():
    a1, a2, b = _item(1), _item(1, qty=2), _item(2)
    svc = _service([a1, a2, b])
    res = await svc.checkout(checkout_data=CartCheckoutRequest(**REQ, tenant_id=1), user_id=uuid.uuid4())

    assert len(res.orders) == 1 and res.orders[0].tenant_id == 1
    assert res.total == float(Decimal("30.00"))
    sent = svc.catalog_client.decrement_stock_batch.await_args.args[0]
    assert {s["product_id"] for s in sent} == {a1.product_id, a2.product_id}
    deleted = {c.args[0].id for c in svc.db.delete.await_args_list}
    assert deleted == {a1.id, a2.id}
    svc.repository.update_status.assert_not_awaited()


@pytest.mark.asyncio
async def test_checkout_last_shop_closes_cart():
    svc = _service([_item(2)])
    await svc.checkout(checkout_data=CartCheckoutRequest(**REQ, tenant_id=2), user_id=uuid.uuid4())
    svc.repository.update_status.assert_awaited_once()
    svc.db.delete.assert_not_awaited()


@pytest.mark.asyncio
async def test_checkout_unknown_shop_is_refused():
    svc = _service([_item(2)])
    with pytest.raises(Exception) as exc:
        await svc.checkout(checkout_data=CartCheckoutRequest(**REQ, tenant_id=7), user_id=uuid.uuid4())
    assert getattr(exc.value, "status_code", None) == 400
    svc.order_client.create_order.assert_not_awaited()


@pytest.mark.asyncio
@pytest.mark.parametrize("item_currency, product_currency", [("CDF", None), ("USD", "CDF")])
async def test_checkout_refuses_non_usd(item_currency, product_currency):
    """Tout est en dollars : un article en CDF bloque la commande (sinon USD + CDF additionnés)."""
    from fastapi import HTTPException

    ok, other = _item(1), _item(1)
    other.currency = item_currency
    svc = _service([ok, other])
    svc.catalog_client.get_active_product = AsyncMock(
        return_value=SimpleNamespace(stock=99, title="Pagne", currency=product_currency))
    with pytest.raises(HTTPException) as exc:
        await svc.checkout(checkout_data=CartCheckoutRequest(**REQ, tenant_id=1), user_id=uuid.uuid4())
    assert exc.value.status_code == 409 and "dollars" in exc.value.detail
    svc.catalog_client.decrement_stock_batch.assert_not_awaited()
    svc.order_client.create_order.assert_not_awaited()
