"""MobileMoneyCollector — MaishaPay v2 ``POST /collect/v2/store/mobileMoney``.

Tous opérateurs (ORANGE, AIRTEL, MTN, MPESA), push USSD immédiat, confirmation par
callback POST (pas de lien réutilisable). Remplace l'ancien v1.0 (MPESA seul, synchrone).

Payload officielle (doc Postman v2) — **channel = ``MOBILEMONEY``** (un seul mot) :
::

    {
        "transactionReference": "pay-xxx",
        "order": {
            "amount": "10000", "currency": "CDF",
            "customerFullName": "Jean Dupont",
            "customerEmailAdress": "jean@email.com"
        },
        "paymentChannel": {
            "channel": "MOBILEMONEY",
            "provider": "AIRTEL",             # AIRTEL | ORANGE | MPESA | MTN
            "walletID": "+24399XXXXXXX",      # format international E.164
            "callbackUrl": "https://…"
        }
    }
"""

from decimal import Decimal

from app.core.config import settings
from app.core.logging import get_logger
from app.services.maishapay_client import MaishaPayClient, MaishaPayHTTPError
from app.services.providers.base import FAILED, PAID, PENDING, PaymentProvider, ProviderResult, format_amount, lookup_amount

logger = get_logger("mobile_money_collector")

# opérateur interne (frontend) → provider MaishaPay v2 (NOM EN MAJUSCULES)
_OPERATOR_MAP = {
    "mpesa":  "MPESA",
    "airtel": "AIRTEL",
    "orange": "ORANGE",
    "mtn":    "MTN",
}


class MobileMoneyCollector(PaymentProvider):
    name = "maishapay-v2-mobilemoney"

    def __init__(self, client: MaishaPayClient | None = None):
        self.client = client or MaishaPayClient()

    async def initiate(
        self,
        *,
        amount: Decimal,
        currency: str,
        phone: str,                          # E.164 : "+24399XXXXXXX"
        operator: str | None,
        transaction_reference: str,
        description: str = "",
        customer_name: str = "",              # requis par MaishaPay v2
        customer_email: str = "",             # requis par MaishaPay v2
    ) -> ProviderResult:
        provider = _OPERATOR_MAP.get((operator or "").lower())
        if not provider:
            # Jamais d'opérateur deviné : le numéro doit correspondre à l'opérateur
            raise MaishaPayHTTPError(f"Opérateur Mobile Money inconnu : {operator!r}")

        payload = {
            "transactionReference": transaction_reference,
            "order": {
                "amount":               format_amount(amount, currency),
                "currency":             currency.upper(),
                "customerFullName":     customer_name or "Client",
                "customerEmailAdress":  customer_email or "",
            },
            "paymentChannel": {
                "channel":     "MOBILEMONEY",
                "provider":    provider,
                "walletID":    phone,
                "callbackUrl": settings.PAYMENT_LINK_BASE_URL + "/v1/payments/callback/mobile-money",
            },
        }

        resp = await self.client.post("/collect/v2/store/mobileMoney", payload)
        data = self.client.unwrap(resp)

        status      = str(data.get("transactionStatus") or data.get("statusDescription") or "").strip().upper()
        tx_id       = data.get("transactionId") or data.get("transactionRefId")
        description = data.get("message") or data.get("transactionDescription") or ""

        # v2 renvoie 202 avec transactionStatus — classifier
        if "APPROV" in status or status == "200":
            result_status = PAID
        elif "DECLIN" in status or "FAIL" in status or "REJECT" in status:
            result_status = FAILED
        else:
            result_status = PENDING

        logger.info(
            "MaishaPay v2 ref=%s op=%s status=%s tx=%s",
            transaction_reference, provider, result_status, tx_id,
        )

        if result_status == FAILED:
            raise MaishaPayHTTPError(description or f"MaishaPay v2 DECLINED — ref={transaction_reference}")

        return ProviderResult(
            status=result_status,
            provider_reference=str(tx_id) if tx_id else None,
            description=description,
            raw_response=resp,
        )

    async def verify(self, transaction_reference: str) -> ProviderResult:
        payload = await self.client.lookup(transaction_reference)
        data = self.client.unwrap(payload)
        status = str(data.get("transactionStatus") or data.get("status") or "").strip().upper()

        if status == "ERROR":
            # Sentinel du client : lookup indisponible → statut INCONNU.
            # On ne marque ni PAID ni FAILED sur un lookup défaillant (principe,
            # idem carte v3 : un callback seul n'est pas une preuve de refus).
            logger.warning(
                "MaishaPay lookup indisponible ref=%s — statut inconnu, reste PENDING",
                transaction_reference,
            )
            return ProviderResult(status=PENDING, description="lookup_unavailable")

        # Doc §3 : lookup → transactionStatus « SUCCESS » quand la collecte a abouti.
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
