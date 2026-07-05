import redis.asyncio as aioredis

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger("redis_client")

_redis: aioredis.Redis | None = None
_BLACKLIST_PREFIX = "jwt_blacklist:"


async def get_redis() -> aioredis.Redis | None:
    global _redis
    if _redis is None and settings.REDIS_URL:
        _redis = aioredis.from_url(settings.REDIS_URL, decode_responses=True)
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


async def is_token_blacklisted(jti: str) -> bool:
    """Vérifie si un JTI est dans la blacklist."""
    r = await get_redis()
    if not r:
        return False
    return bool(await r.exists(f"{_BLACKLIST_PREFIX}{jti}"))
