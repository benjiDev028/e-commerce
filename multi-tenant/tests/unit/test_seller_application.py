"""Candidature vendeur : pièce d'identité privée, email vérifié, rôle owner à l'approbation."""
import io
import json
import uuid
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import HTTPException, UploadFile
from pydantic import ValidationError
from starlette.datastructures import Headers

from app.core.storage import private
from app.db.schemas.shop_application import (
    ShopApplicationCreate,
    ShopApplicationRead,
    ShopApplicationReview,
)
from app.enums.application_status import ApplicationStatus
from app.services.admin_service import AdminService
from app.services.shop_application_service import ShopApplicationService

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
PDF = b"%PDF-1.7\n" + b"\x00" * 32
HTML = b"<html><script>alert(1)</script></html>"


def _upload(content: bytes, filename="piece.png", content_type="image/png") -> UploadFile:
    return UploadFile(file=io.BytesIO(content), filename=filename, headers=Headers({"content-type": content_type}))


def _payload(**over):
    data = dict(
        shop_name="Atelier Kin", description="Mode", categories=[],
        business_type="individual", motivation="x" * 40, id_document_type="voter_card",
    )
    data.update(over)
    return data


@pytest.fixture(autouse=True)
def private_dir(tmp_path, monkeypatch):
    monkeypatch.setattr(private.settings, "PRIVATE_UPLOAD_DIR", str(tmp_path))
    return tmp_path


def _files(root):
    return [p for p in root.rglob("*") if p.is_file()]


# ─── Stockage privé ──────────────────────────────────────────────────────────

@pytest.mark.asyncio
@pytest.mark.parametrize("content,ext", [(PNG, "png"), (PDF, "pdf")])
async def test_document_saved_as_private_key(content, ext, private_dir):
    key = await private.save_identity_document(_upload(content, "x.html"), uuid.uuid4())
    assert key.startswith("applications/") and key.endswith(f".{ext}")
    assert not key.startswith("/uploads")
    path, media = private.resolve_document(key)
    assert path.read_bytes() == content
    assert media == private.MEDIA_TYPES[ext]


@pytest.mark.asyncio
async def test_document_rejects_html(private_dir):
    with pytest.raises(HTTPException) as exc:
        await private.save_identity_document(_upload(HTML, "x.png"), uuid.uuid4())
    assert exc.value.status_code == 400
    assert _files(private_dir) == []


def test_resolve_refuses_path_traversal(private_dir):
    (private_dir.parent / "secret.png").write_bytes(PNG)
    with pytest.raises(HTTPException) as exc:
        private.resolve_document("../secret.png")
    assert exc.value.status_code == 404


# ─── Schémas ─────────────────────────────────────────────────────────────────

def test_rccm_optional_even_for_company(monkeypatch):
    monkeypatch.setattr("app.db.schemas.shop_application.SHOP_CATEGORIES", ["mode"])
    no_rccm = ShopApplicationCreate.model_validate(
        _payload(categories=["mode"], business_type="company", rccm_number="  ")
    )
    assert no_rccm.rccm_number is None
    ok = ShopApplicationCreate.model_validate(
        _payload(categories=["mode"], business_type="company", rccm_number=" CD/KIN/RCCM/24-B-1 ")
    )
    assert ok.rccm_number == "CD/KIN/RCCM/24-B-1"


def test_motivation_no_longer_required(monkeypatch):
    monkeypatch.setattr("app.db.schemas.shop_application.SHOP_CATEGORIES", ["mode"])
    payload = _payload(categories=["mode"])
    payload.pop("motivation", None)
    assert ShopApplicationCreate.model_validate(payload).motivation == ""


def test_read_never_exposes_storage_keys():
    app = SimpleNamespace(
        id=1, user_id=uuid.uuid4(), shop_name="A", description=None, categories=["mode"],
        business_type="individual", motivation="m", phone=None, website=None,
        id_document_type="passport", rccm_number=None, identity_verified=False,
        id_document_front="applications/u/a.png", id_document_back=None,
        status=ApplicationStatus.pending, admin_notes=None, reviewed_by=None, reviewed_at=None,
        tenant_id=None, created_at="2026-10-04T00:00:00Z", updated_at="2026-10-04T00:00:00Z",
    )
    dumped = json.loads(ShopApplicationRead.model_validate(app).model_dump_json())
    assert dumped["id_document_sides"] == ["front"]
    assert "applications/u/a.png" not in json.dumps(dumped)


# ─── Dépôt de candidature ────────────────────────────────────────────────────

