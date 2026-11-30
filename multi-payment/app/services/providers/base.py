"""Interface commune PaymentProvider — implémentée par v2 (Mobile Money) et v3 (Carte).

Ne dépend pas du transport HTTP : les collecteurs reçoivent la payload déjà construite
et retournent un ``ProviderResult`` normalisé (statut + référence + lien de paiement).
"""

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from decimal import ROUND_HALF_UP, Decimal
from typing import Optional

# Statuts normalisés (indépendants du provider)
PENDING = "PENDING"
PAID    = "PAID"
FAILED  = "FAILED"


def format_amount(amount, currency: str) -> str:
    """Montant envoyé à MaishaPay : entier en CDF, 2 décimales en USD.
    (str(float()) donnait « 1e-05 » ou « 135.1 » selon les valeurs.)"""
    value = Decimal(str(amount))
    exp = Decimal("1") if (currency or "").upper() == "CDF" else Decimal("0.01")
    return str(value.quantize(exp, rounding=ROUND_HALF_UP))


@dataclass
class ProviderResult:
    status: str                                   # PENDING | PAID | FAILED
    provider_reference: Optional[str] = None      # transactionId retourné par MaishaPay
    payment_page_url: Optional[str] = None        # lien réutilisable (carte v3)
    description: str = ""
    raw_response: Optional[dict] = field(default=None, repr=False)
    amount: Optional[Decimal] = None              # montant lu par le lookup (si fourni)
    currency: Optional[str] = None


def lookup_amount(data: dict) -> tuple[Optional[Decimal], Optional[str]]:
    """Montant + devise d'une réponse Transaction Lookup, si MaishaPay les donne
    (order.amount, amount ou order.cost.amount). None si absent ou illisible."""
    order = data.get("order") if isinstance(data.get("order"), dict) else {}
    cost = order.get("cost") if isinstance(order.get("cost"), dict) else {}
    raw = order.get("amount") or data.get("amount") or cost.get("amount")
    currency = order.get("currency") or data.get("currency") or cost.get("currency")
    try:
        amount = Decimal(str(raw)) if raw not in (None, "") else None
    except Exception:  # noqa: BLE001
        amount = None
    return amount, (str(currency).strip().upper() or None) if currency else None


class PaymentProvider(ABC):
    """Contrat commun : initier un paiement et vérifier son statut réel."""

    name: str = "generic"

    @abstractmethod
    async def initiate(self, **kwargs) -> ProviderResult:
        """Initie un paiement chez MaishaPay.

        kwargs varient par implémentation (mobile money : phone/operator ;
        carte : données carte). Doit retourner un ProviderResult normalisé.
        """

    @abstractmethod
    async def verify(self, provider_reference: str) -> ProviderResult:
        """Transaction Lookup : vérifie le statut réel d'une transaction.

        Utilisé pour la carte (le callback GET est altérable en transit) :
        on ne marque jamais PAID sur la seule foi du callback.
        """