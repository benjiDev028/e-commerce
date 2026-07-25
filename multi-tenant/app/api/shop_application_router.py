from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from app.core.dependencies.auth import require_roles
from app.db.schemas.shop_application import ShopApplicationCreate, ShopApplicationRead
from app.services.shop_application_service import ShopApplicationService

router = APIRouter(prefix="/tenants", tags=["shop-applications"])


@router.post("/apply", response_model=ShopApplicationRead, status_code=201)
async def submit_application(
    data: ShopApplicationCreate,
    current_user: dict = Depends(require_roles("owner", "admin")),
    db: AsyncSession = Depends(get_db),
):
    service = ShopApplicationService(db)
    return await service.submit_application(data, current_user)


@router.get("/my-applications", response_model=list[ShopApplicationRead])
async def get_my_applications(
    current_user: dict = Depends(require_roles("owner", "admin")),
    db: AsyncSession = Depends(get_db),
):
    service = ShopApplicationService(db)
    return await service.get_my_applications(current_user["user_id"])
