from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.encoders import jsonable_encoder
from app.core.rate_limit import RateLimit
from pydantic import ValidationError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from app.core.dependencies.auth import require_roles
from app.db.schemas.shop_application import ShopApplicationCreate, ShopApplicationRead
from app.services.shop_application_service import ShopApplicationService

router = APIRouter(prefix="/tenants", tags=["shop-applications"])

# Un client candidate ; "owner" reste accepté pour les comptes promus par
# l'ancien parcours (owner sans boutique). Le rôle owner n'est plus donné
# qu'à l'approbation.
APPLICANT_ROLES = ("customer", "owner")


# Candidatures (avec pièce d'identité) : 5 par heure et par IP
@router.post("/apply", response_model=ShopApplicationRead, status_code=201, dependencies=[Depends(RateLimit(5, 3600))])
async def submit_application(
    data: str = Form(..., description="ShopApplicationCreate en JSON"),
    id_front: UploadFile = File(..., description="Pièce d'identité (recto) — jpg, png, webp ou pdf"),
    id_back: Optional[UploadFile] = File(None, description="Verso, obligatoire pour une carte"),
    current_user: dict = Depends(require_roles(*APPLICANT_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    try:
        payload = ShopApplicationCreate.model_validate_json(data)
    except ValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=jsonable_encoder(exc.errors(include_url=False, include_context=False)),
        )
    service = ShopApplicationService(db)
    return await service.submit_application(payload, id_front, id_back, current_user)


@router.get("/my-applications", response_model=list[ShopApplicationRead])
async def get_my_applications(
    current_user: dict = Depends(require_roles(*APPLICANT_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    service = ShopApplicationService(db)
    return await service.get_my_applications(current_user["user_id"])
