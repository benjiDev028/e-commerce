"""
Stockage local — dev uniquement.
Pour passer à S3 : remplacer save_upload() et delete_file() par les équivalents boto3.

Chaque photo est optimisée à l'envoi : WebP, 1600 px max (+ miniature 400 px
« <nom>-400.webp » pour les listes), orientation corrigée, métadonnées (GPS…) retirées.
"""
import asyncio
import io
import re
import uuid as uuid_lib
from pathlib import Path

from fastapi import HTTPException, UploadFile, status
from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.config import settings
from app.core.logging import get_logger
from app.core.storage.image_type import detect_image_ext

logger = get_logger("local_storage")

_MAX_SIZE = 15 * 1024 * 1024  # 15 Mo à l'envoi (photos de téléphone) ; stocké bien plus léger
_ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp", "image/avif"}  # tout est converti en WebP
_MAX_PIXELS = 40_000_000       # au-delà : refusé (protection « bombe de décompression »)
MAIN_SIZE, THUMB_SIZE = 1600, 400
THUMB_SUFFIX = f"-{THUMB_SIZE}.webp"


def optimize_image(content: bytes) -> tuple[bytes, bytes]:
    """Photo principale (1600 px) et miniature (400 px) en WebP, sans métadonnées."""
    Image.MAX_IMAGE_PIXELS = _MAX_PIXELS
    try:
        with Image.open(io.BytesIO(content)) as img:
            img = ImageOps.exif_transpose(img)          # photo de téléphone tenue de côté
            has_alpha = img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info)
            img = img.convert("RGBA" if has_alpha else "RGB")
            out = []
            for size, quality in ((MAIN_SIZE, 82), (THUMB_SIZE, 75)):
                copy = img.copy()
                copy.thumbnail((size, size), Image.LANCZOS)  # ne grandit jamais une petite image
                buf = io.BytesIO()
                copy.save(buf, "WEBP", quality=quality, method=6)  # pas d'EXIF : position GPS retirée
                out.append(buf.getvalue())
            return out[0], out[1]
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError) as exc:
        logger.warning(f"Image illisible ou trop grande : {exc}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Image illisible ou trop grande (40 mégapixels maximum)",
        )


def thumbnail_url(url: str) -> str:
    """« …/abc.jpg » → « …/abc-400.webp »."""
    return re.sub(r"\.(jpe?g|png|webp)$", THUMB_SUFFIX, url, flags=re.I)


async def save_upload(file: UploadFile, product_id: str) -> str:
    """Sauvegarde le fichier localement et retourne son URL publique."""
    if file.content_type not in _ALLOWED_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Type non supporté : {file.content_type}. Acceptés : jpg, png, webp, avif",
        )

    content = await file.read()
    if len(content) > _MAX_SIZE:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Image trop lourde (max 15 Mo)",
        )

    # Extension déduite du contenu réel, jamais du nom/Content-Type client (XSS).
    if detect_image_ext(content) is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Fichier invalide : seules les images jpg, png, webp, avif sont acceptées",
        )
    main, thumb = await asyncio.to_thread(optimize_image, content)   # calcul lourd hors de la boucle
    name = str(uuid_lib.uuid4())

    dir_path = Path(settings.UPLOAD_DIR) / "products" / product_id
    dir_path.mkdir(parents=True, exist_ok=True)

    (dir_path / f"{name}.webp").write_bytes(main)
    (dir_path / f"{name}{THUMB_SUFFIX}").write_bytes(thumb)
    logger.info(f"Image sauvegardée : {dir_path / name}.webp ({len(content)} → {len(main)} octets)")

    return f"/uploads/products/{product_id}/{name}.webp"


def delete_file(url: str) -> None:
    """Supprime le fichier local correspondant à l'URL. Silencieux si absent."""
    try:
        # Supporte les chemins relatifs (/uploads/...) et les anciennes URLs absolues
        if url.startswith("/uploads/"):
            rel = url[len("/uploads/"):]
        else:
            prefix = f"{settings.REACT_APP_CATALOG_URL.rstrip('/')}/uploads/"
            if not url.startswith(prefix):
                return
            rel = url[len(prefix):]
        path = Path(settings.UPLOAD_DIR) / rel
        for target in (path, Path(thumbnail_url(str(path)))):   # photo + miniature
            if target.exists():
                target.unlink()
                logger.info(f"Image supprimée : {target}")
    except Exception as e:
        logger.warning(f"Impossible de supprimer le fichier url={url}: {e}")
