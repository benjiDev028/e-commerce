from fastapi import Depends, HTTPException, status, Request
from typing import Dict, Any
from uuid import UUID

from app.core.logging import get_logger

logger = get_logger("auth_dependency")


def get_current_user(request: Request) -> Dict[str, Any]:
    """Récupère l'utilisateur depuis request.state (posé par le middleware)."""
    user = getattr(request.state, "user", None)

    if not user:
        logger.warning("SECURITY unauthorized_access no_user_context")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
        )

    user_id_raw = user.get("user_id")
    if not user_id_raw:
        logger.error("SECURITY missing_user_id_in_context")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication context",
        )

    try:
        user_id = UUID(user_id_raw)
    except Exception:
        logger.error(f"SECURITY invalid_user_id_format value={user_id_raw}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token",
        )

    return {
        "user_id": user_id,
        "role": user.get("role"),
        "email": user.get("email"),
    }


def get_optional_user(request: Request) -> Dict[str, Any] | None:
    """Retourne l'utilisateur depuis request.state, ou None si non authentifié."""
    user = getattr(request.state, "user", None)
    if not user or not user.get("user_id"):
        return None
    try:
        return {
            "user_id": UUID(user["user_id"]),
            "role": user.get("role"),
            "email": user.get("email"),
        }
    except Exception:
        return None


def require_roles(*allowed_roles):
    def checker(user: Dict[str, Any] = Depends(get_current_user)):
        if user["role"] not in allowed_roles:
            logger.warning(
                f"SECURITY access_denied user_id={user['user_id']} role={user['role']}"
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions",
            )
        return user

    return checker


def admin_only(user: Dict[str, Any] = Depends(require_roles("admin"))):
    return user
