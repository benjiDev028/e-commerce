"""
Stockage privé des pièces d'identité des candidats vendeurs.

Les fichiers vivent dans PRIVATE_UPLOAD_DIR, qui n'est PAS monté sur /uploads :
aucune URL publique. On ne stocke en base qu'une clé relative opaque
("applications/<user_id>/<uuid>.<ext>") ; la lecture passe par un endpoint
réservé à l'admin.
"""
import uuid as uuid_lib
from pathlib import Path

from fastapi import HTTPException, UploadFile, status

from app.core.config import settings
from app.core.logging import get_logger
from app.core.storage.image_type import detect_image_ext

logger = get_logger("private_storage")

MAX_DOCUMENT_SIZE = 5 * 1024 * 1024  # 5 Mo

MEDIA_TYPES = {
    "jpg": "image/jpeg",
    "png": "image/png",
    "webp": "image/webp",
    "pdf": "application/pdf",
}


def detect_document_ext(content: bytes) -> str | None:
    """Extension déduite des octets magiques : image (jpg/png/webp) ou PDF."""
    if content.startswith(b"%PDF-"):
        return "pdf"
    return detect_image_ext(content)


def _root() -> Path:
    return Path(settings.PRIVATE_UPLOAD_DIR).resolve()


async def save_identity_document(file: UploadFile, user_id: uuid_lib.UUID) -> str:
    """Valide et enregistre la pièce ; retourne sa clé relative (jamais une URL)."""
    content = await file.read(MAX_DOCUMENT_SIZE + 1)
    if len(content) > MAX_DOCUMENT_SIZE:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Pièce d'identité trop lourde (max 5 Mo)",
        )

    ext = detect_document_ext(content)
    if ext is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Pièce d'identité invalide : formats acceptés jpg, png, webp ou pdf",
        )

    key = f"applications/{user_id}/{uuid_lib.uuid4()}.{ext}"
    path = _root() / key
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(content)
    logger.info("pièce d'identité enregistrée user_id=%s ext=%s", user_id, ext)
    return key


def resolve_document(key: str) -> tuple[Path, str]:
    """Chemin absolu + media type d'une clé stockée. 404 si absente ou hors racine."""
    root = _root()
    path = (root / key).resolve()
    ext = path.suffix.lstrip(".")
    if root not in path.parents or ext not in MEDIA_TYPES or not path.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document introuvable")
    return path, MEDIA_TYPES[ext]


def delete_document(key: str | None) -> None:
    """Supprime une pièce (refus de candidature). Silencieux si absente."""
    if not key:
        return
    try:
        path = (_root() / key).resolve()
        if _root() in path.parents and path.is_file():
            path.unlink()
            logger.info("pièce d'identité supprimée key=%s", key)
    except Exception as exc:  # noqa: BLE001
        logger.warning("suppression pièce impossible key=%s error=%s", key, exc)
