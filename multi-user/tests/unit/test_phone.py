"""Téléphone du compte : mobile RDC ou numéro international."""
import pytest
from pydantic import ValidationError

from app.core.identity import normalize_phone
from app.db.schemas.user import UserSelfUpdate


@pytest.mark.parametrize("raw,expected", [
    ("0812345678", "+243812345678"),          # RDC, formats nationaux inchangés
    ("+243 81 234 5678", "+243812345678"),
    ("00243812345678", "+243812345678"),
    ("+33 6 12 34 56 78", "+33612345678"),    # international
    ("0033612345678", "+33612345678"),
    ("+1 (514) 555-0199", "+15145550199"),
    ("+250 788 123 456", "+250788123456"),
    ("", None),
    (None, None),
])
def test_normalize_phone_accepts(raw, expected):
    assert normalize_phone(raw) == expected


@pytest.mark.parametrize("raw", [
    "+243 71 234 5678",      # RDC mais préfixe non mobile : toujours refusé
    "0612345678",            # national non RDC sans indicatif : ambigu
    "+0612345678",           # indicatif invalide
    "+33 6",                 # trop court
    "+1234567890123456",     # trop long (> 15 chiffres)
    "+33 6 12 AB 56 78",
])
def test_normalize_phone_rejects(raw):
    with pytest.raises(ValueError):
        normalize_phone(raw)


def test_profile_accepts_international_number():
    assert UserSelfUpdate(phone_number="+33 6 12 34 56 78").phone_number == "+33612345678"
    with pytest.raises(ValidationError):
        UserSelfUpdate(phone_number="12")
