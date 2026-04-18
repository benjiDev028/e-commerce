from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import UUID
from typing import List, Optional, Literal, Dict

from app.db.database import get_db
from app.db.schemas.user import UserRead, AdminUserUpdate, AdminCreate
from app.services.user_service import UserService
from app.core.dependencies.auth import admin_only
from app.core.logging import get_logger

logger = get_logger("admin_user_router")

router = APIRouter(prefix="/admin/users", tags=["admin-users"])


def get_user_service(db: AsyncSession = Depends(get_db)) -> UserService:
    return UserService(db)


# =========================
# 👑 LIST USERS
# =========================
@router.get("/", response_model=List[UserRead])
async def list_users(
    role: Optional[Literal["admin", "user"]] = None,
    user: Dict = Depends(admin_only),
    service: UserService = Depends(get_user_service)
):
    return await service.list_users(role)



# =========================
# 👑 UPDATE USER 
# =========================
@router.patch("/{user_id}", response_model=UserRead)
async def update_user(
    user_id: UUID,
    data: AdminUserUpdate,
    user: Dict = Depends(admin_only),
    service: UserService = Depends(get_user_service)
):
    result = await service.admin_update(user_id, data)

    if not result:
        raise HTTPException(404, "User not found")

    return result


# =========================
# 👑 DELETE USER
# =========================
@router.delete("/{user_id}")
async def delete_user(
    user_id: UUID,
    user: Dict = Depends(admin_only),
    service: UserService = Depends(get_user_service)
):
    result = await service.admin_delete(user_id)

    if not result:
        raise HTTPException(404, "User not found")

    return {"detail": "User deleted"}