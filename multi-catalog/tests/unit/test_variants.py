"""Variantes : règles serveur (options, combinaisons, SKU) et photos par option."""
import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from app.db.schemas.product import AttributeSchema, ProductVariantIn
from app.services.variant_rules import check_image_option, validate_variants

ATTRS = [{"name": "Couleur", "values": ["Bleu", "Rose"]}, {"name": "Taille", "values": ["S", "M"]}]
CATEGORY = [{"name": "Couleur", "values": ["Bleu", "Rose", "Noir"]}, {"name": "Taille", "values": ["XS", "S", "M", "L"]}]


def v(c, t, sku=None):
    return {"attrs": {"Couleur": c, "Taille": t}, "stock": 1, "sku": sku}


def test_valid_subset_of_category_values():
    validate_variants(ATTRS, [v("Bleu", "S"), v("Rose", "M", "SW-R-M")], CATEGORY)


@pytest.mark.parametrize("variants,category,message", [
    ([v("Bleu", "S"), v("Bleu", "S")], None, "double"),
    ([{"attrs": {"Couleur": "Bleu"}, "stock": 1}], None, "toutes les options"),
    ([v("Vert", "S")], None, "Vert"),
    ([v("Bleu", "S", "X"), v("Rose", "S", "X")], None, "Référence"),
    ([v("Bleu", "S")], [{"name": "Couleur", "values": ["Bleu"]}, {"name": "Taille", "values": ["S"]}], "non prévues"),
])
def test_invalid_variants_rejected(variants, category, message):
    with pytest.raises(HTTPException) as exc:
        validate_variants(ATTRS, variants, category)
    assert exc.value.status_code == 422 and message in exc.value.detail


def test_swatches_must_be_hex():
    AttributeSchema(name="Couleur", type="color", values=["Bleu nuit"], swatches={"Bleu nuit": "#1E2A4A"})
    with pytest.raises(ValidationError):
        AttributeSchema(name="Couleur", type="color", values=["Bleu"], swatches={"Bleu": "bleu"})


def test_variant_in_keeps_id_and_cleans_sku():
    data = ProductVariantIn(id="2f1c…", attrs={"Taille": "M"}, stock=3, sku="  ")
    assert data.id == "2f1c…" and data.sku is None


def test_image_option_must_belong_to_product():
    assert check_image_option(ATTRS, " Rose ") == "Rose"
    assert check_image_option(ATTRS, "") is None
    with pytest.raises(HTTPException):
        check_image_option(ATTRS, "Vert")


# ─── Devise : USD uniquement ─────────────────────────────────────────────────

@pytest.mark.parametrize("currency, ok", [("USD", True), ("CDF", False), ("EUR", False), ("GBP", False)])
def test_product_currency_must_be_payable(currency, ok):
    import uuid
    from pydantic import ValidationError
    from app.db.schemas.product import ProductCreate
    data = {"category_id": uuid.uuid4(), "title": "Robe", "price": "10.00", "currency": currency}
    if ok:
        assert ProductCreate(**data).currency.value == currency
    else:
        with pytest.raises(ValidationError, match="USD"):
            ProductCreate(**data)
