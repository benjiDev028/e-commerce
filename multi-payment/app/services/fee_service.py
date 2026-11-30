"""Grille des frais client (MaishaPay + Zariha) : taux en vigueur, historique,
changements programmés par l'admin. La formule est dans pricing.py."""
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from fastapi import HTTPException, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.logging import get_logger
from app.db.models.fee_schedule import FeeSchedule
from app.db.models.platform_settings import PlatformSettings, SETTINGS_ROW_ID
from app.services.pricing import (
    MAX_MAISHAPAY_PCT,
    MAX_ZARIHA_PCT,
    client_unit_price,
    order_breakdown,
)

logger = get_logger("fee_service")

# Un changement programmé « tout de suite » reste annulable quelques secondes :
# on tolère une date d'effet légèrement passée (horloge du navigateur).
_CLOCK_SKEW = timedelta(minutes=5)


class FeeScheduleRead(BaseModel):
    id: int | None = None
    maishapay_pct: Decimal
    zariha_pct: Decimal
    effective_from: datetime | None = None
    note: str | None = None
    created_by: str | None = None
    created_at: datetime | None = None


class FeesCurrentRead(BaseModel):
    """Taux en vigueur + prochain changement programmé (annonce aux clients)."""
    current: FeeScheduleRead
    upcoming: FeeScheduleRead | None = None


class FeeScheduleCreate(BaseModel):
    maishapay_pct: Decimal = Field(ge=0, lt=MAX_MAISHAPAY_PCT, decimal_places=2)
    zariha_pct: Decimal = Field(ge=0, le=MAX_ZARIHA_PCT, decimal_places=2)
    # Absent = immédiat.
    effective_from: datetime | None = None
    note: str | None = Field(default=None, max_length=255)

    @field_validator("effective_from")
    @classmethod
    def _aware(cls, value: datetime | None) -> datetime | None:
        if value is not None and value.tzinfo is None:
            raise ValueError("La date d'effet doit préciser le fuseau horaire.")
        return value


class FeePreviewRead(BaseModel):
    """Aperçu pour le formulaire produit du vendeur."""
    seller_price: Decimal
    client_price: Decimal
    service_fee: Decimal
    commission_pct: Decimal
    commission_amount: Decimal
    seller_receives: Decimal
    maishapay_pct: Decimal
    zariha_pct: Decimal


def _read(row: FeeSchedule) -> FeeScheduleRead:
    return FeeScheduleRead(
        id=row.id,
        maishapay_pct=Decimal(str(row.maishapay_pct)),
        zariha_pct=Decimal(str(row.zariha_pct)),
        effective_from=row.effective_from,
        note=row.note,
        created_by=row.created_by,
        created_at=row.created_at,
    )


def default_schedule() -> FeeScheduleRead:
    """Repli si la table est vide (ne devrait pas arriver : la migration crée une ligne)."""
    return FeeScheduleRead(
        maishapay_pct=Decimal(str(settings.CLIENT_FEE_DEFAULT_MAISHAPAY_PCT)),
        zariha_pct=Decimal(str(settings.CLIENT_FEE_DEFAULT_ZARIHA_PCT)),
    )


class FeeService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def current(self, at: datetime | None = None) -> FeeScheduleRead:
        at = at or datetime.now(timezone.utc)
        row = (await self.db.execute(
            select(FeeSchedule)
            .where(FeeSchedule.effective_from <= at)
            .order_by(FeeSchedule.effective_from.desc(), FeeSchedule.id.desc())
            .limit(1)
        )).scalar_one_or_none()
        return _read(row) if row else default_schedule()

    async def upcoming(self) -> FeeScheduleRead | None:
        row = (await self.db.execute(
            select(FeeSchedule)
            .where(FeeSchedule.effective_from > datetime.now(timezone.utc))
            .order_by(FeeSchedule.effective_from.asc(), FeeSchedule.id.asc())
            .limit(1)
        )).scalar_one_or_none()
        return _read(row) if row else None

    async def current_and_upcoming(self) -> FeesCurrentRead:
        return FeesCurrentRead(current=await self.current(), upcoming=await self.upcoming())

    async def history(self, limit: int = 100) -> list[FeeScheduleRead]:
        rows = (await self.db.execute(
            select(FeeSchedule)
            .order_by(FeeSchedule.effective_from.desc(), FeeSchedule.id.desc())
            .limit(limit)
        )).scalars().all()
        return [_read(r) for r in rows]

    async def schedule(self, data: FeeScheduleCreate, admin_user_id: str) -> FeeScheduleRead:
        now = datetime.now(timezone.utc)
        effective_from = data.effective_from or now
        if effective_from < now - _CLOCK_SKEW:
            # Jamais de changement rétroactif : les commandes passées gardent leurs taux.
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="La date d'effet ne peut pas être dans le passé.",
            )
        row = FeeSchedule(
            maishapay_pct=data.maishapay_pct,
            zariha_pct=data.zariha_pct,
            effective_from=max(effective_from, now),
            note=data.note,
            created_by=admin_user_id,
        )
        self.db.add(row)
        await self.db.commit()
        await self.db.refresh(row)
        logger.info(
            "frais client programmés par admin=%s maishapay=%s%% zariha=%s%% effet=%s",
            admin_user_id, row.maishapay_pct, row.zariha_pct, row.effective_from.isoformat(),
        )
        return _read(row)

    async def cancel(self, schedule_id: int, admin_user_id: str) -> None:
        row = await self.db.get(FeeSchedule, schedule_id)
        if row is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Changement introuvable")
        if row.effective_from <= datetime.now(timezone.utc):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Ce taux est déjà en vigueur : programmez un nouveau changement à la place.",
            )
        await self.db.delete(row)
        await self.db.commit()
        logger.info("changement de frais %s annulé par admin=%s", schedule_id, admin_user_id)

    async def preview(
        self, seller_price: Decimal, maishapay_pct: Decimal | None = None, zariha_pct: Decimal | None = None,
    ) -> FeePreviewRead:
        rates = await self.current()
        if maishapay_pct is not None or zariha_pct is not None:
            rates = FeeScheduleRead(
                maishapay_pct=rates.maishapay_pct if maishapay_pct is None else maishapay_pct,
                zariha_pct=rates.zariha_pct if zariha_pct is None else zariha_pct,
            )
        settings_row = await self.db.get(PlatformSettings, SETTINGS_ROW_ID)
        commission_pct = Decimal(str(
            settings_row.platform_commission_pct if settings_row else settings.PLATFORM_COMMISSION_PCT
        ))
        breakdown = order_breakdown([(seller_price, 1)], rates.maishapay_pct, rates.zariha_pct)
        commission = (breakdown.seller_subtotal * commission_pct / 100).quantize(Decimal("0.01"))
        return FeePreviewRead(
            seller_price=breakdown.seller_subtotal,
            client_price=client_unit_price(seller_price, rates.maishapay_pct, rates.zariha_pct),
            service_fee=breakdown.service_fee,
            commission_pct=commission_pct,
            commission_amount=commission,
            seller_receives=breakdown.seller_subtotal - commission,
            maishapay_pct=rates.maishapay_pct,
            zariha_pct=rates.zariha_pct,
        )
