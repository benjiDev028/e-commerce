"""Images d'aperçu des liens partagés (WhatsApp, iMessage, Facebook…).

Nos photos sont en WebP, que WhatsApp n'affiche pas toujours dans un aperçu.
/og/uploads/<…>/<nom>.jpg renvoie la même photo en JPEG 1200×630 : la photo
entière (jamais rognée) centrée sur un fond flou tiré d'elle-même.

Les noms de fichiers source sont uniques et jamais modifiés : le JPEG est
généré une fois puis gardé sur disque (dossier og-cache/ des uploads).
"""
import asyncio
import hashlib
import io
import re
from pathlib import Path

import httpx
from PIL import Image, ImageFilter, ImageOps, UnidentifiedImageError

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger("og_image")

OG_SIZE = (1200, 630)
_MAX_PIXELS = 40_000_000
_SOURCE_EXTS = (".webp", ".jpg", ".jpeg", ".png")
# uploads/products/<id>/<nom>.jpg  ou  uploads/tenants/<id>/<dossier>/<nom>.jpg
_VALID = re.compile(r"^uploads/(products|tenants)/[A-Za-z0-9_-]+(?:/[A-Za-z0-9_-]+)*\.jpg$")


class OgImageNotFound(Exception):
    pass


def _cache_dir() -> Path:
    return Path(settings.UPLOAD_DIR) / "og-cache"


def render_card(content: bytes) -> bytes:
    """Photo entière centrée sur un fond flou d'elle-même, JPEG 1200×630."""
    Image.MAX_IMAGE_PIXELS = _MAX_PIXELS
    with Image.open(io.BytesIO(content)) as src:
        img = ImageOps.exif_transpose(src).convert("RGB")
    w, h = OG_SIZE
    background = ImageOps.fit(img, OG_SIZE, Image.LANCZOS).filter(ImageFilter.GaussianBlur(40))
    background = Image.blend(background, Image.new("RGB", OG_SIZE, (255, 255, 255)), 0.35)
    photo = img.copy()
    photo.thumbnail((w, h), Image.LANCZOS)
    background.paste(photo, ((w - photo.width) // 2, (h - photo.height) // 2))
    out = io.BytesIO()
    background.save(out, "JPEG", quality=85, optimize=True, progressive=True)
    return out.getvalue()


async def _source_bytes(kind: str, base: str) -> bytes:
    """Photo d'origine : produits sur le disque du catalogue, boutiques chez tenant."""
    if kind == "products":
        root = Path(settings.UPLOAD_DIR).resolve()
        for ext in _SOURCE_EXTS:
            f = (root / (base.removeprefix("uploads/") + ext)).resolve()
            if f.is_relative_to(root) and f.is_file():
                return await asyncio.to_thread(f.read_bytes)
        raise OgImageNotFound(base)
    async with httpx.AsyncClient(timeout=5.0) as client:
        for ext in _SOURCE_EXTS:
            resp = await client.get(f"{settings.TENANT_SERVICE_URL}/{base}{ext}")
            if resp.status_code == 200:
                return resp.content
    raise OgImageNotFound(base)


async def og_image(path: str) -> bytes:
    """JPEG d'aperçu pour « uploads/…/<nom>.jpg » ; OgImageNotFound si invalide ou absent."""
    match = _VALID.match(path)
    if not match or ".." in path:
        raise OgImageNotFound(path)
    cached = _cache_dir() / (hashlib.sha256(path.encode()).hexdigest() + ".jpg")
    if cached.is_file():
        return await asyncio.to_thread(cached.read_bytes)

    content = await _source_bytes(match.group(1), path[: -len(".jpg")])
    try:
        jpeg = await asyncio.to_thread(render_card, content)
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError) as exc:
        logger.warning(f"og_image source illisible path={path} error={exc}")
        raise OgImageNotFound(path) from exc
    try:
        cached.parent.mkdir(parents=True, exist_ok=True)
        tmp = cached.with_suffix(".tmp")
        await asyncio.to_thread(tmp.write_bytes, jpeg)
        tmp.replace(cached)
    except OSError as exc:            # disque plein / lecture seule : on sert quand même
        logger.warning(f"og_image cache non écrit path={path} error={exc}")
    return jpeg
