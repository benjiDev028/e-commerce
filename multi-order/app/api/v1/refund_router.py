"""Réclamations / remboursements : client, invité, boutique, admin."""
from datetime import date
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.dependencies.auth import get_current_user
from app.core.private_storage import resolve_photo
from app.core.rate_limit import RateLimit
from app.db.database import get_db
from app.db.schemas.refund import (
    RefundCompleteRequest,
    RefundDecisionRequest,
    RefundEligibility,
    RefundInternalRead,
    RefundListResponse,
    SellerCommentRequest,
)
from app.enums.user_role import UserRole
from app.services.order_service import OrderService
from app.services.refund_service import (
    RefundService,
    claim_deadline,
    claim_unavailable_reason,
    notify_refund,
    to_read,
)

router = APIRouter(tags=["refunds"])

_STATUSES = {"PENDING", "APPROVED", "REJECTED", "COMPLETED"}


async def _eligibility(db: AsyncSession, order) -> RefundEligibility:
    existing = await RefundService(db).get_by_order(order.id)
    reason = claim_unavailable_reason(order, existing)
    return RefundEligibility(
        can_request=reason is None,
        unavailable_reason=None if existing else reason,
        deadline=claim_deadline(order),
        claim_days=settings.refund_claim_days,
        request=to_read(existing, order, internal=False) if existing else None,
    )


async def _customer_order(db: AsyncSession, order_id: UUID, actor: dict):
    """Commande achetée par l'utilisateur connecté (client, ou vendeur pour ses achats)."""
    order = await OrderService(db).get_order(order_id)
    if not actor.get("user_id") or str(actor["user_id"]) != order.user_id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, detail="Cette commande n'appartient pas à votre compte.")
    return order


def _require_admin(actor: dict) -> None:
    if actor.get("role") != UserRole.admin.value:
        raise HTTPException(status.HTTP_403_FORBIDDEN, detail="Vous n'avez pas l'autorisation d'effectuer cette action.")


# ── Invité (code commande + e-mail) — déclarées avant /orders/{order_id}/… ──

@router.get("/orders/guest/refund-request", response_model=RefundEligibility,
            dependencies=[Depends(RateLimit(20, 60))])
async def guest_refund_status(
    order_code: str = Query(min_length=8, max_length=8),
    email: str = Query(min_length=3),
    db: AsyncSession = Depends(get_db),
) -> RefundEligibility:
    order = await OrderService(db).track_guest_order(order_code, email)
    order = await OrderService(db).get_order(UUID(order.id))
    return await _eligibility(db, order)


@router.post("/orders/guest/refund-request", response_model=RefundEligibility,
             status_code=status.HTTP_201_CREATED, dependencies=[Depends(RateLimit(5, 3600))])
async def guest_create_refund(
    order_code: str = Form(min_length=8, max_length=8),
    email: str = Form(min_length=3),
    reason: str = Form(...),
    message: str = Form(""),
    photos: list[UploadFile] | None = File(default=None),
    db: AsyncSession = Depends(get_db),
) -> RefundEligibility:
    tracked = await OrderService(db).track_guest_order(order_code, email)
    order = await OrderService(db).get_order(UUID(tracked.id))
    refund = await RefundService(db).create_customer_request(
        order, user_id=None, reason=reason, message=message, photo_files=photos,
    )
    await notify_refund(db, refund, order, "received")
    return await _eligibility(db, order)


# ── Boutique ─────────────────────────────────────────────────────────────────

async def _owner_tenant(db: AsyncSession, actor: dict) -> int:
    return await OrderService(db)._resolve_owner_tenant_id(actor)


