"""Frais payés par le client : taux publics (affichage, autres services) et
gestion admin de la grille (historique, changements programmés)."""
from decimal import Decimal

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies.auth import require_roles
from app.db.database import get_db
from app.services.fee_service import (
    FeePreviewRead,
    FeeScheduleCreate,
    FeeScheduleRead,
    FeesCurrentRead,
    FeeService,
)

router = APIRouter(tags=["fees"])


# ─── Public (pas de secret : ce sont les taux affichés aux clients) ──────────
# Lu aussi par catalog, cart et order (cache court) pour calculer les prix client.

@router.get("/v1/fees/current", response_model=FeesCurrentRead)
async def fees_current(response: Response, db: AsyncSession = Depends(get_db)):
    response.headers["Cache-Control"] = "public, max-age=30"
    return await FeeService(db).current_and_upcoming()


@router.get("/v1/fees/preview", response_model=FeePreviewRead)
async def fees_preview(
    price: Decimal = Query(gt=0, le=Decimal("1000000"), decimal_places=2),
    # Taux à simuler (admin, avant de programmer un changement) ; absents = taux en vigueur.
    maishapay_pct: Decimal | None = Query(None, ge=0, lt=20, decimal_places=2),
    zariha_pct: Decimal | None = Query(None, ge=0, le=50, decimal_places=2),
    db: AsyncSession = Depends(get_db),
):
    """Formulaire produit : « votre prix → prix client → vous recevez »."""
    return await FeeService(db).preview(price, maishapay_pct, zariha_pct)


# ─── Admin ────────────────────────────────────────────────────────────────────

@router.get("/v1/admin/fees", response_model=list[FeeScheduleRead])
async def admin_fee_history(
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_roles("admin")),
):
    return await FeeService(db).history()


@router.post("/v1/admin/fees", response_model=FeeScheduleRead, status_code=status.HTTP_201_CREATED)
async def admin_schedule_fees(
    data: FeeScheduleCreate,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(require_roles("admin")),
):
    return await FeeService(db).schedule(data, admin_user_id=str(current_user["user_id"]))


@router.delete("/v1/admin/fees/{schedule_id}", status_code=status.HTTP_204_NO_CONTENT)
async def admin_cancel_fees(
    schedule_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(require_roles("admin")),
):
    await FeeService(db).cancel(schedule_id, admin_user_id=str(current_user["user_id"]))
    return Response(status_code=status.HTTP_204_NO_CONTENT)
