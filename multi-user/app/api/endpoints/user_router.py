from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import UUID
from typing import Dict, Any

from app.core.rate_limit import limiter

from app.db.database import get_db
from app.db.schemas.user import MeRead, UserCreate, UserListResponse, UserRead, UserSelfUpdate, UserChangePassword
from app.services.user_service import UserService

from app.core.dependencies.auth import get_current_user, admin_only
from app.core.logging import get_logger

logger = get_logger("user_router")

router = APIRouter(prefix="/users", tags=["users"])


# =========================
# 🆕 SIGNUP
# =========================
@router.post("/signup", response_model=UserRead)
@limiter.limit("10/minute")
async def signup(
    request: Request,
    user_data: UserCreate,
    db: AsyncSession = Depends(get_db)
):
    """
    Création d'un compte utilisateur.
    """
    logger.info("Signup attempt")

    service = UserService(db)
    user = await service.create_user(user_data)

    logger.info(f"User created user_id={user.id}")

    return user


# =========================
# 👤 ME
# =========================
@router.get("/me", response_model=MeRead)
async def me(
    user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    user_id: UUID = user["user_id"]

    logger.debug(f"Fetching current user user_id={user_id}")

    service = UserService(db)
    result = await service.get_me(user_id)

    if not result:
        logger.warning(f"User not found user_id={user_id}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )

    return result


# =========================
# ✏️ UPDATE PROFILE (self)
# =========================
@router.put("/me", response_model=UserRead)
async def update_me(
    data: UserSelfUpdate,
    user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    user_id: UUID = user["user_id"]
    logger.info(f"Profile update user_id={user_id}")
    return await UserService(db).update_self(user_id, data)


# =========================
# 🔑 CHANGE PASSWORD (self)
# =========================
@router.patch("/me/password", status_code=status.HTTP_204_NO_CONTENT)
async def change_password(
    data: UserChangePassword,
    user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await UserService(db).change_password(user["user_id"], data)


# =========================
# 🏪 BECOME OWNER (self)
# =========================
@router.patch("/me/become-owner", response_model=UserRead)
async def become_owner(
    user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Permet à un customer authentifié de devenir owner (auto-approbation).
    """
    user_id: UUID = user["user_id"]
    logger.info(f"Become-owner request user_id={user_id}")
    service = UserService(db)
    return await service.become_owner_self(user_id)


# =========================
# 👑 ADMIN ONLY
# =========================
@router.get("/admin", response_model=UserListResponse)
async def admin_panel(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=50, ge=1, le=100),
    user: Dict[str, Any] = Depends(admin_only),
    db: AsyncSession = Depends(get_db)
):
    logger.info(f"Admin access user_id={user['user_id']}")

    service = UserService(db)
    offset = (page - 1) * limit

    result = await service.get_all_users(limit=limit, offset=offset)

    logger.debug(f"Admin fetched {result['total']} users page={page}")

    return result