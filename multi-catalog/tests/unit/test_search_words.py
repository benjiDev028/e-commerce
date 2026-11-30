"""Recherche : découpage des mots (jokers SQL et ponctuation retirés)."""
from app.repositories.product_repository import _search_words


def test_words_lowercased_and_split():
    assert _search_words("iPhone 17  Pro") == ["iphone", "17", "pro"]


def test_sql_wildcards_and_punctuation_removed():
    assert _search_words("%_") == []
    assert _search_words("savon-noir!") == ["savon", "noir"]


def test_accents_kept_for_unaccent_in_sql():
    assert _search_words("Téléphone") == ["téléphone"]


def test_word_count_capped():
    assert len(_search_words("a b c d e f g h")) == 6
