# app/core/dependencies/auth.py

from fastapi import Depends, HTTPException, status, Request
from uuid import UUID
from typing import Dict, Any

from app.core.logging import get_logger

logger = get_logger("auth_dependency")


# =========================================================
# 👤 CURRENT USER
# =========================================================

def get_current_user(request: Request) -> Dict[str, Any]:
    """
    Récupère l'utilisateur depuis le middleware (request.state.user)
    """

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

    logger.debug(f"Authenticated user_id={user_id}")

    return {
        "user_id": user_id,
        "role": user.get("role"),
        "email": user.get("email"),
    }


# =========================================================
# 🔐 RBAC
# =========================================================

def require_roles(*allowed_roles):
    """
    Vérifie que l'utilisateur a un rôle autorisé
    """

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


# =========================================================
# 🔥 CLEAN HELPERS
# =========================================================

def admin_only(user: Dict[str, Any] = Depends(require_roles("admin"))):
    return user


def customer_or_admin(user: Dict[str, Any] = Depends(require_roles("customer", "admin"))):
    return user

def owner_only(user: Dict[str, Any] = Depends(require_roles("owner"))):
    return user