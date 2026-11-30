"""Worker des relances email (panier abandonné, alertes favoris).

Tourne dans chaque worker uvicorn ; un verrou Postgres (advisory lock) garantit
qu'une seule passe s'exécute à la fois sur toute la plateforme.
"""
import asyncio

from sqlalchemy import text

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger("engagement_worker")

_LOCK_KEY = 784_221_001  # identifiant arbitraire, propre à ce job
_task: asyncio.Task | None = None


async def run_engagement_once() -> dict | None:
    """Une passe, si le verrou est libre. None si une autre instance tourne déjà."""
    from app.db.database import async_session, engine
    from app.services.engagement_service import EngagementService

    async with engine.connect() as lock_conn:
        locked = (await lock_conn.execute(text("SELECT pg_try_advisory_lock(:k)"), {"k": _LOCK_KEY})).scalar()
        if not locked:
            return None
        try:
            async with async_session() as db:
                result = await EngagementService(db).run_once()
            if any(result.values()):
                logger.info(f"Relances envoyées : {result}")
            return result
        finally:
            await lock_conn.execute(text("SELECT pg_advisory_unlock(:k)"), {"k": _LOCK_KEY})


async def _loop() -> None:
    interval = max(1, settings.ENGAGEMENT_INTERVAL_MINUTES) * 60
    await asyncio.sleep(60)  # laisse démarrer les autres services
    while True:
        try:
            await run_engagement_once()
        except Exception as exc:
            logger.error(f"Passe relances échouée : {exc}")
        await asyncio.sleep(interval)


def start_engagement_worker() -> None:
    global _task
    if settings.ENGAGEMENT_JOBS_ENABLED and _task is None:
        _task = asyncio.create_task(_loop())


async def stop_engagement_worker() -> None:
    global _task
    if _task is not None:
        _task.cancel()
        try:
            await _task
        except asyncio.CancelledError:
            pass
        _task = None
