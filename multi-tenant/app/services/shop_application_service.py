from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models.shop_application import ShopApplication
from app.db.schemas.shop_application import (
    ShopApplicationCreate,
    ShopApplicationListResponse,
    ShopApplicationRead,
)
from app.enums.application_status import ApplicationStatus
from app.repositories.shop_application_repository import ShopApplicationRepository
from app.repositories.tenant_repository import TenantRepository
from app.enums.account_status import AccountStatus
from app.core.notification_client import NotificationClient
from app.core.storage.private import delete_document, save_identity_document
from app.core.user_client import UserClient
from app.enums.id_document_type import TWO_SIDED_DOCUMENTS
from app.core.logging import get_logger

logger = get_logger("shop_application_service")


class ShopApplicationService:
    def __init__(self, db: AsyncSession):
        self.repo = ShopApplicationRepository(db)
        self.tenant_repo = TenantRepository(db)
        self.notifications = NotificationClient()
        self.users = UserClient()

    async def submit_application(
        self,
        data: ShopApplicationCreate,
        id_front: UploadFile,
        id_back: UploadFile | None,
        current_user: dict,
    ) -> ShopApplicationRead:
        user_id = current_user["user_id"]
        logger.info(f"submit_application user_id={user_id}")

        # Email vérifié obligatoire (lu chez multi-user : le JWT ne le porte pas).
        contact = await self.users.get_user_contact(user_id)
        if contact is None:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Vérification du compte impossible, réessayez dans un instant",
            )
        if not contact.email_verified:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Vérifiez votre adresse email avant de déposer une candidature",
            )

        if await self.tenant_repo.name_taken(data.shop_name, exclude_user_id=user_id):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Ce nom de boutique est déjà utilisé, choisissez-en un autre.",
            )

        # Vérifier qu'il n'a pas déjà une application pending
        existing_pending = await self.repo.get_pending_by_user_id(user_id)
        if existing_pending:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Vous avez déjà une demande en cours d'examen",
            )

        # Vérifier qu'il n'a pas déjà un tenant actif
        existing_tenant = await self.tenant_repo.get_active_by_user_id(user_id)
        if existing_tenant and existing_tenant.status == AccountStatus.active:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Vous avez déjà une boutique active",
            )

        if data.id_document_type in TWO_SIDED_DOCUMENTS and id_back is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Le verso de la pièce d'identité est obligatoire",
            )

        front_key = await save_identity_document(id_front, user_id)
        back_key = None
        try:
            if id_back is not None:
                back_key = await save_identity_document(id_back, user_id)

            application = ShopApplication(
                user_id=user_id,
                shop_name=data.shop_name,
                description=data.description,
                categories=data.categories,
                business_type=data.business_type,
                motivation=data.motivation,
                phone=data.phone,
                website=data.website,
                id_document_type=data.id_document_type.value,
                id_document_front=front_key,
                id_document_back=back_key,
                rccm_number=data.rccm_number,
                seller_terms_accepted_at=datetime.now(timezone.utc),
                status=ApplicationStatus.pending,
            )
            created = await self.repo.create(application)
        except Exception:
            # Pas de pièce orpheline si l'enregistrement échoue.
            delete_document(front_key)
            delete_document(back_key)
            raise

        await self.notifications.send_application_received(
            application=created,
            owner_email=current_user.get("email"),
        )
        await self.notifications.send_admin_new_application(
            application=created,
            owner_email=current_user.get("email"),
        )

        return ShopApplicationRead.model_validate(created)

    async def get_my_applications(self, user_id: UUID) -> list[ShopApplicationRead]:
        logger.info(f"get_my_applications user_id={user_id}")
        applications = await self.repo.get_all_by_user_id(user_id)
        return [ShopApplicationRead.model_validate(a) for a in applications]
