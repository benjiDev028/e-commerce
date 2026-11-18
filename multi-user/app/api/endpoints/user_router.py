from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import UUID
from typing import Dict, Any

from pydantic import BaseModel, Field

from app.core.rate_limit import limiter
from app.core.unsubscribe import is_valid_unsubscribe_token

from app.db.database import get_db
from app.db.schemas.user import (
    MeRead, UserCreate, UserListResponse, UserRead, UserSelfUpdate, UserChangePassword,
    EmailChangeRequest, EmailChangeConfirm,
)
from app.services.user_service import UserService
from app.services.auth_service import AuthService, EmailChangeError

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
            detail="Compte introuvable."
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
# ✉️ CHANGE EMAIL (self) — étape 1 : demande de code
# =========================
@router.post("/me/email/request")
@limiter.limit("5/hour")
async def request_email_change(
    request: Request,
    data: EmailChangeRequest,
    user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = AuthService(db)
    try:
        return await service.request_email_change(
            user_id=user["user_id"],
            new_email=data.new_email,
            current_password=data.current_password,
        )
    except EmailChangeError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


# =========================
# ✉️ CHANGE EMAIL (self) — étape 2 : confirmation du code
# =========================
@router.post("/me/email/confirm", response_model=UserRead)
@limiter.limit("10/hour")
async def confirm_email_change(
    request: Request,
    data: EmailChangeConfirm,
    user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = AuthService(db)
    try:
        return await service.confirm_email_change(user_id=user["user_id"], code=data.code)
    except EmailChangeError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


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

class UnsubscribeRequest(BaseModel):
    uid: UUID
    token: str = Field(min_length=1, max_length=64)


@router.post("/unsubscribe", status_code=status.HTTP_204_NO_CONTENT)
@limiter.limit("10/minute")
async def unsubscribe_marketing(
    request: Request,
    data: UnsubscribeRequest,
    db: AsyncSession = Depends(get_db),
):
    """Désinscription des relances en 1 clic (lien signé reçu par email, sans connexion)."""
    if not is_valid_unsubscribe_token(data.uid, data.token):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Lien de désinscription invalide")
    await UserService(db).set_marketing_emails(data.uid, False)
