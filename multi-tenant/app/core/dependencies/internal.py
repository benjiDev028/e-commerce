import hmac

from fastapi import Header, HTTPException, status

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger("internal_auth")


def require_internal_key(
    x_internal_api_key: str = Header(default="", alias="X-Internal-Api-Key"),
) -> None:
    """Rejette tout appel service-to-service sans la clé partagée (fail-closed en prod)."""
    expected = settings.INTERNAL_API_KEY
    if not expected:
        if settings.ENVIRONMENT.lower() in ("production", "prod"):
            logger.error("SECURITY INTERNAL_API_KEY manquant en production — appel interne rejeté")
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Non autorisé")
        # Dev : clé non configurée → fail-open (tests locaux).
        return
    if not x_internal_api_key or not hmac.compare_digest(expected, x_internal_api_key):
        logger.warning("SECURITY internal_key_invalide")
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Non autorisé")
