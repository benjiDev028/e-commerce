"""Couche HTTP basse MaishaPay — partagée par les providers v2 (mobile money) et v3 (carte).

Historique : contenait l'intégration v1.0 (synchrone, MPESA uniquement) supprimée au
profit de v2 + v3. Ce module ne connaît que le transport (POST + Transaction Lookup).
"""

import asyncio
from typing import Any

import httpx

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger("maishapay_client")


class MaishaPayHTTPError(RuntimeError):
    """Erreur applicative MaishaPay (déclin, paramètres invalides, credentials…)."""


class MaishaPayClient:
    def __init__(self):
        self.public_key   = settings.MAISHAPAY_PUBLIC_KEY
        self.secret_key   = settings.MAISHAPAY_SECRET_KEY
        self.base_url     = settings.MAISHAPAY_BASE_URL
        self.gateway_mode = settings.MAISHAPAY_GATEWAY_MODE  # 0=sandbox, 1=prod

    def is_demo_mode(self) -> bool:
        """Sans clés réelles, on court-circuite : pas d'appel HTTP (évite des
        faux paiements en démo)."""
        return not self.public_key or "changeme" in self.public_key

    def _auth(self) -> dict:
        # MaishaPay attend gatewayMode en CHAÎNE ("0" sandbox, "1" prod) — la doc
        # Postman montre des chaînes, l'API est tolérante mais on s'aligne.
        return {
            "publicApiKey": self.public_key,
            "secretApiKey": self.secret_key,
            "gatewayMode":  str(int(self.gateway_mode)),
        }

    async def post(self, path: str, payload: dict) -> dict:
        """POST JSON vers un endpoint MaishaPay. Retry 1× sur erreur réseau seule.

        Découpe la réponse MaishaPay (``{status:200, data:{...}}``) et lève
        MaishaPayHTTPError sur échec applicatif.
        """
        if self.is_demo_mode():
            logger.info(
                "[DEMO] MaishaPay POST %s payload=%s", path, {k: "***" for k in payload},
            )
            return {"status": 200, "data": {
                "statusCode": 200,
                "statusDescription": "Accepted",
                "transactionId": f"DEMO-{str(payload.get('transactionReference', ''))[-8:].upper()}",
                "transactionStatus": "PENDING",
                "message": "Demo mode — aucun appel réel",
            }}

        body = {**payload, **self._auth()}
        last_exc = None
        for attempt in range(2):
            try:
                async with httpx.AsyncClient(timeout=60.0) as client:
                    resp = await client.post(f"{self.base_url}{path}", json=body)
                    data = resp.json()
                    self.raise_for_app_error(data)
                    return data
            except (httpx.ConnectError, httpx.ConnectTimeout) as exc:
                last_exc = exc
                if attempt == 0:
                    logger.warning("MaishaPay connexion échouée (retry) — %s", path)
                    await asyncio.sleep(2)
        raise MaishaPayHTTPError(f"MaishaPay inaccessible après retry — {path}") from last_exc

    @staticmethod
    def raise_for_app_error(data: dict) -> None:
        """Lève si MaishaPay a répondu par une erreur applicative (ex. callbackUrl
        invalide → ``{"status_code": 400, "title": "Validation error", "errors": …}``).

        Couvre les deux formes de corps de réponse :
        - ``{"status_code": 400, "title": …, "errors": {…}}``  (erreur plate)
        - ``{"status": 400, "data": {"status_code": 400, …}}`` (enveloppe)

        Sans ce garde-fou, un 400 de validation était avalé silencieusement par les
        collecteurs comme un PENDING sans provider_reference ni payment_page_url —
        le paiement restait PENDING à vie sans aucune trace exploitable.
        """
        code = data.get("status_code") or data.get("status")
        if isinstance(code, int) and code >= 400:
            title  = data.get("title") or data.get("message") or "MaishaPay error"
            errors = data.get("errors")
            detail = f"{title}: {errors}" if errors else title
            raise MaishaPayHTTPError(detail)

    async def lookup(self, transaction_reference: str) -> dict:
        """Transaction Lookup — vérifie le statut réel d'une transaction.

        Doc MaishaPay §3 : POST /transaction/rest/v2/check. On cherche par NOTRE
        référence (originatingTransactionId) via ``?useRef=1`` — le corps porte
        alors ``transactionId`` = notre référence. En cas d'échec (réseau/chemin),
        renvoie ``{"status": "ERROR"}`` : les appels a VALIDER cette valeur en FAILED
        — un lookup indisponible doit rester PENDING (fail-safe).
        """
        if self.is_demo_mode():
            logger.info("[DEMO] MaishaPay LOOKUP ref=%s", transaction_reference)
            return {"status": "APPROVED"}

        path = f"{settings.MAISHAPAY_LOOKUP_PATH}?useRef=1"
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(
                    f"{self.base_url}{path}",
                    json={
                        "transactionId": transaction_reference,
                        **self._auth(),
                    },
                )
                return resp.json()
        except (httpx.HTTPError, Exception) as exc:  # noqa: BLE001 — lookout défensif
            logger.warning(
                "MaishaPay lookup échoué ref=%s: %s", transaction_reference, exc,
            )
            return {"status": "ERROR", "message": str(exc)}

    # Utilitaires de lecture de la réponse standard MaishaPay (status/data).
    @staticmethod
    def unwrap(payload) -> dict:
        # Le lookup sur une référence inconnue peut renvoyer une liste (ex. [])
        # ou une structure non-dict — on ne doit jamais crasher sur un .get().
        if not isinstance(payload, dict):
            return {}
        data = payload.get("data")
        return data if isinstance(data, dict) else payload