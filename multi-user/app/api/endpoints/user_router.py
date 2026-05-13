from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import UUID
from typing import Dict, Any

from app.db.database import get_db
from app.db.schemas.user import UserCreate, UserRead
from app.services.user_service import UserService

from app.core.dependencies.auth import get_current_user, admin_only
from app.core.logging import get_logger

logger = get_logger("user_router")

router = APIRouter(prefix="/users", tags=["users"])


# =========================
# 🆕 SIGNUP
# =========================
@router.post("/signup", response_model=UserRead)
async def signup(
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
@router.get("/me", response_model=UserRead)
async def me(
    user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    user_id: UUID = user["user_id"]

    logger.debug(f"Fetching current user user_id={user_id}")

    service = UserService(db)
    result = await service.get_by_id(user_id)

    if not result:
        logger.warning(f"User not found user_id={user_id}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )

    return result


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
@router.get("/admin", response_model=list[UserRead])
async def admin_panel(
    user: Dict[str, Any] = Depends(admin_only),
    db: AsyncSession = Depends(get_db)
):
    logger.info(f"Admin access user_id={user['user_id']}")

    service = UserService(db)

    users = await service.list_users()

    logger.debug(f"Admin fetched {len(users)} users")

    return users