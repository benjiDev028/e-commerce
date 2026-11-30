"""Jetons d'accès fermés avant leur expiration.

multi-user écrit dans Redis (app/core/redis_client.py) ; ce service lit :
- jwt_blacklist:<jti>     : jeton fermé par la déconnexion ;
- jwt_user_cutoff:<user>  : tout jeton émis avant cet instant (iat) est refusé
  (mot de passe changé, compte désactivé, rôle modifié, compte supprimé).
Redis non configuré ou en panne : le jeton est accepté (il expire de toute
façon au bout de 15 min).
"""
import redis.asyncio as aioredis

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger("token_revocation")

_redis: aioredis.Redis | None = None


def _client() -> aioredis.Redis | None:
    global _redis
    if _redis is None and settings.redis_url:
        _redis = aioredis.from_url(
            settings.redis_url, decode_responses=True,
            socket_timeout=1.0, socket_connect_timeout=1.0,
        )
    return _redis


async def is_revoked(payload: dict) -> bool:
    r = _client()
    if r is None:
        return False
    try:
        blacklisted, cutoff = await r.mget(
            f"jwt_blacklist:{payload.get('jti')}",
            f"jwt_user_cutoff:{payload.get('sub')}",
        )
    except Exception as exc:
        logger.warning(f"SECURITY revocation_check_unavailable error={exc}")
        return False
    if blacklisted:
        return True
    return bool(cutoff) and int(payload.get("iat") or 0) < int(cutoff)
