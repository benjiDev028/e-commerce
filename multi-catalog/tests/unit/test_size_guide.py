"""Guide des tailles : validation du tableau saisi par l'admin."""
import pytest
from pydantic import ValidationError

from app.db.schemas.category import CategoryUpdate, SizeGuide

HAUTS = {
    "unit": "cm",
    "columns": ["Taille", "Tour de poitrine", "Tour de taille"],
    "rows": [["S", "88-92", "72-76"], ["M", " 96-100 ", "80-84"]],
    "notes": "  Mesurez sous les bras.  ",
}


def test_valid_guide_is_cleaned():
    g = SizeGuide(**HAUTS)
    assert g.rows[1][1] == "96-100" and g.notes == "Mesurez sous les bras."


@pytest.mark.parametrize("over", [
    {"columns": ["Taille"]},                               # au moins une mesure
    {"rows": [["S", "88-92"]]},                            # ligne incomplète
    {"rows": [["", "88-92", "72-76"]]},                    # taille obligatoire
    {"unit": "km"},
    {"columns": ["Taille", ""] + ["x"]},                   # intitulé vide
])
def test_invalid_guides_rejected(over):
    with pytest.raises(ValidationError):
        SizeGuide(**{**HAUTS, **over})


def test_explicit_null_clears_guide():
    update = CategoryUpdate.model_validate({"size_guide": None})
    assert "size_guide" in update.model_fields_set and update.size_guide is None
    assert "size_guide" not in CategoryUpdate.model_validate({"name": "Sweats"}).model_fields_set
