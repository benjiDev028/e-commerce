from uuid import UUID

from fastapi import HTTPException, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.schemas.tenant import TenantInvoiceProfile, TenantNotificationContact, TenantPublicListItem, TenantPublicListResponse, TenantRead, TenantPublicRead, TenantUpdateOwner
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
                detail="Boutique introuvable."
            )

        return TenantRead.model_validate(tenant_existing)

    async def get_public_tenant(self, tenant_id: int) -> TenantPublicRead:
        logger.info(f"get_public_tenant tenant_id={tenant_id}")
        tenant = await self.repo.get_active_by_id(tenant_id)
        if not tenant:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Boutique introuvable."
            )
        return TenantPublicRead.model_validate(tenant)

    async def get_notification_contact(self, tenant_id: int) -> TenantNotificationContact:
        logger.info(f"get_notification_contact tenant_id={tenant_id}")
        tenant = await self.repo.get_by_id(tenant_id)
        if not tenant or tenant.status == AccountStatus.deleted:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Boutique introuvable."
            )
        user = await self.user_client.get_user_contact(tenant.user_id)
        return TenantNotificationContact(
            tenant_id=tenant.id,
            tenant_name=tenant.name,
            owner_user_id=tenant.user_id,
            owner_email=user.email if user else None,
            status=tenant.status,
        )

    async def get_invoice_profile(self, tenant_id: int) -> TenantInvoiceProfile:
        """Vendeur pour les factures : boutique + candidature approuvée (téléphone,
        RCCM, site) + nom et email du propriétaire."""
        from sqlalchemy import select
        from app.db.models.shop_application import ShopApplication
        from app.enums.application_status import ApplicationStatus

        tenant = await self.repo.get_by_id(tenant_id)
        if not tenant or tenant.status == AccountStatus.deleted:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Boutique introuvable.")
        application = (await self.repo.db.execute(
            select(ShopApplication)
            .where(ShopApplication.tenant_id == tenant_id, ShopApplication.status == ApplicationStatus.approved)
            .order_by(ShopApplication.reviewed_at.desc())
            .limit(1)
        )).scalar_one_or_none()
        user = await self.user_client.get_user_contact(tenant.user_id)
        owner_name = " ".join(p for p in [user.first_name, user.last_name] if p) if user else None
        business_type = getattr(application, "business_type", None)
        return TenantInvoiceProfile(
            tenant_id=tenant.id,
            name=tenant.name,
            owner_name=owner_name or None,
            email=str(user.email) if user else None,
            phone=getattr(application, "phone", None),
            website=getattr(application, "website", None),
            rccm_number=getattr(application, "rccm_number", None),
            business_type=business_type.value if hasattr(business_type, "value") else business_type,
        )

    async def list_public_tenants(self, page: int, limit: int) -> TenantPublicListResponse:
        logger.info(f"list_public_tenants page={page} limit={limit}")
        offset = (page - 1) * limit
        tenants, total = await self.repo.get_all_active(limit=limit, offset=offset)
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
                detail="Boutique introuvable."
            )
        if tenant_data.name is not None:
            if tenant_data.name.strip().lower() != tenant.name.strip().lower() and await self.repo.name_taken(
                tenant_data.name, exclude_user_id=user_id
            ):
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Ce nom de boutique est déjà utilisé, choisissez-en un autre.",
                )
            tenant.name = tenant_data.name
        if tenant_data.description is not None:
            tenant.description = tenant_data.description
        if tenant_data.categories is not None:
            tenant.categories = tenant_data.categories

        updated = await self.repo.update(tenant)
        return TenantRead.model_validate(updated)

    async def upload_logo(self, user_id: UUID, file: UploadFile) -> TenantRead:
        logger.info(f"upload_logo user_id={user_id}")
        tenant = await self.repo.get_tenant_by_user_id(user_id)
        if not tenant:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Boutique introuvable.")

        if tenant.logo_url:
            delete_file(tenant.logo_url)

        tenant.logo_url = await save_upload(file, tenant.id, "logo")
        updated = await self.repo.update(tenant)
        return TenantRead.model_validate(updated)

    async def upload_banner(self, user_id: UUID, file: UploadFile) -> TenantRead:
        logger.info(f"upload_banner user_id={user_id}")
        tenant = await self.repo.get_tenant_by_user_id(user_id)
        if not tenant:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Boutique introuvable.")

        if tenant.banner_url:
            delete_file(tenant.banner_url)

        tenant.banner_url = await save_upload(file, tenant.id, "banner")
        updated = await self.repo.update(tenant)
        return TenantRead.model_validate(updated)
