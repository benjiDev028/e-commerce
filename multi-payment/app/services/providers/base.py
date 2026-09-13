"""Interface commune PaymentProvider — implémentée par v2 (Mobile Money) et v3 (Carte).

Ne dépend pas du transport HTTP : les collecteurs reçoivent la payload déjà construite
et retournent un ``ProviderResult`` normalisé (statut + référence + lien de paiement).
"""

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Optional

# Statuts normalisés (indépendants du provider)
PENDING = "PENDING"
PAID    = "PAID"
FAILED  = "FAILED"


@dataclass
class ProviderResult:
    status: str                                   # PENDING | PAID | FAILED
    provider_reference: Optional[str] = None      # transactionId retourné par MaishaPay
    payment_page_url: Optional[str] = None        # lien réutilisable (carte v3)
    description: str = ""
    raw_response: Optional[dict] = field(default=None, repr=False)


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