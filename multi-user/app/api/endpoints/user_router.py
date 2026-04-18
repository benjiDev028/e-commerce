from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Dict

from app.db.database import get_db
from app.db.schemas.user import UserRead, UserUpdate, UserCreate
from app.services.user_service import UserService
from app.core.dependencies.auth import get_current_user
from app.core.logging import get_logger

logger = get_logger("user_router")

router = APIRouter(prefix="/users", tags=["users"])


def get_user_service(db: AsyncSession = Depends(get_db)) -> UserService:
    return UserService(db)


@router.post("/signup", response_model=UserRead, status_code=201)
async def signup(
    user_data: UserCreate,
    service: UserService = Depends(get_user_service)
):
    user = await service.create_user(user_data)
    return user


@router.get("/me", response_model=UserRead)
async def me(
    user: Dict = Depends(get_current_user),
    service: UserService = Depends(get_user_service)
):
    result = await service.get_by_id(user["user_id"])

    if not result:
        raise HTTPException(404, "User not found")

    return result


@router.patch("/me", response_model=UserRead)
async def update_me(
    data: UserUpdate,
    user: Dict = Depends(get_current_user),
    service: UserService = Depends(get_user_service)
):
    result = await service.update_me(user["user_id"], data)

    if not result:
        raise HTTPException(404, "User not found")

    return result


@router.delete("/me")
async def delete_me(
    user: Dict = Depends(get_current_user),
    service: UserService = Depends(get_user_service)
):
    result = await service.delete_me(user["user_id"])

    if not result:
        raise HTTPException(404, "User not found")

    return {"detail": "User deleted"}