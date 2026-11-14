"""Stockage privé des photos jointes aux réclamations.

Les fichiers vivent dans PRIVATE_UPLOAD_DIR (jamais servi publiquement). En base,
uniquement une clé relative « refunds/<order_id>/<uuid>.<ext> » ; la lecture passe
par l'API (client de la commande, boutique concernée, admin).
"""
import uuid as uuid_lib
from pathlib import Path

from fastapi import HTTPException, UploadFile, status

from app.core.config import settings

MAX_PHOTO_SIZE = 5 * 1024 * 1024  # 5 Mo
MAX_PHOTOS = 3
MEDIA_TYPES = {"jpg": "image/jpeg", "png": "image/png", "webp": "image/webp"}


def detect_image_ext(content: bytes) -> str | None:
    """Type réel par les octets magiques (le Content-Type client n'est pas fiable)."""
    if content.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if content.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if len(content) >= 12 and content[:4] == b"RIFF" and content[8:12] == b"WEBP":
        return "webp"
    return None


def _root() -> Path:
    return Path(settings.private_upload_dir).resolve()


async def read_photos(files: list[UploadFile] | None) -> list[tuple[bytes, str]]:
    """Valide les photos AVANT toute écriture : (contenu, extension)."""
    files = [f for f in (files or []) if f is not None and f.filename]
    if len(files) > MAX_PHOTOS:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=f"{MAX_PHOTOS} photos au maximum.")
    photos = []
    for f in files:
        content = await f.read(MAX_PHOTO_SIZE + 1)
        if len(content) > MAX_PHOTO_SIZE:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Photo trop lourde (5 Mo maximum).")
        ext = detect_image_ext(content)
        if ext is None:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Photo invalide : formats acceptés jpg, png ou webp.")
        photos.append((content, ext))
    return photos


def save_photos(order_id: str, photos: list[tuple[bytes, str]]) -> list[str]:
    keys = []
    for content, ext in photos:
        key = f"refunds/{order_id}/{uuid_lib.uuid4()}.{ext}"
        path = _root() / key
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(content)
        keys.append(key)
    return keys


def resolve_photo(key: str) -> tuple[Path, str]:
    """Chemin + media type d'une clé stockée. 404 si absente ou hors racine."""
    root = _root()
    path = (root / key).resolve()
    ext = path.suffix.lstrip(".")
    if root not in path.parents or ext not in MEDIA_TYPES or not path.is_file():
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Photo introuvable")
    return path, MEDIA_TYPES[ext]
