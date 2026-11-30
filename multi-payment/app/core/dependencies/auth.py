import httpx
from fastapi import Depends, HTTPException, status, Request
from typing import Dict, Any
from uuid import UUID

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger("auth_dependency")


def get_current_user(request: Request) -> Dict[str, Any]:
    """Récupère l'utilisateur depuis request.state (posé par le middleware)."""
    user = getattr(request.state, "user", None)

    if not user:
        logger.warning("SECURITY unauthorized_access no_user_context")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Connectez-vous pour continuer.",
        )

    user_id_raw = user.get("user_id")
    if not user_id_raw:
        logger.error("SECURITY missing_user_id_in_context")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Votre session n'est plus valide. Reconnectez-vous.",
        )

    try:
        user_id = UUID(user_id_raw)
    except Exception:
        logger.error(f"SECURITY invalid_user_id_format value={user_id_raw}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Votre session n'est plus valide. Reconnectez-vous.",
        )

    return {
        "user_id": user_id,
        "role": user.get("role"),
        "email": user.get("email"),
        # Token Bearer : permet de résoudre le tenant du owner côté serveur
        # (service tenant) au lieu de faire confiance au query/header tenant_id (IDOR C1).
        "token": request.state.token,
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
                detail="Vous n'avez pas l'autorisation d'effectuer cette action.",
            )
        return user

    return checker


def admin_only(user: Dict[str, Any] = Depends(require_roles("admin"))):
    return user


async def resolve_owner_tenant_id(user: Dict[str, Any]) -> int:
    """
    Résout le tenant du owner à partir du SERVEUR (service tenant, Bearer forwardé).
    Source de vérité pour la séparation cross-tenant : on ne fait plus confiance
    au tenant_id fourni par le client (IDOR C1). Levée en 403 si l'owner n'a pas
    de boutique ou si le service tenant est injoignable (fail-closed).
    """
    token = user.get("token")
    if not token:
        logger.warning("SECURITY owner_tenant_resolve_no_token user_id=%s", user.get("user_id"))
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Résolution de boutique impossible",
        )

    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            response = await client.get(
                f"{settings.TENANT_URL}/tenants/me",
                headers={"Authorization": f"Bearer {token}"},
            )
    except httpx.HTTPError as exc:
        logger.error("SECURITY tenant_service_unreachable error=%s", exc)
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Service boutique indisponible — réessayez",
        )

    if response.status_code == 404:
        # Owner authentifié mais sans boutique → accès finance impossible
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Aucune boutique associée à cet owner",
        )
    if response.status_code == 401 or response.status_code == 403:
        logger.warning("SECURITY tenant_service_rejected_token status=%s", response.status_code)
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Session invalide",
        )

    try:
        response.raise_for_status()
        return int(response.json()["id"])
    except Exception as exc:
        logger.error("SECURITY tenant_service_bad_payload error=%s", exc)
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Résolution de boutique impossible",
        )


def require_owner_tenant():
    """
    Vérifie que le owner authentifié possède bien le tenant demandé (depuis query param).
    Admin : bypass (accès global, mais tenant_id requis). Owner : résolution serveur + comparaison.
    """
    async def checker(
        request: Request,
        user: Dict[str, Any] = Depends(get_current_user),
    ) -> int:
        # Extraire tenant_id des query params au runtime
        tenant_id_str = request.query_params.get("tenant_id")
        if not tenant_id_str:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Boutique non précisée.")
        try:
            tenant_id = int(tenant_id_str)
        except ValueError:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Boutique invalide.")

        if user["role"] == "admin":
            return tenant_id

        if user["role"] != "owner":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Vous n'avez pas l'autorisation d'effectuer cette action.",
            )

        owned_tenant_id = await resolve_owner_tenant_id(user)
        if owned_tenant_id != tenant_id:
            logger.warning(
                "SECURITY idor_tenant_mismatch user_id=%s requested_tenant=%s owned_tenant=%s",
                user.get("user_id"), tenant_id, owned_tenant_id,
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Vous n'avez pas accès à cette boutique",
            )
        return tenant_id

    return checker
