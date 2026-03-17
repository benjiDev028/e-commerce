# app/service/user_service.py
import logging
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import uuid4
from datetime import datetime

from app.db.models.user import User, UserRole
from app.repositories.user_repository import UserRepository
from app.db.schemas.user import UserCreate
from app.core.security import hash_password

logger = logging.getLogger("user_service")

class UserService:
    """
    Service pour la logique métier de l'utilisateur.
    """

    def __init__(self, db: AsyncSession):
        self.repo = UserRepository(db)

    async def create_user(self, user_data: UserCreate) -> User:
        """
        Crée un utilisateur en hachant le mot de passe et en ajoutant les timestamps.
        """
        logger.info(f"Création utilisateur: {user_data.email}")

        existing_user = await self.repo.get_by_email(user_data.email)
        if existing_user:
            logger.warning(f"Email déjà utilisé: {user_data.email}")
            raise ValueError("Email already exists")

        hashed_pwd = hash_password(user_data.password)

        user = User(
            id=uuid4(),
            email=user_data.email,
            password_hash=hashed_pwd,
            role=UserRole.customer,
            is_active=True,
            email_verified=False,
            first_name=user_data.first_name,
            last_name=user_data.last_name,
            phone_number=user_data.phone_number,
            created_at=datetime.utcnow(),
            updated_at=datetime.utcnow()
        )

        created_user = await self.repo.create(user)
        logger.info(f"Utilisateur créé avec succès: {created_user.email} (id={created_user.id})")
        return created_user