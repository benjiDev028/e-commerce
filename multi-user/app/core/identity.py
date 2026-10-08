"""Mise en forme des données d'identité saisies par les utilisateurs.

Fichier identique dans multi-user, multi-tenant, multi-order et multi-payment :
toute modification doit être reportée dans les quatre services.

- noms : « jean-PAUL d'almeida » → « Jean-Paul D'Almeida »
- e-mail : minuscules, sans espaces autour
- téléphone : mobile RDC uniquement, enregistré en « +243XXXXXXXXX »
"""
import re

# Préfixes mobiles RDC (2 premiers chiffres après +243) → opérateur
DRC_MOBILE_PREFIXES = {
    "81": "mpesa", "82": "mpesa", "83": "mpesa",          # Vodacom (M-Pesa)
    "97": "airtel", "98": "airtel", "99": "airtel",       # Airtel Money
    "80": "orange", "84": "orange", "85": "orange", "89": "orange",  # Orange Money
    "90": "africell",                                     # Africell
}

OPERATOR_LABELS = {"mpesa": "M-Pesa (Vodacom)", "airtel": "Airtel Money", "orange": "Orange Money", "africell": "Africell"}

PHONE_ERROR = "Numéro invalide : mobile RDC attendu, ex. 0812345678 ou +243 81 234 5678"


def title_name(value):
    """Majuscule au début de chaque mot (et après « - » ou « ' »), le reste en minuscules."""
    if value is None:
        return None
    value = " ".join(str(value).split())
    if not value:
        return None
    return re.sub(r"(^|[\s\-'’])(\w)", lambda m: m.group(1) + m.group(2).upper(), value.lower())


def normalize_email(value):
    if value is None:
        return None
    return str(value).strip().lower()


def normalize_drc_mobile(value):
    """0812345678, 812345678, 243812345678, 00243…, +243 81 234 5678 → +243812345678.
    Vide → None. Lève ValueError si ce n'est pas un mobile RDC."""
    if value is None:
        return None
    digits = re.sub(r"[\s\-.()/]", "", str(value))
    if not digits:
        return None
    if digits.startswith("+"):
        digits = digits[1:]
    elif digits.startswith("00"):
        digits = digits[2:]
    if not digits.isdigit():
        raise ValueError(PHONE_ERROR)
    if len(digits) == 12 and digits.startswith("243"):
        national = digits[3:]
    elif len(digits) == 10 and digits.startswith("0"):
        national = digits[1:]
    elif len(digits) == 9:
        national = digits
    else:
        raise ValueError(PHONE_ERROR)
    if national[:2] not in DRC_MOBILE_PREFIXES:
        raise ValueError(PHONE_ERROR)
    return "+243" + national


def drc_operator(phone):
    """Opérateur d'un numéro déjà normalisé (+243XXXXXXXXX), sinon None."""
    if not phone or not phone.startswith("+243"):
        return None
    return DRC_MOBILE_PREFIXES.get(phone[4:6])


def check_operator(phone, operator):
    """Le numéro (normalisé) appartient-il à l'opérateur choisi ? Lève ValueError sinon."""
    if not phone or not operator:
        return
    actual = drc_operator(phone)
    if actual and actual != operator.lower():
        raise ValueError(
            f"Ce numéro est un numéro {OPERATOR_LABELS.get(actual, actual)}, "
            f"pas {OPERATOR_LABELS.get(operator.lower(), operator)} : choisissez le bon opérateur"
        )
