from typing import Any
from uuid import UUID

from fastapi import HTTPException, Request, status

from app.core.logging import get_logger

logger = get_logger("auth_dependency")


def get_optional_current_user(request: Request) -> dict[str, Any] | None:
    user = getattr(request.state, "user", None)
    if not user:
        return None

    user_id_raw = user.get("user_id")
    try:
        user_id = UUID(user_id_raw)
    except (TypeError, ValueError):
        logger.warning(f"SECURITY invalid_user_id_format value={user_id_raw}")
        return None

    return {
        "user_id": user_id,
        "role": user.get("role"),
        "email": user.get("email"),
        "tenant_id": user.get("tenant_id"),
        # Token Bearer : permet de résoudre le tenant côté serveur (service tenant)
        # au lieu de faire confiance au header X-Tenant-Id du client.
        "token": request.state.token,
    }


def get_current_user(request: Request) -> dict[str, Any]:
    user = get_optional_current_user(request)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
        )
    return user


def get_order_create_actor(request: Request) -> dict[str, Any]:
    service = getattr(request.state, "service", None)
    if service:
        scopes = service.get("scopes") or []
        if "orders:create" not in scopes and "*" not in scopes:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Missing orders:create service scope",
            )
        return {
            "actor_type": "service",
            "service": service.get("service"),
            "scopes": scopes,
        }

    user = get_current_user(request)
    return {
        "actor_type": "user",
        **user,
    }


def get_order_rollback_actor(request: Request) -> dict[str, Any]:
    """Accept service tokens (rollback scope) OR authenticated users."""
    service = getattr(request.state, "service", None)
    if service:
        scopes = service.get("scopes") or []
        if "orders:rollback" not in scopes and "*" not in scopes:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Missing orders:rollback service scope",
            )
        return {
            "actor_type": "service",
            "service": service.get("service"),
            "scopes": scopes,
        }

    user = get_current_user(request)
    return {
        "actor_type": "user",
        **user,
    }
