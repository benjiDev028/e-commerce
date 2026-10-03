"""
Stockage local — dev uniquement.
Pour passer à S3 : remplacer save_upload() et delete_file() par les équivalents boto3.
"""
import uuid as uuid_lib
from pathlib import Path

from fastapi import HTTPException, UploadFile, status

from app.core.config import settings
from app.core.logging import get_logger
from app.core.storage.image_type import detect_image_ext

logger = get_logger("local_storage")

_MAX_SIZE = 5 * 1024 * 1024  # 5 Mo
_ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp"}


async def save_upload(file: UploadFile, tenant_id: int, subfolder: str) -> str:
    """Sauvegarde le fichier localement et retourne son URL publique."""
    if file.content_type not in _ALLOWED_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Type non supporté : {file.content_type}. Acceptés : jpg, png, webp",
        )

    content = await file.read()
    if len(content) > _MAX_SIZE:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Image trop lourde (max 5 Mo)",
        )

    # Extension déduite du contenu réel, jamais du nom/Content-Type client (XSS).
    ext = detect_image_ext(content)
    if ext is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Fichier invalide : seules les images jpg, png, webp sont acceptées",
        )
    filename = f"{uuid_lib.uuid4()}.{ext}"

    dir_path = Path(settings.UPLOAD_DIR) / "tenants" / str(tenant_id) / subfolder
    dir_path.mkdir(parents=True, exist_ok=True)

    (dir_path / filename).write_bytes(content)
    logger.info(f"Image sauvegardée : {dir_path / filename}")

    return f"/uploads/tenants/{tenant_id}/{subfolder}/{filename}"


def delete_file(url: str) -> None:
    """Supprime le fichier local correspondant à l'URL. Silencieux si absent."""
    try:
        if url.startswith("/uploads/"):
            rel = url[len("/uploads/"):]
            path = Path(settings.UPLOAD_DIR) / rel
            if path.exists():
                path.unlink()
                logger.info(f"Image supprimée : {path}")
    except Exception as e:
        logger.warning(f"Impossible de supprimer le fichier url={url}: {e}")
