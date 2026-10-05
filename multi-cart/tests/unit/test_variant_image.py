"""Panier : la photo de l'article est celle de la couleur choisie."""
from types import SimpleNamespace as N

from app.services.cart_service import _variant_image

PRODUCT = N(main_image="/p/commun.jpg", images=[
    {"url": "/p/commun.jpg", "sort_order": 1, "option_value": None},
    {"url": "/p/bleu.jpg", "sort_order": 2, "option_value": "Bleu"},
    {"url": "/p/rose-1.jpg", "sort_order": 3, "option_value": "Rose"},
    {"url": "/p/rose-2.jpg", "sort_order": 4, "option_value": "Rose"},
])


def test_picks_first_photo_of_chosen_color():
    assert _variant_image(PRODUCT, {"Couleur": "Rose", "Taille": "M"}) == "/p/rose-1.jpg"


def test_falls_back_to_main_image():
    assert _variant_image(PRODUCT, {"Couleur": "Noir"}) == "/p/commun.jpg"
    assert _variant_image(PRODUCT, None) == "/p/commun.jpg"
