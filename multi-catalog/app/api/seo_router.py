"""SEO — pages publiques pré-remplies, sitemap et robots.txt (appelés par nginx)."""
from fastapi import APIRouter, Depends, Header, HTTPException, Query
from fastapi.responses import HTMLResponse, PlainTextResponse, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.logging import get_logger
from app.db.database import get_db
from app.services.og_image import OgImageNotFound, og_image
from app.services.seo_service import SeoService

logger = get_logger("seo_router")

router = APIRouter(prefix="/seo", tags=["seo"])

# Comme index.html : jamais gardé en cache (nouveaux fichiers JS à chaque déploiement)
_NO_CACHE = {"Cache-Control": "no-cache"}


@router.get("/render", response_class=HTMLResponse, include_in_schema=False)
async def render_page(
    path: str | None = Query(None, max_length=2048),
    x_original_uri: str | None = Header(None),
    db: AsyncSession = Depends(get_db),
):
    """Page publique demandée (nginx transmet l'adresse d'origine dans X-Original-URI)."""
    target = x_original_uri or path or "/"
    if not target.startswith("/"):
        raise HTTPException(status_code=400, detail="Chemin de fichier invalide.")
    try:
        body, status_code = await SeoService(db).render(target)
    except Exception as exc:
        # nginx sert alors la page normale : le site ne dépend jamais du SEO
        logger.error(f"seo_render_failed path={target[:200]} error={exc}")
        raise HTTPException(status_code=503, detail="SEO render unavailable")
    return HTMLResponse(body, status_code=status_code, headers=_NO_CACHE)


@router.get("/og/{path:path}", include_in_schema=False)
async def share_image(path: str):
    """Image d'aperçu des liens partagés (JPEG 1200×630) — nginx sert /og/… ici."""
    try:
        jpeg = await og_image(path)
    except OgImageNotFound:
        raise HTTPException(status_code=404)
    # Source au nom unique, jamais modifiée → cache long
    return Response(jpeg, media_type="image/jpeg", headers={"Cache-Control": "public, max-age=31536000, immutable"})


@router.get("/robots.txt", response_class=PlainTextResponse, include_in_schema=False)
async def robots(db: AsyncSession = Depends(get_db)):
    return PlainTextResponse(await SeoService(db).robots_txt())


@router.get("/{name}", include_in_schema=False)
async def sitemap(name: str, db: AsyncSession = Depends(get_db)):
    if not name.startswith("sitemap") or not name.endswith(".xml"):
        raise HTTPException(status_code=404)
    xml = await SeoService(db).sitemap(name)
    if xml is None:
        raise HTTPException(status_code=404)
    return Response(xml, media_type="application/xml", headers={"Cache-Control": "public, max-age=3600"})
