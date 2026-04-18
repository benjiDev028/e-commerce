from enum import Enum


class Currency(str, Enum):
    eur = "EUR"
    usd = "USD"
    gbp = "GBP"
    mad = "MAD"
    cad = "CAD"
    chf = "CHF"
