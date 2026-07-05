# app/api/endpoints/admin_router.py

from sqlalchemy.ext.asyncio import AsyncSession
from typing import Dict, Any, Optional
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Query, status
from app.db.database import get_db
from app.db.schemas.user import UserRead, UserAdminUpdate
from app.services.user_service import UserService
from app.core.dependencies.auth import require_roles
from app.core.logging import get_logger

logger = get_logger("admin_router")

router = APIRouter(prefix="/admin", tags=["admin"])


# -------------------------
# GET stats globales
# -------------------------
@router.get("/stats")
async def get_admin_stats(
    payload: Dict[str, Any] = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
):
    """Statistiques globales utilisateurs — admin seulement."""
    service = UserService(db)
    return await service.get_admin_stats()


# -------------------------
# GET tous les utilisateurs
# -------------------------
@router.get("/users")
async def get_all_users(
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    role: Optional[str] = Query(default=None, pattern="^(customer|owner|admin)$"),
    search: Optional[str] = Query(default=None, max_length=100),
    payload: Dict[str, Any] = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
):
    """Récupère la liste paginée de tous les utilisateurs — admin seulement."""
    service = UserService(db)
    return await service.get_all_users(limit=limit, offset=offset, role=role, search=search)


# -------------------------
# GET utilisateur par ID
# -------------------------
@router.get("/users/{user_id}", response_model=UserRead)
async def get_user_by_id(
    user_id: UUID,
    payload: Dict[str, Any] = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db)
):
    """Récupère un utilisateur par son ID — admin seulement."""
    service = UserService(db)
    user = await service.get_by_id(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="Utilisateur introuvable")
    return user


# -------------------------
# PATCH mettre à jour infos
# -------------------------
@router.patch("/users/{user_id}/update", response_model=UserRead)
async def update_user(
    user_id: UUID,
    data: UserAdminUpdate,
    payload: Dict[str, Any] = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db)
):
    """Met à jour les infos d'un utilisateur — admin seulement."""
    service = UserService(db)
    return await service.update_user_info(user_id, data)


# -------------------------
# PATCH promouvoir en owner
# -------------------------
@router.patch("/users/{user_id}", response_model=UserRead)
async def promote_to_owner(
    user_id: UUID,
    payload: Dict[str, Any] = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
):
    """Promeut un utilisateur en owner — admin seulement."""
    service = UserService(db)
    return await service.promote_to_owner(user_id)


# -------------------------
# DELETE utilisateur
# -------------------------
@router.delete("/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_user(
    user_id: UUID,
    payload: Dict[str, Any] = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
):
    """Suppression définitive d'un utilisateur — admin seulement."""
    service = UserService(db)
    await service.delete_user(user_id)
