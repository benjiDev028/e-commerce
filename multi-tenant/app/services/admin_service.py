from uuid import UUID
from typing import Optional
from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.schemas.tenant import TenantRead, TenantUpdateStatus, TenantListResponse, TenantStatsResponse
from app.db.schemas.shop_application import (
    ShopApplicationListResponse,
    ShopApplicationRead,
    ShopApplicationReview,
    ShopApplicationStats,
)
from app.enums.account_status import AccountStatus
from app.enums.application_status import ApplicationStatus
from app.db.models.tenant import Tenant
from app.core.notification_client import NotificationClient
from app.core.user_client import UserClient
from app.core import catalog_client, closure_client
from app.core.storage.private import delete_document, resolve_document
from app.repositories.admin_repository import AdminRepository
from app.repositories.shop_application_repository import ShopApplicationRepository
from app.core.logging import get_logger

logger = get_logger("admin_tenant_service")


class AdminService:
    def __init__(self, db: AsyncSession):
        self.repo = AdminRepository(db)
        self.app_repo = ShopApplicationRepository(db)
        self.notifications = NotificationClient()
        self.users = UserClient()

    async def get_all_tenants(
        self,
        status: Optional[AccountStatus],
        user_id: Optional[UUID],
        page: int,
        limit: int,
        search: Optional[str] = None,
    ) -> TenantListResponse:
        logger.info(f"get_all_tenants status={status} user_id={user_id} search={search} page={page} limit={limit}")
        tenants, total = await self.repo.get_all_paginated(status, user_id, page, limit, search=search)
        return TenantListResponse(
            data=[TenantRead.model_validate(t) for t in tenants],
            total=total,
            page=page,
            limit=limit,
        )

    async def get_stats(self) -> TenantStatsResponse:
        logger.info("get_stats")
        stats = await self.repo.get_stats()
        return TenantStatsResponse(**stats)

    async def get_tenant_by_id(self, tenant_id: int) -> TenantRead:
        logger.info(f"get_tenant_by_id tenant_id={tenant_id}")
        tenant = await self.repo.get_by_id(tenant_id)
        if not tenant:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Boutique introuvable."
            )
        return TenantRead.model_validate(tenant)

    async def get_closure_check(self, user_id: UUID) -> dict:
        """Ce qui empêche de fermer la boutique (affiché avant de confirmer)."""
        tenant = await self.repo.get_tenant_by_user_id(user_id)
        if not tenant:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Boutique introuvable.")
        blockers = await closure_client.closure_blockers(tenant.id)
        return {"can_close": not blockers, "blockers": blockers}

    async def get_shop_status(self, user_id: UUID) -> dict:
        tenant = await self.repo.get_tenant_by_user_id(user_id)
        if not tenant:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Boutique introuvable.")
        shop_status = tenant.status.value if hasattr(tenant.status, "value") else str(tenant.status)
        return {"tenant_id": tenant.id, "status": shop_status}

    async def update_tenant_status_by_admin(self, user_id: UUID, tenant_data: TenantUpdateStatus) -> TenantRead:
        logger.info(f"Update tenant status user_id={user_id} status={tenant_data.status}")

        tenant = await self.repo.get_tenant_by_user_id(user_id)

        if not tenant :
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Boutique introuvable."
            )
        previous_status = tenant.status.value if hasattr(tenant.status, "value") else str(tenant.status)
        # Fermeture : refusée tant que de l'argent est dû ou qu'une commande est en cours
        # (le vendeur n'aurait plus accès à sa boutique pour être payé ou servir ses clients).
        if tenant_data.status == AccountStatus.deleted and previous_status != AccountStatus.deleted.value:
            blockers = await closure_client.closure_blockers(tenant.id)
            if blockers:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Fermeture impossible : " + " ; ".join(blockers) + ".",
                )
        reopening = previous_status == AccountStatus.deleted.value and tenant_data.status != AccountStatus.deleted
        if reopening:
            owner = await self.users.get_user_contact(tenant.user_id)
            if not owner or not getattr(owner, "is_active", True):
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Réouverture impossible : compte du vendeur introuvable, supprimé ou désactivé.",
                )
            await catalog_client.deactivate_products(tenant.id)
            await self.users.promote_to_owner(tenant.user_id)
        tenant.status = tenant_data.status

        updated = await self.repo.update(tenant)
        updated_status = updated.status.value if hasattr(updated.status, "value") else str(updated.status)
        if previous_status != updated_status:
            owner = await self.users.get_user_contact(updated.user_id)
            owner_name = None
            if owner:
                owner_name = " ".join(part for part in [owner.first_name, owner.last_name] if part) or None
                await self.notifications.send_tenant_status_changed(
                    tenant=updated,
                    owner_email=str(owner.email),
                    owner_name=owner_name,
                    previous_status=previous_status,
                )
        return TenantRead.model_validate(updated)

    # ── Shop applications ──────────────────────────────────────────────────────

    async def list_shop_applications(
        self,
        app_status: Optional[ApplicationStatus],
        page: int,
        limit: int,
    ) -> ShopApplicationListResponse:
        logger.info(f"list_shop_applications status={app_status} page={page} limit={limit}")
        applications, total = await self.app_repo.get_all_paginated(app_status, page, limit)
        return ShopApplicationListResponse(
            data=[ShopApplicationRead.model_validate(a) for a in applications],
            total=total,
            page=page,
            limit=limit,
        )

    async def get_shop_application_stats(self) -> ShopApplicationStats:
        logger.info("get_shop_application_stats")
        stats = await self.app_repo.get_stats()
        return ShopApplicationStats(**stats)

    async def get_shop_application_by_id(self, app_id: int) -> ShopApplicationRead:
        logger.info(f"get_shop_application_by_id app_id={app_id}")
        application = await self.app_repo.get_by_id(app_id)
        if not application:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Candidature introuvable.")
        return ShopApplicationRead.model_validate(application)

    async def get_identity_document(self, app_id: int, side: str, admin_user: dict):
        """Chemin + media type d'une face de la pièce d'identité (admin seulement)."""
        application = await self.app_repo.get_by_id(app_id)
        if not application:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Candidature introuvable.")
        key = application.id_document_front if side == "front" else application.id_document_back
        if not key:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document introuvable")
        logger.info(f"AUDIT identity_document_read app_id={app_id} side={side} admin={admin_user['user_id']}")
        return resolve_document(key)

    async def review_shop_application(
        self,
        app_id: int,
        review_data: ShopApplicationReview,
        admin_user: dict,
    ) -> ShopApplicationRead:
        logger.info(f"review_shop_application app_id={app_id} status={review_data.status} admin={admin_user['user_id']}")

        application = await self.app_repo.get_by_id(app_id)
        if not application:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Candidature introuvable.")

        if application.status != ApplicationStatus.pending:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Cette demande a déjà été traitée",
            )

        if review_data.status == ApplicationStatus.rejected and not review_data.admin_notes:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Les notes admin sont obligatoires pour un refus",
            )

        approving = review_data.status == ApplicationStatus.approved
        if approving:
            # KYC : pas de boutique (donc pas de versements) sans pièce contrôlée.
            if not application.id_document_front:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="Candidature sans pièce d'identité : refusez-la pour que le candidat en dépose une nouvelle",
                )
            if not review_data.identity_verified:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="Confirmez avoir vérifié la pièce d'identité avant d'approuver",
                )
            # Son propre ancien nom (boutique fermée rouverte) reste permis
            if await self.repo.name_taken(application.shop_name, exclude_user_id=application.user_id):
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        f"Le nom « {application.shop_name} » est déjà pris par une autre boutique : "
                        "refusez la demande pour que le candidat en choisisse un autre."
                    ),
                )
            if await self.repo.get_active_by_user_id(application.user_id):
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Ce candidat a déjà une boutique",
                )

        application.status = review_data.status
        application.admin_notes = review_data.admin_notes
        application.identity_verified = approving and review_data.identity_verified
        application.reviewed_by = admin_user["user_id"]
        application.reviewed_at = datetime.now(timezone.utc)

        owner = await self.users.get_user_contact(application.user_id)
        owner_email = str(owner.email) if owner else None
        owner_name = (
            " ".join(part for part in [owner.first_name, owner.last_name] if part) or None
            if owner else None
        )

        if review_data.status == ApplicationStatus.approved:
            # Ancienne boutique fermée : rouverte (avis, historique, articles masqués)
            # plutôt qu'une boutique neuve qui repartirait de zéro.
            tenant = await self.repo.get_closed_by_user_id(application.user_id)
            if tenant:
                await catalog_client.deactivate_products(tenant.id)
                tenant.name = application.shop_name
                tenant.description = application.description
                tenant.categories = application.categories
                tenant.status = AccountStatus.active
                logger.info(f"Boutique rouverte tenant_id={tenant.id} user_id={application.user_id}")
            else:
                tenant = Tenant(
                    user_id=application.user_id,
                    name=application.shop_name,
                    description=application.description,
                    categories=application.categories,
                    status=AccountStatus.active,
                )
                self.app_repo.db.add(tenant)
            await self.app_repo.db.flush()
            application.tenant_id = tenant.id

            # Rôle owner donné ici, et seulement ici. Avant le commit : si la
            # promotion échoue, la boutique n'est pas créée (rollback).
            try:
                await self.users.promote_to_owner(application.user_id)
            except Exception as exc:  # noqa: BLE001
                logger.error(f"promotion owner échouée user_id={application.user_id} error={exc}")
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail="Impossible d'attribuer le rôle vendeur, réessayez",
                )

            await self.notifications.send_application_approved(
                application=application,
                owner_email=owner_email,
                owner_name=owner_name,
            )
        else:
            # Refus : la pièce n'a plus de raison d'être conservée (fichiers
            # supprimés après le commit).
            purged_documents = [application.id_document_front, application.id_document_back]
            application.id_document_front = None
            application.id_document_back = None
            await self.notifications.send_application_rejected(
                application=application,
                owner_email=owner_email,
                owner_name=owner_name,
            )

        updated = await self.app_repo.update(application)
        if not approving:
            for key in purged_documents:
                delete_document(key)
        return ShopApplicationRead.model_validate(updated)
