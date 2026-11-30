"""Adresse : code postal facultatif (peu utilisé en RDC)."""
from app.db.schemas.address import AddressCreate


def test_postal_code_optional():
    a = AddressCreate(street="12 av. de la Paix", city="Kinshasa", country_code="cd")
    assert a.postal_code == "" and a.country_code == "CD"


def test_postal_code_cleaned():
    assert AddressCreate(city="Kinshasa", country_code="CD", postal_code=" b1000 ").postal_code == "B1000"
    assert AddressCreate(city="Kinshasa", country_code="CD", postal_code=None).postal_code == ""
