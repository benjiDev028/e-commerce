"""Règle de calcul des frais client — mêmes tests dans payment, catalog, cart et order."""
from decimal import Decimal as D

import pytest

from app.services.pricing import (
    check_rates,
    client_unit_price,
    order_breakdown,
    seller_price_floor,
)

M, Z = D("3.5"), D("2")


@pytest.mark.parametrize("seller, expected", [
    ("20", "21.14"),     # exemple validé avec l'user : vendeur 20 / Zariha 0,40 / MaishaPay 0,74
    ("5", "5.29"),
    ("100", "105.70"),
    ("7.99", "8.45"),
    ("140", "147.98"),
    ("0.01", "0.02"),
])
def test_client_price_examples(seller, expected):
    assert client_unit_price(D(seller), M, Z) == D(expected)


def test_zero_rates_keep_seller_price():
    assert client_unit_price(D("20"), 0, 0) == D("20.00")
    assert client_unit_price(D("19.99"), 0, 0) == D("19.99")


def test_exact_result_not_rounded_up():
    # 20 × 1,02 / 1 = 20,40 exactement : ne doit pas devenir 20,41.
    assert client_unit_price(D("20"), 0, 2) == D("20.40")


def test_float_input_does_not_drift():
    assert client_unit_price(19.99, 3.5, 2) == client_unit_price(D("19.99"), D("3.5"), D("2"))


@pytest.mark.parametrize("m, z", [("-1", "0"), ("20", "0"), ("3.5", "-0.1"), ("3.5", "51")])
def test_invalid_rates_refused(m, z):
    with pytest.raises(ValueError):
        check_rates(D(m), D(z))


def test_breakdown_single_item_matches_validated_example():
    b = order_breakdown([(D("20"), 1)], M, Z)
    assert (b.seller_subtotal, b.total, b.service_fee) == (D("20.00"), D("21.14"), D("1.14"))
    assert b.maishapay_fee == D("0.74")
    assert b.zariha_fee == D("0.40")


def test_breakdown_total_is_sum_of_displayed_prices():
    # 2 T-shirts à 20 + 1 casquette à 5 : le client paie ce qu'il a vu.
    b = order_breakdown([(D("20"), 2), (D("5"), 1)], M, Z)
    assert b.total == D("21.14") * 2 + D("5.29")
    assert b.seller_subtotal == D("45.00")
    assert b.total == b.seller_subtotal + b.service_fee
    assert b.service_fee == b.maishapay_fee + b.zariha_fee


@pytest.mark.parametrize("price", ["0.01", "0.99", "1", "3.33", "7.99", "12.5", "19.99", "99.99", "1234.56"])
@pytest.mark.parametrize("m, z", [("3.5", "0"), ("3.5", "2"), ("3", "5"), ("0", "0"), ("4.25", "7.5")])
def test_zariha_share_never_negative_and_seller_untouched(price, m, z):
    for qty in (1, 3, 17):
        b = order_breakdown([(D(price), qty)], D(m), D(z))
        assert b.zariha_fee >= 0, (price, m, z, qty, b)
        # Ce qui reste après MaishaPay couvre toujours le prix vendeur + la part Zariha.
        assert b.total - b.maishapay_fee - b.zariha_fee == b.seller_subtotal
        # Zariha touche au moins z % du prix vendeur (centimes d'arrondi en sa faveur).
        assert b.zariha_fee >= (b.seller_subtotal * D(z) / 100).quantize(D("0.01")) - D("0.01")


def test_seller_price_floor_inverts_client_price():
    for seller in ("5", "20", "100", "7.99"):
        client = client_unit_price(D(seller), M, Z)
        assert abs(seller_price_floor(client, M, Z) - D(seller)) <= D("0.01")
