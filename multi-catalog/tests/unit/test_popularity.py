"""Popularité : tri « popular » et compteur de ventes exposé dans l'API."""
import uuid

from app.db.schemas.product import CategoryRef, ProductListItem
from app.repositories.product_repository import _SORT_MAP


def test_popular_sort_orders_by_sold_count_desc():
    assert "popular" in _SORT_MAP
    assert "sold_count" in str(_SORT_MAP["popular"]) and "DESC" in str(_SORT_MAP["popular"])


def test_list_item_exposes_sold_count_defaulting_to_zero():
    item = ProductListItem(
        id=uuid.uuid4(), tenant_id=1, tenant_name="Boutique",
        category=CategoryRef(id=uuid.uuid4(), name="Mode"),
        title="Robe", price="10.00", currency="USD", stock=3,
    )
    assert item.sold_count == 0