def _persist(application):
    """Simule les valeurs remplies par la base à l'insertion."""
    application.id = 1
    application.identity_verified = False
    application.created_at = application.updated_at = "2026-10-04T00:00:00Z"
    return application


def _submit_service(email_verified=True, contact=True, pending=None):
    svc = ShopApplicationService.__new__(ShopApplicationService)
    svc.users = MagicMock()
    svc.users.get_user_contact = AsyncMock(
        return_value=SimpleNamespace(email_verified=email_verified) if contact else None
    )
    svc.repo = MagicMock()
    svc.repo.get_pending_by_user_id = AsyncMock(return_value=pending)
    svc.repo.create = AsyncMock(side_effect=_persist)
    svc.tenant_repo = MagicMock()
    svc.tenant_repo.get_active_by_user_id = AsyncMock(return_value=None)
    svc.tenant_repo.name_taken = AsyncMock(return_value=False)
    svc.notifications = MagicMock(send_application_received=AsyncMock(), send_admin_new_application=AsyncMock())
    return svc


def _data(monkeypatch, **over):
    monkeypatch.setattr("app.db.schemas.shop_application.SHOP_CATEGORIES", ["mode"])
    return ShopApplicationCreate.model_validate(_payload(categories=["mode"], **over))


@pytest.mark.asyncio
async def test_unverified_email_cannot_apply(monkeypatch, private_dir):
    svc = _submit_service(email_verified=False)
    with pytest.raises(HTTPException) as exc:
        await svc.submit_application(_data(monkeypatch), _upload(PNG), _upload(PNG), {"user_id": uuid.uuid4()})
    assert exc.value.status_code == 403
    assert _files(private_dir) == []


@pytest.mark.asyncio
async def test_card_requires_back_side(monkeypatch, private_dir):
    svc = _submit_service()
    with pytest.raises(HTTPException) as exc:
        await svc.submit_application(_data(monkeypatch), _upload(PNG), None, {"user_id": uuid.uuid4()})
    assert exc.value.status_code == 422
    assert _files(private_dir) == []


@pytest.mark.asyncio
async def test_passport_front_only_is_accepted(monkeypatch, private_dir):
    svc = _submit_service()
    out = await svc.submit_application(
        _data(monkeypatch, id_document_type="passport"), _upload(PDF), None,
        {"user_id": uuid.uuid4(), "email": "a@b.cd"},
    )
    assert out.id_document_sides == ["front"]
    created = svc.repo.create.await_args.args[0]
    assert created.id_document_type == "passport" and created.id_document_back is None
    assert len(_files(private_dir)) == 1


@pytest.mark.asyncio
async def test_documents_removed_if_save_fails(monkeypatch, private_dir):
    svc = _submit_service()
    svc.repo.create = AsyncMock(side_effect=RuntimeError("db down"))
    with pytest.raises(RuntimeError):
        await svc.submit_application(_data(monkeypatch), _upload(PNG), _upload(PNG), {"user_id": uuid.uuid4()})
    assert _files(private_dir) == []


# ─── Revue admin ─────────────────────────────────────────────────────────────

def _application(front="applications/u/f.png", back="applications/u/b.png"):
    return SimpleNamespace(
        id=7, user_id=uuid.uuid4(), shop_name="A", description=None, categories=["mode"],
        business_type="individual", motivation="m", phone=None, website=None,
        id_document_type="voter_card", rccm_number=None, identity_verified=False,
        id_document_front=front, id_document_back=back,
        status=ApplicationStatus.pending, admin_notes=None, reviewed_by=None, reviewed_at=None,
        tenant_id=None, created_at="2026-10-04T00:00:00Z", updated_at="2026-10-04T00:00:00Z",
    )


def _admin_service(application, existing_tenant=None):
    svc = AdminService.__new__(AdminService)
    svc.app_repo = MagicMock()
    svc.app_repo.get_by_id = AsyncMock(return_value=application)
    svc.app_repo.update = AsyncMock(side_effect=lambda a: a)
    svc.app_repo.db = MagicMock(add=MagicMock(), flush=AsyncMock())
    svc.repo = MagicMock(get_active_by_user_id=AsyncMock(return_value=existing_tenant), name_taken=AsyncMock(return_value=False), get_closed_by_user_id=AsyncMock(return_value=None))
    svc.users = MagicMock(get_user_contact=AsyncMock(return_value=None), promote_to_owner=AsyncMock())
    svc.notifications = MagicMock(send_application_approved=AsyncMock(), send_application_rejected=AsyncMock())
    return svc


