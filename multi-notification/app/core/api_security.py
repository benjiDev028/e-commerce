import secrets

from fastapi import Header, HTTPException, status

from app.core.config import settings
from app.core.logging import logger


async def require_api_key(x_api_key: str | None = Header(default=None, alias="X-API-Key")) -> None:
    """Authentification des appels internes au service de notification.

    En production, la cle NOTIFICATION_API_KEY est obligatoire : sans cle configuree,
    le service refuse toute requete (fail-closed) pour eviter une ouverture par defaut.
    En developpement, une cle absente laisse passer (l'API n'est pas exposee a l'exterieur).
    Si une cle est configuree, elle est toujours exigee (quel que soit l'environnement).
    """
    key_configured = bool(settings.notification_api_key)
    if key_configured:
        if not x_api_key or not secrets.compare_digest(x_api_key, settings.notification_api_key or ""):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Missing or invalid X-API-Key",
            )
        return

    if settings.environment == "production":
        logger.error("NOTIFICATION_API_KEY is not set in production — refusing requests (fail-closed)")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Notification service not configured (missing API key)",
        )
    # Developpement sans cle : fail-open.
    return