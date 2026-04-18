# app/services/user_service.py

from uuid import uuid4, UUID
from datetime import datetime, timezone
from fastapi import HTTPException, status
from app.db.schemas.user import UserCreate, UserRead
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models.user import User, UserRole
from app.repositories.user_repository import UserRepository
from app.db.schemas.user import UserCreate
from app.core.security import hash_password
from app.core.logging import get_logger

logger = get_logger("user_service")


class UserService:
    def __init__(self, db: AsyncSession):
        self.repo = UserRepository(db)

    async def create_user(self, user_data: UserCreate) -> User:
        """
        Création d'un utilisateur (signup)
        """

        email = user_data.email.lower().strip()
        masked = f"***{email[-4:]}" if len(email) >= 4 else "***"

        logger.info(f"Création utilisateur: {masked}")

        # 🔐 vérification email unique
        existing = await self.repo.get_by_email(email)
        if existing:
            logger.warning(f"Email déjà utilisé: {masked}")
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Email already exists"
            )

        # 🔐 validation password minimale
        if len(user_data.password) < 8:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Password must be at least 8 characters"
            )

        now = datetime.now(timezone.utc)

        user = User(
            id=uuid4(),
            email=email,
            password_hash=hash_password(user_data.password),
            role=UserRole.customer,
            is_active=True,
            email_verified=False,
            first_name=user_data.first_name,
            last_name=user_data.last_name,
            phone_number=user_data.phone_number,
            created_at=now,
            updated_at=now,
        )

        try:
            created = await self.repo.create(user)

        except RuntimeError as e:
            if "already exists" in str(e):
                logger.warning("Email déjà utilisé")
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Email already exists"
                )
            raise

        logger.info(f"Utilisateur créé id={created.id}")

        return created

    async def get_by_id(self, user_id: UUID) -> User | None:
        return await self.repo.get_by_id(user_id)

    
    async def get_all_users(self, limit: int = 50, offset: int = 0) -> dict:
        """
        Récupère tous les utilisateurs avec pagination (admin seulement)
        """
        logger.info(f"Récupération utilisateurs limit={limit} offset={offset}")
        
        users, total = await self.repo.get_all(limit=limit, offset=offset)
        
        total_pages = (total + limit - 1) // limit
        current_page = (offset // limit) + 1

        return {
            "data": [UserRead.model_validate(u) for u in users],
            "total": total,
            "limit": limit,
            "offset": offset,
            "page": current_page,
            "pages": total_pages
        }

    async def promote_to_owner(self, user_id: UUID) -> User:
        """
        Promotion d'un utilisateur en owner (admin seulement)
        """
        user = await self.repo.get_by_id(user_id)

        if not user:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Utilisateur introuvable"
            )

        if user.role == UserRole.owner:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="L'utilisateur est déjà owner"
            )

        user.role = UserRole.owner
        return await self.repo.update(user)
    # =========================
    # UPDATE SELF
    # =========================
    async def update_me(self, user_id, data):
        user = await self.repo.get_by_id(user_id)

        if not user:
            raise HTTPException(404, "User not found")

        user.first_name = data.first_name or user.first_name
        user.last_name = data.last_name or user.last_name
        user.phone_number = data.phone_number or user.phone_number

        return await self.repo.update(user)

    # =========================
    # DELETE SELF
    # =========================
    async def delete_me(self, user_id):
        user = await self.repo.get_by_id(user_id)

        if not user:
            raise HTTPException(404, "User not found")

        await self.repo.delete(user)

        return {"message": "User deleted"}

    # =========================
    # ADMIN UPDATE USER
    # =========================
    async def admin_update(self, user_id, data):
        user = await self.repo.get_by_id(user_id)

        if not user:
            raise HTTPException(404, "User not found")

        for field, value in data.dict(exclude_unset=True).items():
            setattr(user, field, value)

        return await self.repo.update(user)

    # =========================
    # ADMIN DELETE
    # =========================
    async def admin_delete(self, user_id):
        user = await self.repo.get_by_id(user_id)

        if not user:
            raise HTTPException(404, "User not found")

        await self.repo.delete(user)

        return {"message": "User deleted"}

    # =========================
    # LIST USERS
    # =========================
    async def list_users(self, role=None):
        return await self.repo.list_users(role)

    # =========================
    # CREATE ADMIN
    # =========================
    async def create_admin(self, data):
        existing = await self.repo.get_by_email(data.email)

        if existing:
            raise HTTPException(400, "Email already exists")

        user = User(
            email=data.email,
            password_hash=hash_password(data.password),
            role=UserRole.admin,
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
        )

        return await self.repo.create(user)