import asyncio
import hashlib
import hmac
from decimal import Decimal

import httpx

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger("maishapay_client")

# La connexion reste ouverte jusqu'à la réponse finale (client saisit son PIN)

_STATUS_MAP = {
    "APPROVED": "PAID",
    "DECLINED": "FAILED",
    "PENDING":  "PENDING",
}

# Mapping opérateur interne → provider MaishaPay
_OPERATOR_MAP = {
    "mpesa":  "MPESA",
    "airtel": "AIRTEL",
    "orange": "ORANGE",
}


class MaishaPayClient:
    def __init__(self):
        self.public_key   = settings.MAISHAPAY_PUBLIC_KEY
        self.secret_key   = settings.MAISHAPAY_SECRET_KEY
        self.webhook_secret = settings.MAISHAPAY_WEBHOOK_SECRET
        self.base_url     = settings.MAISHAPAY_BASE_URL
        self.gateway_mode = settings.MAISHAPAY_GATEWAY_MODE  # 0=sandbox, 1=prod

    def is_demo_mode(self) -> bool:
        return not self.public_key or "changeme" in self.public_key

    def verify_webhook_signature(self, raw_body: bytes, signature: str) -> bool:
        """
        Vérifie la signature HMAC-SHA256 du webhook avec le secret MaishaPay.
        En dev (secret non configuré ou 'change_me'), accepte tout pour ne pas
        bloquer les tests locaux — la vérification est stricte en production.
        """
        if not self.webhook_secret or self.webhook_secret in ("change_me", "<remplacer-par-la-vraie-cle-secrete>"):
            logger.warning("MAISHAPAY_WEBHOOK_SECRET non configuré — signature webhook non vérifiée")
            return True
        expected = hmac.new(
            self.webhook_secret.encode(),
            raw_body,
            hashlib.sha256,
        ).hexdigest()
        return hmac.compare_digest(expected, signature)

    async def initiate_mobile_money(
        self,
        *,
        amount: Decimal,
        currency: str,
        phone: str,
        operator: str = "mpesa",
        transaction_reference: str,
    ) -> dict:
        """
        Initie un paiement Mobile Money via MaishaPay v1.0.

        Retourne un dict avec :
          - status          : "PAID" | "FAILED" | "PENDING"
          - provider_reference : transactionId MaishaPay (ou None)
          - description     : message de l'opérateur
        """
        provider = _OPERATOR_MAP.get(operator.lower(), "MPESA")

        if self.is_demo_mode():
            logger.info(
                "[DEMO] MaishaPay ref=%s operator=%s phone=%s",
                transaction_reference, provider, phone,
            )
            return {
                "status": "PAID",
                "provider_reference": f"DEMO-{transaction_reference[:8].upper()}",
                "description": "Demo mode — aucun appel réel",
            }

        payload = {
            "transactionReference": transaction_reference,
            "gatewayMode":          self.gateway_mode,
            "publicApiKey":         self.public_key,
            "secretApiKey":         self.secret_key,
            "amount":               float(amount),
            "currency":             currency.upper(),
            "chanel":               "MOBILEMONEY",
            "provider":             provider,
            "walletID":             phone,
        }

        # Connexion maintenue ouverte jusqu'à réponse finale (PIN saisi ou timeout)
        # Retry 1 fois sur erreur réseau uniquement (pas sur réponse applicative)
        last_exc = None
        for attempt in range(2):
            try:
                async with httpx.AsyncClient(timeout=120.0) as client:
                    resp = await client.post(
                        f"{self.base_url}/payment/rest/vers1.0/merchant",
                        json=payload,
                    )
                    resp_json = resp.json()
                break
            except (httpx.ConnectError, httpx.ConnectTimeout) as exc:
                last_exc = exc
                if attempt == 0:
                    logger.warning("MaishaPay connexion échouée, retry — ref=%s", transaction_reference)
                    await asyncio.sleep(2)
        else:
            raise RuntimeError(f"MaishaPay inaccessible après retry — ref={transaction_reference}") from last_exc

        # Réponse réelle MaishaPay v1.0 :
        # { "status": 200, "data": { "statusCode": 200, "statusDescription": "Accepted",
        #                            "transactionId": 12345, "transactionDescription": "..." } }
        # HTTP 200 + statusCode 200 + "Accepted" → PAID
        # HTTP 400 / autre  → FAILED  (paramètres invalides, credentials erronés…)
        maisha_code  = resp_json.get("status")        # code HTTP dans le body JSON
        mp_data      = resp_json.get("data", {})
        status_code  = mp_data.get("statusCode")
        status_desc  = (mp_data.get("statusDescription") or "").upper()
        tx_id        = mp_data.get("transactionId")
        description  = mp_data.get("transactionDescription", "")

        if maisha_code == 200 and status_code == 200 and "ACCEPT" in status_desc:
            status = "PAID"
        elif maisha_code == 201 or "PENDING" in status_desc:
            status = "PENDING"
        else:
            status = "FAILED"

        logger.info(
            "MaishaPay ref=%s http=%s statusCode=%s statusDesc=%s internal=%s tx_id=%s",
            transaction_reference, maisha_code, status_code, status_desc, status, tx_id,
        )

        if status == "FAILED":
            raise RuntimeError(description or f"MaishaPay DECLINED — ref={transaction_reference}")

        return {
            "status":             status,
            "provider_reference": str(tx_id) if tx_id else None,
            "description":        description,
        }
