"""Frais de service payés par le client — règle de calcul UNIQUE de Zariha.

⚠️ Fichier copié à l'identique dans catalog, cart et order (app/services/pricing.py)
avec les mêmes tests (tests/unit/test_pricing.py). Toute modification se fait dans
les quatre copies : test_pricing vérifie les mêmes valeurs partout.

Principe (validé le 2026-11-21) :
- le vendeur fixe son prix ; la boutique reçoit ce prix (moins sa commission
  éventuelle, réglée à part dans payment) ;
- le client paie en plus les frais MaishaPay (m %) et les frais de service Zariha (z %) ;
- le prix affiché au client est le prix final, frais inclus, partout sur le site.

MaishaPay prélève m % du montant DÉBITÉ (frais à la charge du marchand). Pour que
Zariha touche bien z % du prix vendeur, le prix client est :

    prix client = prix vendeur × (1 + z) / (1 − m)

arrondi au centime SUPÉRIEUR par article : la part de Zariha n'est ainsi jamais
négative, et le total d'une commande est la somme exacte des prix affichés.
"""
from decimal import ROUND_HALF_UP, ROUND_UP, Decimal
from typing import Iterable, NamedTuple

CENT = Decimal("0.01")
HUNDRED = Decimal("100")

# Bornes acceptées pour les taux (en %). MaishaPay < 100 sinon la formule n'a pas de sens.
MAX_MAISHAPAY_PCT = Decimal("20")
MAX_ZARIHA_PCT = Decimal("50")


def to_decimal(value) -> Decimal:
    """Jamais de float dans les montants : passe par str (0.1 → '0.1', pas 0.1000000000000000055)."""
    if isinstance(value, Decimal):
        return value
    return Decimal(str(value))


def check_rates(maishapay_pct, zariha_pct) -> tuple[Decimal, Decimal]:
    m, z = to_decimal(maishapay_pct), to_decimal(zariha_pct)
    if not (Decimal("0") <= m < MAX_MAISHAPAY_PCT):
        raise ValueError(f"taux MaishaPay invalide : {m} % (0 ≤ m < {MAX_MAISHAPAY_PCT})")
    if not (Decimal("0") <= z <= MAX_ZARIHA_PCT):
        raise ValueError(f"taux Zariha invalide : {z} % (0 ≤ z ≤ {MAX_ZARIHA_PCT})")
    return m, z


def client_unit_price(seller_price, maishapay_pct, zariha_pct) -> Decimal:
    """Prix affiché au client pour UN article, frais inclus."""
    m, z = check_rates(maishapay_pct, zariha_pct)
    price = to_decimal(seller_price)
    if price <= 0:
        return price.quantize(CENT)
    # Une seule division : si le résultat exact tombe sur un centime, Decimal le
    # rend exact (pas de faux « 20.0000…01 » arrondi au centime supérieur).
    exact = price * (HUNDRED + z) / (HUNDRED - m)
    return exact.quantize(CENT, rounding=ROUND_UP)


def seller_price_floor(client_price, maishapay_pct, zariha_pct) -> Decimal:
    """Inverse approché (filtres « prix min/max » saisis en prix client) :
    plus petit prix vendeur dont le prix client peut atteindre client_price."""
    m, z = check_rates(maishapay_pct, zariha_pct)
    value = to_decimal(client_price) * (HUNDRED - m) / (HUNDRED + z)
    return value.quantize(CENT, rounding=ROUND_HALF_UP)


class FeeBreakdown(NamedTuple):
    seller_subtotal: Decimal     # somme des prix vendeur (ce que la boutique a fixé)
    total: Decimal               # somme des prix client = montant débité
    service_fee: Decimal         # total − seller_subtotal (affiché « frais de service inclus »)
    maishapay_fee: Decimal       # estimation : m % du total, ce que MaishaPay retient
    zariha_fee: Decimal          # le reste : revenu Zariha sur les frais (absorbe les centimes)
    maishapay_pct: Decimal
    zariha_pct: Decimal


def order_breakdown(lines: Iterable[tuple], maishapay_pct, zariha_pct) -> FeeBreakdown:
    """lines : (prix vendeur unitaire, quantité). Total = somme des prix client affichés."""
    m, z = check_rates(maishapay_pct, zariha_pct)
    seller_subtotal = Decimal("0.00")
    total = Decimal("0.00")
    for unit_price, qty in lines:
        qty = int(qty)
        seller_subtotal += to_decimal(unit_price).quantize(CENT) * qty
        total += client_unit_price(unit_price, m, z) * qty
    maishapay_fee = (total * m / HUNDRED).quantize(CENT, rounding=ROUND_HALF_UP)
    service_fee = total - seller_subtotal
    return FeeBreakdown(
        seller_subtotal=seller_subtotal.quantize(CENT),
        total=total.quantize(CENT),
        service_fee=service_fee.quantize(CENT),
        maishapay_fee=maishapay_fee,
        zariha_fee=(service_fee - maishapay_fee).quantize(CENT),
        maishapay_pct=m,
        zariha_pct=z,
    )
