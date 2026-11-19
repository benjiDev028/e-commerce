"""Redis : révocation des jetons d'accès avant leur expiration.

Deux clés, lues par TOUS les services (copie de is_revoked dans
app/core/token_revocation.py de chacun) :
- jwt_blacklist:<jti>     : ce jeton précis est fermé (déconnexion) ;
- jwt_user_cutoff:<user>  : tout jeton de ce compte émis avant cet instant
  (claim iat, en secondes) est refusé — mot de passe changé, compte désactivé,
  rôle modifié, compte supprimé.
Chaque clé vit autant qu'un jeton d'accès : au-delà, l'expiration suffit.
"""
import time

import redis.asyncio as aioredis

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger("redis_client")

_redis: aioredis.Redis | None = None
_BLACKLIST_PREFIX = "jwt_blacklist:"
_CUTOFF_PREFIX = "jwt_user_cutoff:"


async def get_redis() -> aioredis.Redis | None:
    global _redis
    if _redis is None and settings.REDIS_URL:
        _redis = aioredis.from_url(
            settings.REDIS_URL, decode_responses=True,
            socket_timeout=1.0, socket_connect_timeout=1.0,
        )
    return _redis


async def close_redis() -> None:
    global _redis
    if _redis:
        await _redis.aclose()
        _redis = None


async def blacklist_token(jti: str, ttl_seconds: int) -> None:
    """Ajoute un JTI dans la blacklist Redis avec TTL."""
    r = await get_redis()
    if r:
        await r.setex(f"{_BLACKLIST_PREFIX}{jti}", ttl_seconds, "1")
        logger.info(f"AUDIT token_blacklisted jti={jti} ttl={ttl_seconds}s")
    else:
        logger.warning("SECURITY blacklist_unavailable redis_not_configured")


async def revoke_user_access_tokens(user_id) -> None:
    """Refuse partout les jetons d'accès déjà émis pour ce compte.

    Un jeton émis dans la même seconde reste accepté (iat est à la seconde) :
    c'est ce qui laisse passer le nouveau jeton remis juste après."""
    r = await get_redis()
    if not r:
        logger.warning(f"SECURITY user_cutoff_unavailable redis_not_configured user_id={user_id}")
        return
    try:
        await r.setex(f"{_CUTOFF_PREFIX}{user_id}", settings.ACCESS_TOKEN_TTL, str(int(time.time())))
        logger.info(f"AUDIT user_access_tokens_revoked user_id={user_id}")
    except Exception as exc:
        logger.error(f"SECURITY user_cutoff_failed user_id={user_id} error={exc}")


async def is_payload_revoked(payload: dict) -> bool:
    """Vrai si le jeton a été fermé. Redis absent ou en panne : accepté
    (le jeton expire de toute façon au bout d'ACCESS_TOKEN_TTL)."""
    r = await get_redis()
    if not r:
        return False
    try:
        blacklisted, cutoff = await r.mget(
            f"{_BLACKLIST_PREFIX}{payload.get('jti')}",
            f"{_CUTOFF_PREFIX}{payload.get('sub')}",
        )
    except Exception as exc:
        logger.warning(f"SECURITY revocation_check_unavailable error={exc}")
        return False
    if blacklisted:
        return True
    return bool(cutoff) and int(payload.get("iat") or 0) < int(cutoff)

