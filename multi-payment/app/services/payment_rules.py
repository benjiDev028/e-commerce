"""Règles de la documentation MaishaPay, vérifiées avant d'appeler MaishaPay.

Sans elles, MaishaPay refuse la transaction avec un message technique, souvent
après que la commande a déjà été créée.

Source : collection Postman officielle « Maishapay REST API DOC »
(Collection version 2.0 — mobile money, Card Collection v3 — carte).
"""
from decimal import Decimal

from fastapi import HTTPException, status

# Tout est en dollars (décision du 2026-11-14), même si MaishaPay accepte aussi
# CDF (Mobile Money) et EUR (carte).
MOBILE_MONEY_CURRENCIES = {"USD"}
CARD_CURRENCIES = {"USD"}

# Mobile money : minimum 100 en monnaie locale, 0,5 en USD
MOBILE_MONEY_MINIMUM = {"USD": Decimal("0.5")}

MOBILE_MONEY_OPERATORS = {"mpesa", "airtel", "orange"}


def _refuse(detail: str) -> None:
    raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=detail)


def check_payment_rules(
    *, method: str, currency: str, amount: Decimal, phone: str | None, operator: str | None,
) -> None:
    currency = (currency or "").upper()
    if method == "MOBILE_MONEY":
        if currency not in MOBILE_MONEY_CURRENCIES:
            _refuse(f"Le paiement se fait en dollars (USD) uniquement, pas en {currency}.")
        minimum = MOBILE_MONEY_MINIMUM[currency]
        if Decimal(str(amount)) < minimum:
            _refuse(f"Montant trop faible pour le Mobile Money : minimum {minimum} {currency}.")
        if not phone:
            _refuse("Numéro Mobile Money requis.")
        if (operator or "").lower() not in MOBILE_MONEY_OPERATORS:
            _refuse("Choisissez votre opérateur Mobile Money (M-Pesa, Airtel Money ou Orange Money).")
    elif method == "CARD":
        if currency not in CARD_CURRENCIES:
            _refuse(f"Le paiement se fait en dollars (USD) uniquement, pas en {currency}.")
        if Decimal(str(amount)) <= 0:
            _refuse("Montant invalide.")
        if not phone:
            # Exigé par MaishaPay pour la carte (customerPhoneNumber, format +243…)
            _refuse("Numéro de téléphone requis pour le paiement par carte.")
