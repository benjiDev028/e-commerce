"""Règles des variantes, appliquées côté serveur (le formulaire n'est pas une garantie)."""
from fastapi import HTTPException, status

# Assez pour des photos par couleur (ex. 3 couleurs × 3 photos + photos communes)
MAX_PRODUCT_IMAGES = 12


def option_values(attributes: list[dict] | None) -> set[str]:
    """Toutes les valeurs d'options du produit (une photo peut illustrer l'une d'elles)."""
    return {v for a in (attributes or []) for v in a.get("values", [])}


def check_image_option(attributes: list[dict] | None, option_value: str | None) -> str | None:
    value = (option_value or "").strip() or None
    if value and value not in option_values(attributes):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"« {value} » n'est pas une option de ce produit",
        )
    return value


def validate_variants(attributes: list[dict], variants: list[dict], category_attributes: list[dict] | None = None) -> None:
    """- options du produit = sous-ensemble des valeurs de la catégorie (si définies) ;
    - chaque variante renseigne exactement les options du produit, avec des valeurs permises ;
    - aucune combinaison en double ; SKU uniques dans le produit."""
    def fail(detail: str):
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=detail)

    if category_attributes:
        allowed = {a["name"]: set(a["values"]) for a in category_attributes}
        for attr in attributes:
            if attr["name"] not in allowed:
                fail(f"Option « {attr['name']} » inconnue pour cette catégorie")
            extra = set(attr["values"]) - allowed[attr["name"]]
            if extra:
                fail(f"Valeurs non prévues pour « {attr['name']} » : {', '.join(sorted(extra))}")

    if not variants:
        return
    options = {a["name"]: set(a["values"]) for a in attributes}
    seen: set[tuple] = set()
    skus: set[str] = set()
    for v in variants:
        attrs = v["attrs"]
        if set(attrs) != set(options):
            fail("Chaque variante doit renseigner toutes les options du produit, et seulement elles")
        for name, value in attrs.items():
            if value not in options[name]:
                fail(f"« {value} » n'est pas une valeur sélectionnée pour « {name} »")
        combo = tuple(sorted(attrs.items()))
        if combo in seen:
            fail(f"Combinaison en double : {' / '.join(attrs.values())}")
        seen.add(combo)
        if v.get("sku"):
            if v["sku"] in skus:
                fail(f"Référence en double : {v['sku']}")
            skus.add(v["sku"])
