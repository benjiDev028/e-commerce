import hashlib
import hmac
from decimal import Decimal

import httpx

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger("flutterwave_client")

# Mapping ID opérateur interne → code réseau Flutterwave
OPERATOR_NETWORK_MAP = {
    "mpesa":  "M-PESA",
    "airtel": "AIRTEL",
    "orange": "ORANGE",
    "mtn":    "MTN",
    "wave":   "WAVE",
    "moov":   "MOOV",
}


class FlutterwaveClient:
    def __init__(self):
        self.secret_key = settings.FLUTTERWAVE_SECRET_KEY
        self.base_url = settings.FLUTTERWAVE_BASE_URL
        self.webhook_secret = settings.FLUTTERWAVE_WEBHOOK_SECRET

    def is_demo_mode(self) -> bool:
        return not self.secret_key or "changeme" in self.secret_key

    def verify_webhook_signature(self, raw_body: bytes, signature: str) -> bool:
        if not self.webhook_secret or self.webhook_secret == "change_me":
            return True  # Dev : accepte tout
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
        operator: str,
        order_id: str,
        email: str = "customer@multishop.com",
    ) -> dict:
        if self.is_demo_mode():
            logger.info(f"[DEMO] Mobile Money order_id={order_id} operator={operator} phone={phone}")
            return {
                "status": "PENDING",
                "provider_reference": f"DEMO-{order_id[:8].upper()}",
            }

        network = OPERATOR_NETWORK_MAP.get(operator, operator.upper())
        payload = {
            "amount": float(amount),
            "currency": currency,
            "email": email,
            "phone_number": phone,
            "network": network,
            "tx_ref": f"order-{order_id}",
        }

        async with httpx.AsyncClient(timeout=30) as client:
            resp = await client.post(
                f"{self.base_url}/charges?type=mobile_money_africa",
                json=payload,
                headers={"Authorization": f"Bearer {self.secret_key}"},
            )
            data = resp.json()

        if data.get("status") == "success":
            return {
                "status": "PENDING",
                "provider_reference": data["data"].get("flw_ref"),
            }

        raise RuntimeError(data.get("message", "Flutterwave mobile money error"))

    async def verify_transaction(self, tx_ref: str) -> dict:
        if self.is_demo_mode():
            return {}

        async with httpx.AsyncClient(timeout=30) as client:
            resp = await client.get(
                f"{self.base_url}/transactions",
                params={"tx_ref": tx_ref},
                headers={"Authorization": f"Bearer {self.secret_key}"},
            )
            data = resp.json()

        if data.get("status") == "success" and data.get("data"):
            return data["data"][0]
        return {}
