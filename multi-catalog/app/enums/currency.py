from enum import Enum


class Currency(str, Enum):
    cdf = "CDF"
    eur = "EUR"
    usd = "USD"
    gbp = "GBP"
    mad = "MAD"
    cad = "CAD"
    chf = "CHF"


# Devises proposées aux vendeurs : celles que MaishaPay encaisse en RDC
# (Mobile Money : CDF / USD ; carte : USD). Les autres restent lisibles en base.
SELLABLE_CURRENCIES = {Currency.usd, Currency.cdf}
