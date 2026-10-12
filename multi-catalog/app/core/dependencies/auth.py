from fastapi import Depends, HTTPException, status, Request
from uuid import UUID
from typing import Dict, Any

from app.core.logging import get_logger

logger = get_logger("auth_dependency")


def get_bearer_token(request: Request) -> str:
    """Extrait le token JWT brut depuis le header Authorization.
    Utilisé pour les appels inter-services (ex: forwarding vers tenant-service).
    """
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Connectez-vous pour continuer.",
        )
    return auth_header.removeprefix("Bearer ").strip()


def get_current_user(request: Request) -> Dict[str, Any]:
    user = getattr(request.state, "user", None)

    if not user:
        logger.warning("SECURITY unauthorized_access no_user_context")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Connectez-vous pour continuer."
        )

    user_id_raw = user.get("user_id")

    if not user_id_raw:
        logger.error("SECURITY missing_user_id_in_context")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Votre session n'est plus valide. Reconnectez-vous."
        )

    try:
        user_id = UUID(user_id_raw)
    except Exception:
        logger.error(f"SECURITY invalid_user_id_format value={user_id_raw}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Votre session n'est plus valide. Reconnectez-vous."
        )

    return {
        "user_id": user_id,
        "role": user.get("role"),
        "email": user.get("email"),
        "token": getattr(request.state, "token", None),
    }


def require_roles(*allowed_roles):
    def checker(user: Dict[str, Any] = Depends(get_current_user)):
        if user["role"] not in allowed_roles:
            logger.warning(
                f"SECURITY access_denied user_id={user['user_id']} role={user['role']}"
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Vous n'avez pas l'autorisation d'effectuer cette action."
            )
        return user

    return checker
