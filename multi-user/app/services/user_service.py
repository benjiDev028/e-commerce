# app/services/user_service.py

from uuid import uuid4, UUID
from datetime import datetime, timezone
from fastapi import HTTPException, status
from app.db.schemas.user import UserCreate, UserRead, UserAdminUpdate, UserSelfUpdate, UserChangePassword
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models.user import User, UserRole
from app.repositories.user_repository import UserRepository
from app.db.schemas.user import UserCreate
from app.repositories.user_identity_repository import UserIdentityRepository
from app.core.security import hash_password, verify_password
from app.core.logging import get_logger
from app.core.notification_client import NotificationClient, notification_event_id

logger = get_logger("user_service")


class UserService:
    def __init__(self, db: AsyncSession):
        self.repo = UserRepository(db)
        self.identities = UserIdentityRepository(db)
        self.notifications = NotificationClient()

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

        await self.notifications.send_email(
            event_id=notification_event_id("user-welcome", created.id),
            event_type="user.created",
            user=created,
            template_key="user_welcome",
            variables={},
        )

        return created

    async def get_me(self, user_id: UUID) -> dict | None:
        """Profil + méthodes de connexion (mot de passe défini ? Google lié ?)."""
        user = await self.repo.get_by_id(user_id)
        if not user:
            return None
        return {
            **UserRead.model_validate(user).model_dump(),
            "has_password": bool(user.password_hash),
            "auth_providers": await self.identities.list_providers(user.id),
        }

    async def get_by_id(self, user_id: UUID) -> User | None:
        return await self.repo.get_by_id(user_id)

    
    async def get_all_users(
        self,
        limit: int = 50,
        offset: int = 0,
        role: str | None = None,
        search: str | None = None,
    ) -> dict:
        """
        Récupère tous les utilisateurs avec pagination (admin seulement)
        """
        logger.info(f"Récupération utilisateurs limit={limit} offset={offset} role={role} search={search}")

        users, total = await self.repo.get_all(limit=limit, offset=offset, role=role, search=search)

        total_pages = (total + limit - 1) // limit if total > 0 else 1
        current_page = (offset // limit) + 1

        return {
            "data": [UserRead.model_validate(u) for u in users],
            "total": total,
            "limit": limit,
            "offset": offset,
            "page": current_page,
            "pages": total_pages,
        }

    async def change_password(self, user_id: UUID, data: UserChangePassword) -> None:
        """Changement de mot de passe — vérifie l'ancien avant d'enregistrer le nouveau."""
        user = await self.repo.get_by_id(user_id)
        if not user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Utilisateur introuvable")
        if not user.password_hash:
            # Compte créé via Google : pas d'ancien mot de passe à vérifier.
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Ce compte se connecte avec Google : utilisez « Mot de passe oublié » pour définir un mot de passe.",
            )
        if not verify_password(data.current_password, user.password_hash):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Mot de passe actuel incorrect")
        user.password_hash = hash_password(data.new_password)
        await self.repo.update(user)
        logger.info(f"Mot de passe changé user_id={user_id}")

    async def delete_user(self, user_id: UUID) -> None:
        """Suppression définitive d'un utilisateur (admin seulement)."""
        user = await self.repo.get_by_id(user_id)
        if not user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Utilisateur introuvable")
        deleted = await self.repo.delete(user_id)
        if not deleted:
            raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Suppression échouée")
        logger.info(f"Utilisateur supprimé id={user_id}")

    async def get_admin_stats(self) -> dict:
        """Statistiques globales utilisateurs pour le dashboard admin."""
        return await self.repo.get_stats()

    async def become_owner_self(self, user_id: UUID) -> User:
        """
        Auto-promotion en owner — réservé aux customers authentifiés.
        """
        user = await self.repo.get_by_id(user_id)

        if not user:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Utilisateur introuvable"
            )

        if user.role != UserRole.customer:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Seuls les customers peuvent devenir owner"
            )

        user.role = UserRole.owner
        logger.info(f"Auto-promotion owner user_id={user_id}")
        updated = await self.repo.update(user)

        await self.notifications.send_email(
            event_id=notification_event_id("user-owner-enabled", updated.id, "self"),
            event_type="user.owner_enabled",
            user=updated,
            template_key="user_owner_enabled",
            variables={"promotion_source": "self"},
        )

        return updated

    async def update_self(self, user_id: UUID, data: UserSelfUpdate) -> User:
        """Mise à jour du profil par l'utilisateur lui-même (champs safe uniquement)."""
        user = await self.repo.get_by_id(user_id)
        if not user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
        if data.first_name is not None:
            user.first_name = data.first_name
        if data.last_name is not None:
            user.last_name = data.last_name
        if data.phone_number is not None:
            user.phone_number = data.phone_number
        logger.info(f"Self update user_id={user_id}")
        return await self.repo.update(user)

    async def update_user_info(self, user_id: UUID, data: UserAdminUpdate) -> User:
        """
        Mise à jour des infos d'un utilisateur (admin seulement)
        """
        user = await self.repo.get_by_id(user_id)
        if not user:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Utilisateur introuvable"
            )
        if data.first_name is not None:
            user.first_name = data.first_name
        if data.last_name is not None:
            user.last_name = data.last_name
        if data.phone_number is not None:
            user.phone_number = data.phone_number
        previous_is_active = user.is_active
        previous_role = _role_value(user.role)

        if data.is_active is not None:
            user.is_active = data.is_active
        if data.role is not None:
            user.role = UserRole(data.role.value)
        logger.info(f"Admin update user id={user_id}")
        updated = await self.repo.update(user)

        if data.is_active is not None and previous_is_active != updated.is_active:
            await self.notifications.send_email(
                event_id=notification_event_id(
                    "user-account-status",
                    updated.id,
                    "active" if updated.is_active else "inactive",
                ),
                event_type="user.account_status_changed",
                user=updated,
                template_key="user_account_status_changed",
                variables={
                    "status_label": "active" if updated.is_active else "desactive",
                    "is_active": updated.is_active,
                },
            )

        updated_role = _role_value(updated.role)
        if data.role is not None and previous_role != updated_role:
            await self.notifications.send_email(
                event_id=notification_event_id("user-role-changed", updated.id, updated_role),
                event_type="user.role_changed",
                user=updated,
                template_key="user_role_changed",
                variables={
                    "role": updated_role,
                    "is_owner": updated_role == UserRole.owner.value,
                    "is_admin": updated_role == UserRole.admin.value,
                },
            )

        return updated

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
        updated = await self.repo.update(user)

        await self.notifications.send_email(
            event_id=notification_event_id("user-owner-enabled", updated.id, "admin"),
            event_type="user.owner_enabled",
            user=updated,
            template_key="user_owner_enabled",
            variables={"promotion_source": "admin"},
        )

        return updated


def _role_value(role) -> str:
    return role.value if hasattr(role, "value") else str(role)
