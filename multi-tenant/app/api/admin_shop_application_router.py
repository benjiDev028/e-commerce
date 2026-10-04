from fastapi import APIRouter, Depends, Query
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Literal, Optional

from app.db.database import get_db
from app.db.schemas.shop_application import (
    ShopApplicationListResponse,
    ShopApplicationRead,
    ShopApplicationReview,
    ShopApplicationStats,
)
from app.services.admin_service import AdminService
from app.core.dependencies.auth import require_roles
from app.enums.user_role import UserRole
from app.enums.application_status import ApplicationStatus

router = APIRouter(prefix="/admin/shop-applications", tags=["admin-shop-applications"])


@router.get("", response_model=ShopApplicationListResponse)
async def list_applications(
    status: Optional[ApplicationStatus] = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.admin)),
):
    service = AdminService(db)
    return await service.list_shop_applications(status, page, limit)


@router.get("/stats", response_model=ShopApplicationStats)
async def get_stats(
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.admin)),
):
    service = AdminService(db)
    return await service.get_shop_application_stats()


@router.get("/{app_id}", response_model=ShopApplicationRead)
async def get_application(
    app_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.admin)),
):
    service = AdminService(db)
    return await service.get_shop_application_by_id(app_id)


@router.get("/{app_id}/documents/{side}", response_class=FileResponse)
async def get_identity_document(
    app_id: int,
    side: Literal["front", "back"],
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.admin)),
):
    service = AdminService(db)
    path, media_type = await service.get_identity_document(app_id, side, current_user)
    return FileResponse(
        path,
        media_type=media_type,
        headers={
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
            "Content-Disposition": f'inline; filename="piece-{app_id}-{side}{path.suffix}"',
        },
    )


@router.patch("/{app_id}/review", response_model=ShopApplicationRead)
async def review_application(
    app_id: int,
    review_data: ShopApplicationReview,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.admin)),
):
    service = AdminService(db)
    return await service.review_shop_application(app_id, review_data, current_user)
