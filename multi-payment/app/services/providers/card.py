"""CardCollector — MaishaPay v3 ``POST /collect/v3/store/card``.

Renvoie (202) ``transactionStatus=PENDING`` + ``paymentPage`` (lien réutilisable).
Confirmation par callback **GET** — altérable en transit → toujours vérifier le
statut réel via ``verify()`` (Transaction Lookup) avant de marquer un paiement PAID.

Payload officielle (doc Postman v3) — **la saisie de la carte se fait SUR le
paymentPage (CyberSource)**, on n'envoie JAMAIS de numéro de carte ici :
::

    {
        "transactionReference": "pay-xxx",
        "order": {
            "amount": "1", "currency": "USD",
            "customerFirstname": "Joe", "customerLastname": "Doe",
            "customerAddress": "1 Crystal Palace", "customerCity": "Kinshasa",
            "customerPhoneNumber": "+24381XXXXXXX",
            "customerEmailAdress": "myemail@email.com"
        },
        "paymentChannel": {
            "channel": "CARD",
            "provider": "MASTERCARD",       # VISA | MASTERCARD
            "callbackUrl": "https://…"
        }
    }
"""

from decimal import Decimal

from app.core.config import settings
from app.core.logging import get_logger
from app.services.maishapay_client import MaishaPayClient, MaishaPayHTTPError
from app.services.providers.base import FAILED, PAID, PENDING, PaymentProvider, ProviderResult, format_amount, lookup_amount

logger = get_logger("card_collector")

# type de carte saisi au checkout (ou défaut) → provider MaishaPay v3
_CARD_TYPE_MAP = {
    "visa":             "VISA",
    "mastercard":       "MASTERCARD",
    "maestro":          "MASTERCARD",
    "amex":             "AMERICAN EXPRESS",   # doc : [VISA|MASTERCARD|AMERICAN EXPRESS]
    "american express": "AMERICAN EXPRESS",
}


class CardCollector(PaymentProvider):
    name = "maishapay-v3-card"

    def __init__(self, client: MaishaPayClient | None = None):
        self.client = client or MaishaPayClient()

    async def initiate(
        self,
        *,
        amount: Decimal,
        currency: str,
        transaction_reference: str,
        description: str = "",
        card_type: str = "visa",
        customer_firstname: str = "",
        customer_lastname: str = "",
        customer_address: str = "",
        customer_city: str = "",
        customer_phone_number: str = "",
        customer_email: str = "",
    ) -> ProviderResult:
        provider = _CARD_TYPE_MAP.get((card_type or "visa").lower(), "VISA")

        payload = {
            "transactionReference": transaction_reference,
            "order": {
                "amount":               format_amount(amount, currency),
                "currency":             currency.upper(),
                "customerFirstname":    customer_firstname or "Client",
                "customerLastname":     customer_lastname or "",
                "customerAddress":      customer_address or "—",
                "customerCity":         customer_city or "Kinshasa",
                "customerPhoneNumber":  customer_phone_number or "",
                "customerEmailAdress":  customer_email or "",
            },
            "paymentChannel": {
                "channel":     "CARD",
                "provider":    provider,
                "callbackUrl": settings.PAYMENT_LINK_BASE_URL + "/v1/payments/callback/card",
            },
        }

        resp = await self.client.post("/collect/v3/store/card", payload)
        data = self.client.unwrap(resp)

        status          = str(data.get("transactionStatus") or data.get("statusDescription") or "").strip().upper()
        tx_id           = data.get("transactionId") or data.get("transactionRefId")
        payment_page    = data.get("paymentPage") or data.get("redirectUrl")
        description_msg = data.get("message") or data.get("transactionDescription") or ""

        # v3 : 202 + PENDING par nature — on ne PAID pas ici, le callback + lookup décideront.
        if "DECLIN" in status or "FAIL" in status or "REJECT" in status:
            logger.warning("MaishaPay v3 DECLINED ref=%s: %s", transaction_reference, description_msg)
            raise MaishaPayHTTPError(description_msg or f"MaishaPay v3 DECLINED — ref={transaction_reference}")

        if "APPROV" in status:
            result_status = PAID
        else:
            result_status = PENDING

        logger.info(
            "MaishaPay v3 ref=%s status=%s page=%s tx=%s",
            transaction_reference, result_status,
            payment_page is not None, tx_id,
        )

        return ProviderResult(
            status=result_status,
            provider_reference=str(tx_id) if tx_id else None,
            payment_page_url=payment_page,
            description=description_msg,
            raw_response=resp,
        )

    async def verify(self, transaction_reference: str) -> ProviderResult:
        """Transaction Lookup — pour décider PAID depuis un callback GET non fiable."""
        payload = await self.client.lookup(transaction_reference)
        data = self.client.unwrap(payload)
        status = str(data.get("transactionStatus") or data.get("status") or "").strip().upper()

        if status == "ERROR":
            # Sentinel du client : le lookup lui-même a échoué (réseau, chemin 404…).
            # Statut INCONNU — on ne marque NI PAID NI FAILED sur un lookup défaillant.
            logger.warning(
                "MaishaPay lookup indisponible ref=%s — statut inconnu, reste PENDING",
                transaction_reference,
            )
            return ProviderResult(status=PENDING, description="lookup_unavailable")

        # Doc §3 : le lookup renvoie transactionStatus « SUCCESS » pour une collecte
        # approuvée. (Pas « APPROVED »/« PAID ».)
        if "APPROV" in status or status in ("SUCCESS", "PAID"):
            result_status = PAID
        elif "DECLIN" in status or "FAIL" in status:
            result_status = FAILED
        else:
            result_status = PENDING
        amount, currency = lookup_amount(data)
        return ProviderResult(
            status=result_status,
            provider_reference=str(data.get("transactionId") or data.get("transactionRefId") or ""),
            description=str(data.get("message") or ""),
            amount=amount,
            currency=currency,
        )