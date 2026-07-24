from uuid import UUID

from fastapi import HTTPException, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.schemas.tenant import TenantCreate, TenantNotificationContact, TenantPublicListItem, TenantPublicListResponse, TenantRead, TenantPublicRead, TenantUpdateOwner
from app.enums.account_status import AccountStatus
from app.db.models.tenant import Tenant
from app.repositories.tenant_repository import TenantRepository
from app.core.logging import get_logger
from app.core.notification_client import NotificationClient
from app.core.user_client import UserClient
from app.core.storage.local import save_upload, delete_file

logger = get_logger("tenant_service")


class TenantService:
    def __init__(self, db: AsyncSession):
        self.repo = TenantRepository(db)
        self.notifications = NotificationClient()
        self.user_client = UserClient()

    async def create_tenant(self, tenant_data: TenantCreate, current_user: dict) -> TenantRead:
        """
        Création d'un tenant
        """
        logger.info(
            f"Création tenant: name={tenant_data.name} user_id={current_user['user_id']}"
        )

        existing_tenant = await self.repo.get_active_by_user_id(current_user["user_id"])

        if existing_tenant:
            logger.warning(
                f"User_id déjà associé à un tenant : user_id={current_user['user_id']}"
            )
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="User already has an active tenant"
            )

        tenant = Tenant(
            user_id=current_user["user_id"],
            name=tenant_data.name,
            description=tenant_data.description,
            status=AccountStatus.pending,
        )

        try:
            created = await self.repo.create(tenant)
        except ValueError as e:
            logger.warning(f"Conflict lors de la création du tenant: {e}")
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=str(e)
            )

        await self.notifications.send_tenant_created(
            tenant=created,
            owner_email=current_user.get("email"),
        )

        return TenantRead.model_validate(created)

    async  def get_tenant(self,user_id:UUID) -> TenantRead:
        """
        get d'un tenant
        """
        logger.info(
            f"get tenant: user_id={user_id}"
        )

        tenant_existing = await self.repo.get_tenant_by_user_id(user_id)
        
        if not tenant_existing :
            logger.warning(f"Aucun tenant trouvé pour user_id={user_id}")
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Tenant not found"
            )

        return TenantRead.model_validate(tenant_existing)

    async def get_public_tenant(self, tenant_id: int) -> TenantPublicRead:
        logger.info(f"get_public_tenant tenant_id={tenant_id}")
        tenant = await self.repo.get_active_by_id(tenant_id)
        if not tenant:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Tenant not found"
            )
        return TenantPublicRead.model_validate(tenant)

    async def get_notification_contact(self, tenant_id: int) -> TenantNotificationContact:
        logger.info(f"get_notification_contact tenant_id={tenant_id}")
        tenant = await self.repo.get_by_id(tenant_id)
        if not tenant or tenant.status == AccountStatus.deleted:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Tenant not found"
            )
        user = await self.user_client.get_user_contact(tenant.user_id)
        return TenantNotificationContact(
            tenant_id=tenant.id,
            tenant_name=tenant.name,
            owner_user_id=tenant.user_id,
            owner_email=user.email if user else None,
            status=tenant.status,
        )

    async def list_public_tenants(
        self, page: int, limit: int, category: str | None = None
    ) -> TenantPublicListResponse:
        logger.info(f"list_public_tenants page={page} limit={limit} category={category}")
        offset = (page - 1) * limit
        tenants, total = await self.repo.get_all_active(
            limit=limit, offset=offset, category=category
        )
        return TenantPublicListResponse(
            data=[TenantPublicListItem.model_validate(t) for t in tenants],
            total=total,
            page=page,
            limit=limit,
        )

    async def update_tenant_by_owner(self,user_id:UUID,tenant_data:TenantUpdateOwner) -> TenantRead:
        
        logger.info(f"Update tenant user_id={user_id}")

        tenant = await self.repo.get_tenant_by_user_id(user_id)

        if not tenant : 
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Tenant not found"
            )
        if tenant_data.name is not None:
            tenant.name = tenant_data.name
        if tenant_data.description is not None:
            tenant.description = tenant_data.description
        if tenant_data.category is not None:
            tenant.category = tenant_data.category

        updated = await self.repo.update(tenant)
        return TenantRead.model_validate(updated)

    async def upload_logo(self, user_id: UUID, file: UploadFile) -> TenantRead:
        logger.info(f"upload_logo user_id={user_id}")
        tenant = await self.repo.get_tenant_by_user_id(user_id)
        if not tenant:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tenant not found")

        if tenant.logo_url:
            delete_file(tenant.logo_url)

        tenant.logo_url = await save_upload(file, tenant.id, "logo")
        updated = await self.repo.update(tenant)
        return TenantRead.model_validate(updated)

    async def upload_banner(self, user_id: UUID, file: UploadFile) -> TenantRead:
        logger.info(f"upload_banner user_id={user_id}")
        tenant = await self.repo.get_tenant_by_user_id(user_id)
        if not tenant:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tenant not found")

        if tenant.banner_url:
            delete_file(tenant.banner_url)

        tenant.banner_url = await save_upload(file, tenant.id, "banner")
        updated = await self.repo.update(tenant)
        return TenantRead.model_validate(updated)