@router.get("/orders/tenant/refunds", response_model=RefundListResponse)
async def tenant_refunds(
    status_filter: str | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> RefundListResponse:
    tenant_id = await _owner_tenant(db, current_user)
    rows, total = await RefundService(db).list_requests(
        status_filter=status_filter if status_filter in _STATUSES else None,
        tenant_id=tenant_id, page=page, limit=limit,
    )
    return RefundListResponse(
        data=[to_read(r, o, internal=True) for r, o in rows], total=total, page=page, limit=limit,
    )


@router.post("/orders/tenant/refunds/{refund_id}/comment", response_model=RefundInternalRead)
async def tenant_comment(
    refund_id: UUID,
    body: SellerCommentRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    tenant_id = await _owner_tenant(db, current_user)
    refund = await RefundService(db).add_seller_comment(str(refund_id), tenant_id=tenant_id, comment=body.comment)
    order = await OrderService(db).get_order(UUID(refund.order_id))
    return to_read(refund, order, internal=True)


# ── Client connecté ──────────────────────────────────────────────────────────

@router.get("/orders/{order_id}/refund-request", response_model=RefundEligibility)
async def my_refund_status(
    order_id: UUID,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> RefundEligibility:
    order = await _customer_order(db, order_id, current_user)
    return await _eligibility(db, order)


@router.post("/orders/{order_id}/refund-request", response_model=RefundEligibility,
             status_code=status.HTTP_201_CREATED, dependencies=[Depends(RateLimit(10, 3600))])
async def my_create_refund(
    order_id: UUID,
    reason: str = Form(...),
    message: str = Form(""),
    photos: list[UploadFile] | None = File(default=None),
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> RefundEligibility:
    order = await _customer_order(db, order_id, current_user)
    refund = await RefundService(db).create_customer_request(
        order, user_id=str(current_user["user_id"]), reason=reason, message=message, photo_files=photos,
    )
    await notify_refund(db, refund, order, "received")
    return await _eligibility(db, order)


# ── Photos (client de la commande, boutique concernée, admin) ───────────────

@router.get("/refunds/{refund_id}/photos/{index}")
async def refund_photo(
    refund_id: UUID,
    index: int,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> FileResponse:
    refund = await RefundService(db).get(str(refund_id))
    service = OrderService(db)
    order = await service.get_order(UUID(refund.order_id))
    await service._validate_read_access(order=order, actor=current_user)
    photos = refund.photos or []
    if not 0 <= index < len(photos):
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Photo introuvable")
    path, media_type = resolve_photo(photos[index])
    return FileResponse(path, media_type=media_type, headers={"Cache-Control": "private, max-age=3600"})


# ── Admin ────────────────────────────────────────────────────────────────────

@router.get("/admin/refunds", response_model=RefundListResponse)
async def admin_refunds(
    status_filter: str | None = Query(default=None, alias="status"),
    tenant_id: int | None = Query(default=None),
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> RefundListResponse:
    _require_admin(current_user)
    service = RefundService(db)
    rows, total = await service.list_requests(
        status_filter=status_filter if status_filter in _STATUSES else None,
        tenant_id=tenant_id, date_from=date_from, date_to=date_to, page=page, limit=limit,
    )
    return RefundListResponse(
        data=[to_read(r, o, internal=True) for r, o in rows], total=total, page=page, limit=limit,
        counts=await service.count_by_status(),
    )


@router.get("/admin/refunds/{refund_id}", response_model=RefundInternalRead)
async def admin_refund_detail(
    refund_id: UUID,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    _require_admin(current_user)
    refund = await RefundService(db).get(str(refund_id))
    order = await OrderService(db).get_order(UUID(refund.order_id))
    return to_read(refund, order, internal=True)


@router.post("/admin/refunds/{refund_id}/decision", response_model=RefundInternalRead)
async def admin_refund_decision(
    refund_id: UUID,
    body: RefundDecisionRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    _require_admin(current_user)
    refund = await RefundService(db).decide(
        str(refund_id), approve=body.decision == "APPROVE", amount=body.amount,
        note=body.note, admin_id=str(current_user["user_id"]),
    )
    order = await OrderService(db).get_order(UUID(refund.order_id))
    await notify_refund(db, refund, order, "approved" if refund.status == "APPROVED" else "rejected")
    return to_read(refund, order, internal=True)


@router.post("/admin/refunds/{refund_id}/complete", response_model=RefundInternalRead)
async def admin_refund_complete(
    refund_id: UUID,
    body: RefundCompleteRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    _require_admin(current_user)
    refund = await RefundService(db).complete(
        str(refund_id), reference=body.reference, note=body.note, admin_id=str(current_user["user_id"]),
    )
    order = await OrderService(db).get_order(UUID(refund.order_id))
    await notify_refund(db, refund, order, "completed")
    return to_read(refund, order, internal=True)
