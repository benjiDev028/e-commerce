# app/api/endpoints/admin_router.py
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Dict, Any
from uuid import UUID

from app.db.database import get_db
from app.db.schemas.user import UserRead
from app.services.user_service import UserService
from app.core.dependencies.auth import require_roles
from app.core.logging import get_logger

logger = get_logger("admin_router")

router = APIRouter(prefix="/admin", tags=["admin"])


# -------------------------
# GET tous les utilisateurs
# -------------------------
@router.get("/users", response_model=list[UserRead])
async def get_all_users(
    payload: Dict[str, Any] = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db)
):
    """Récupère la liste de tous les utilisateurs — admin seulement."""
    service = UserService(db)
    return await service.get_all_users()


# -------------------------
# PATCH promouvoir en owner
# -------------------------
@router.patch("/users/{user_id}", response_model=UserRead)
async def promote_to_owner(
    user_id: UUID,
    payload: Dict[str, Any] = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db)
):
    """Promeut un utilisateur en owner — admin seulement."""
    service = UserService(db)
    return await service.promote_to_owner(user_id)