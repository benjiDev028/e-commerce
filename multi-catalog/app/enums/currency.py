from enum import Enum


class Currency(str, Enum):
    cdf = "CDF"
    eur = "EUR"
    usd = "USD"
    gbp = "GBP"
    mad = "MAD"
    cad = "CAD"
    chf = "CHF"


# Tous les prix sont en dollars (décision du 2026-11-14) : une commande et un solde
# vendeur n'ont ainsi qu'une devise. Les autres restent lisibles en base (anciens
# produits) mais ne sont plus vendables.
SELLABLE_CURRENCIES = {Currency.usd}