ADMIN = {"user_id": uuid.uuid4()}


@pytest.mark.asyncio
async def test_approve_requires_identity_check():
    svc = _admin_service(_application())
    with pytest.raises(HTTPException) as exc:
        await svc.review_shop_application(7, ShopApplicationReview(status="approved"), ADMIN)
    assert exc.value.status_code == 422
    svc.users.promote_to_owner.assert_not_awaited()


@pytest.mark.asyncio
async def test_approve_without_document_refused():
    svc = _admin_service(_application(front=None, back=None))
    with pytest.raises(HTTPException) as exc:
        await svc.review_shop_application(
            7, ShopApplicationReview(status="approved", identity_verified=True), ADMIN
        )
    assert exc.value.status_code == 422


@pytest.mark.asyncio
async def test_approve_promotes_owner_and_keeps_documents():
    app = _application()
    svc = _admin_service(app)
    out = await svc.review_shop_application(
        7, ShopApplicationReview(status="approved", identity_verified=True), ADMIN
    )
    svc.users.promote_to_owner.assert_awaited_once_with(app.user_id)
    assert out.status == ApplicationStatus.approved and out.identity_verified is True
    assert out.id_document_sides == ["front", "back"]


@pytest.mark.asyncio
async def test_approve_fails_cleanly_if_promotion_fails():
    svc = _admin_service(_application())
    svc.users.promote_to_owner = AsyncMock(side_effect=RuntimeError("user service down"))
    with pytest.raises(HTTPException) as exc:
        await svc.review_shop_application(
            7, ShopApplicationReview(status="approved", identity_verified=True), ADMIN
        )
    assert exc.value.status_code == 502
    svc.app_repo.update.assert_not_awaited()


@pytest.mark.asyncio
async def test_reject_purges_documents(private_dir):
    front = private_dir / "applications" / "u" / "f.png"
    front.parent.mkdir(parents=True)
    front.write_bytes(PNG)
    app = _application(front="applications/u/f.png", back=None)
    svc = _admin_service(app)

    out = await svc.review_shop_application(
        7, ShopApplicationReview(status="rejected", admin_notes="Pièce illisible"), ADMIN
    )

    assert out.id_document_sides == []
    assert not front.exists()
    svc.users.promote_to_owner.assert_not_awaited()


# ─── Téléphone de contact : mobile RDC ou international ───────────────────────

def test_application_phone_normalized():
    import pytest
    from pydantic import ValidationError
    from app.db.schemas.shop_application import ShopApplicationCreate

    base = {"shop_name": "Ma boutique", "categories": ["Mode"], "business_type": "individual",
            "motivation": "x" * 40, "id_document_type": "national_id"}
    assert ShopApplicationCreate(**base, phone="0991234567").phone == "+243991234567"
    assert ShopApplicationCreate(**base).phone is None
    assert ShopApplicationCreate(**base, phone="+33 6 12 34 56 78").phone == "+33612345678"
    with pytest.raises(ValidationError):
        ShopApplicationCreate(**base, phone="0612345678")   # national non RDC, sans indicatif


@pytest.mark.asyncio
async def test_approve_with_taken_name_gives_clear_409():
    """Bug QA 2026-11-16 : nom déjà pris → erreur 500 « service indisponible »."""
    app = _application()
    svc = _admin_service(app)
    svc.repo.name_taken = AsyncMock(return_value=True)
    with pytest.raises(HTTPException) as exc:
        await svc.review_shop_application(
            7, ShopApplicationReview(status="approved", identity_verified=True), ADMIN
        )
    assert exc.value.status_code == 409 and "déjà pris" in exc.value.detail


@pytest.mark.asyncio
async def test_approve_reopens_closed_shop(monkeypatch):
    """Ancienne boutique fermée : rouverte (même id), articles masqués, pas de nouvelle boutique."""
    from app.core import catalog_client

    deactivate = AsyncMock(return_value=3)
    monkeypatch.setattr(catalog_client, "deactivate_products", deactivate)
    closed = SimpleNamespace(id=42, name="Ancien nom", description=None, categories=[], status="deleted")
    app = _application()
    svc = _admin_service(app)
    svc.repo.get_closed_by_user_id = AsyncMock(return_value=closed)
    await svc.review_shop_application(7, ShopApplicationReview(status="approved", identity_verified=True), ADMIN)
    deactivate.assert_awaited_once_with(42)
    assert closed.status == "active" and closed.name == app.shop_name and app.tenant_id == 42
    svc.app_repo.db.add.assert_not_called()
