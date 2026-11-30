"""Panier contenant un article d'une boutique fermée depuis l'ajout."""
import uuid
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest
from fastapi import HTTPException

from app.services.cart_service import CartService, UNAVAILABLE_TENANT_NAME


def _item(tenant_id):
    return SimpleNamespace(
        id=uuid.uuid4(), tenant_id=tenant_id, product_id=str(uuid.uuid4()), variant_id=None,
        selected_attributes=None, title_snapshot="Pagne", image_snapshot=None,
        unit_price_snapshot=Decimal("10.00"), qty=1, currency="USD",
    )


def _service(items, tenant_lookup):
    svc = CartService(Mock())
    cart = SimpleNamespace(id=uuid.uuid4(), status="ACTIVE")
    svc.resolve_active_cart = AsyncMock(return_value=cart)
    svc.item_repository = Mock(list_by_cart=AsyncMock(return_value=items))
    svc.catalog_client = Mock(get_active_product=AsyncMock(
        return_value=SimpleNamespace(stock=5, variants=[])))
    svc.tenant_client = Mock(get_public_tenant=AsyncMock(side_effect=tenant_lookup))
    return svc


def _lookup(tid):
    if tid == 4:
        raise HTTPException(status_code=404, detail="Boutique introuvable.")
    return SimpleNamespace(id=tid, name="Kin Tech")


@pytest.mark.asyncio
async def test_cart_still_readable_when_a_shop_is_closed():
    svc = _service([_item(2), _item(4)], _lookup)
    cart = await svc.get_active_cart_details(user_id=uuid.uuid4(), cart_token=None)
    groups = {g.tenant_id: g for g in cart.tenants}
    assert groups[2].tenant_name == "Kin Tech" and groups[2].items[0].stock == 5
    assert groups[4].tenant_name == UNAVAILABLE_TENANT_NAME
    assert groups[4].items[0].stock == 0   # affiché en rupture : non commandable


@pytest.mark.asyncio
async def test_tenant_service_down_still_errors():
    def down(tid):
        raise HTTPException(status_code=502, detail="indisponible")
    svc = _service([_item(2)], down)
    with pytest.raises(HTTPException) as exc:
        await svc.get_active_cart_details(user_id=uuid.uuid4(), cart_token=None)
    assert exc.value.status_code == 502


@pytest.mark.asyncio
async def test_cart_shows_client_prices_and_included_fees():
    from app.core import fee_rates
    fee_rates.set_rates("3.5", "2")
    try:
        item = _item(2)
        item.unit_price_snapshot, item.qty = Decimal("20.00"), 2
        svc = _service([item], _lookup)
        cart = await svc.get_active_cart_details(user_id=uuid.uuid4(), cart_token=None)
    finally:
        fee_rates.set_rates("3.5", "0")
    line = cart.tenants[0].items[0]
    assert (line.unit_price_snapshot, line.client_unit_price, line.client_subtotal) == (20.0, 21.14, 42.28)
    assert (cart.tenants[0].total, cart.tenants[0].service_fee) == (42.28, 2.28)
    assert (cart.total, cart.service_fee) == (42.28, 2.28)
    assert (cart.fees.maishapay_pct, cart.fees.zariha_pct) == (3.5, 2.0)
