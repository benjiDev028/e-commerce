"""Règles de la documentation MaishaPay, vérifiées avant d'appeler MaishaPay.

Sans elles, MaishaPay refuse la transaction avec un message technique, souvent
après que la commande a déjà été créée.

Source : collection Postman officielle « Maishapay REST API DOC »
(Collection version 2.0 — mobile money, Card Collection v3 — carte).
"""
from decimal import Decimal

from fastapi import HTTPException, status

# Mobile money en RDC : CDF ou USD ; carte : USD ou EUR (doc « [USD|EURO] »)
MOBILE_MONEY_CURRENCIES = {"CDF", "USD"}
CARD_CURRENCIES = {"USD", "EUR"}

# Mobile money : minimum 100 en monnaie locale, 0,5 en USD
MOBILE_MONEY_MINIMUM = {"CDF": Decimal("100"), "USD": Decimal("0.5")}

MOBILE_MONEY_OPERATORS = {"mpesa", "airtel", "orange"}


def _refuse(detail: str) -> None:
    raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=detail)


def check_payment_rules(
    *, method: str, currency: str, amount: Decimal, phone: str | None, operator: str | None,
) -> None:
    currency = (currency or "").upper()
    if method == "MOBILE_MONEY":
        if currency not in MOBILE_MONEY_CURRENCIES:
            _refuse(f"Le paiement Mobile Money accepte uniquement le franc congolais (CDF) et le dollar (USD), "
                    f"pas {currency}.")
        minimum = MOBILE_MONEY_MINIMUM[currency]
        if Decimal(str(amount)) < minimum:
            _refuse(f"Montant trop faible pour le Mobile Money : minimum {minimum} {currency}.")
        if not phone:
            _refuse("Numéro Mobile Money requis.")
        if (operator or "").lower() not in MOBILE_MONEY_OPERATORS:
            _refuse("Choisissez votre opérateur Mobile Money (M-Pesa, Airtel Money ou Orange Money).")
    elif method == "CARD":
        if currency not in CARD_CURRENCIES:
            _refuse(f"Le paiement par carte accepte uniquement le dollar (USD) et l'euro (EUR), pas {currency}. "
                    "Choisissez le Mobile Money.")
        if Decimal(str(amount)) <= 0:
            _refuse("Montant invalide.")
        if not phone:
            # Exigé par MaishaPay pour la carte (customerPhoneNumber, format +243…)
            _refuse("Numéro de téléphone requis pour le paiement par carte.")
