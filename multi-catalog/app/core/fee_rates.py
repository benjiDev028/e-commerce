"""Taux des frais client (MaishaPay + Zariha), lus chez payment et gardés en mémoire.

⚠️ Fichier copié à l'identique dans catalog, cart et order (app/core/fee_rates.py).

- refresh_loop() tourne en tâche de fond (lifespan) et relit les taux toutes les 30 s ;
- current() est synchrone : utilisable dans les schémas Pydantic (computed_field) ;
- fresh() force une relecture si les taux ont plus de max_age secondes (checkout).
Si payment ne répond pas, on garde les derniers taux connus (au démarrage : la
grille initiale 3,5 % / 0 %). Le checkout recalcule et refuse un total différent
de celui affiché : un écart de taux ne peut donc jamais faire payer autre chose
que ce que le client a vu.
"""
import asyncio
import os
import time
from decimal import Decimal
from typing import NamedTuple

import httpx

from app.core.logging import get_logger

logger = get_logger("fee_rates")

PAYMENT_SERVICE_URL = os.getenv("PAYMENT_SERVICE_URL", "http://payment_api:9006").rstrip("/")
REFRESH_SECONDS = 30


class FeeRates(NamedTuple):
    maishapay_pct: Decimal
    zariha_pct: Decimal
    schedule_id: int | None
    fetched_at: float  # time.monotonic() ; 0 = jamais lu chez payment


_DEFAULT = FeeRates(Decimal("3.50"), Decimal("0.00"), None, 0.0)
_current: FeeRates = _DEFAULT


def current() -> FeeRates:
    return _current


def set_rates(maishapay_pct, zariha_pct, schedule_id=None) -> None:
    """Pour les tests (et le repli manuel)."""
    global _current
    _current = FeeRates(Decimal(str(maishapay_pct)), Decimal(str(zariha_pct)), schedule_id, time.monotonic())


async def refresh() -> FeeRates:
    global _current
    try:
        async with httpx.AsyncClient(timeout=3.0) as client:
            resp = await client.get(f"{PAYMENT_SERVICE_URL}/v1/fees/current")
        resp.raise_for_status()
        data = resp.json()["current"]
        new = FeeRates(
            Decimal(str(data["maishapay_pct"])),
            Decimal(str(data["zariha_pct"])),
            data.get("id"),
            time.monotonic(),
        )
        if (new.maishapay_pct, new.zariha_pct) != (_current.maishapay_pct, _current.zariha_pct):
            logger.info("frais client : MaishaPay %s %% / Zariha %s %% (grille %s)",
                        new.maishapay_pct, new.zariha_pct, new.schedule_id)
        _current = new
    except Exception as exc:  # noqa: BLE001 — garder les derniers taux connus
        logger.warning("frais client : lecture chez payment impossible (%s) — derniers taux gardés", exc)
    return _current


async def fresh(max_age: float = 10.0) -> FeeRates:
    if time.monotonic() - _current.fetched_at > max_age:
        return await refresh()
    return _current


async def refresh_loop() -> None:
    while True:
        await refresh()
        await asyncio.sleep(REFRESH_SECONDS)
