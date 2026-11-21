"""Prix client (frais inclus) renvoyé par l'API catalog : fiche, listes, variantes,
filtres de prix et SEO. Le prix vendeur `price` reste inchangé."""
import uuid
from decimal import Decimal as D
from unittest.mock import AsyncMock, MagicMock

import pytest

from app.core import fee_rates
from app.db.schemas.product import CategoryRef, ProductListItem, ProductVariantRead
from app.services.product_service import ProductService
from app.services.seo_service import SeoService


@pytest.fixture(autouse=True)
def rates():
    fee_rates.set_rates("3.5", "2")
    yield
    fee_rates.set_rates("3.5", "0")


def _item(price="20", min_variant=None):
    return ProductListItem(
        id=uuid.uuid4(), tenant_id=1, tenant_name="Boutique", title="T-shirt",
        category=CategoryRef(id=uuid.uuid4(), name="Mode"),
        price=D(price), currency="USD", stock=3,
        min_variant_price=D(min_variant) if min_variant else None,
    )


def test_list_item_exposes_client_price_and_keeps_seller_price():
    data = _item("20", "15").model_dump()
    assert data["price"] == D("20")
    assert data["client_price"] == D("21.14")
    assert data["client_min_variant_price"] == D("15.86")


def test_client_price_follows_rate_change():
    item = _item("20")
    fee_rates.set_rates("3.5", "3")
    assert item.client_price == D("21.35")


def test_variant_without_own_price():
    v = ProductVariantRead(id=uuid.uuid4(), attrs={"taille": "M"}, stock=1, price=None)
    assert v.client_price is None
    v2 = ProductVariantRead(id=uuid.uuid4(), attrs={"taille": "L"}, stock=1, price=D("25"))
    assert v2.client_price == D("26.43")


@pytest.mark.asyncio
async def test_price_filters_are_client_prices():
    svc = ProductService(MagicMock())
    svc.repo = MagicMock()
    svc.repo.get_listing = AsyncMock(return_value=([], 0, False))
    svc._resolve_tenants = AsyncMock(return_value={})
    await svc.get_products(tenant_id=None, category_id=None, q=None, min_price=D("21.14"),
                           max_price=D("105.70"), currency=None, sort="newest", page=1, limit=20)
    kwargs = svc.repo.get_listing.await_args.kwargs
    assert kwargs["min_price"] == D("20.00")
    assert kwargs["max_price"] == D("100.00")


def test_seo_list_shows_client_price():
    html = SeoService.__new__(SeoService)._product_list_html([_item("20")])
    assert "21.14 USD" in html and "20.00 USD" not in html
