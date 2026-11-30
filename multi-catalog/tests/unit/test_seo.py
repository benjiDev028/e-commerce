"""SEO : adresses lisibles, balises injectées dans la page, échappement, sitemap."""
import json
import re
import uuid
from datetime import datetime, timezone

import pytest

from app.services import seo_service as seo
from app.services.seo_service import SeoPage, SeoService

PID = uuid.UUID("9f171b9b-c607-49dc-bdba-06901dffdd6e")
INDEX = ('<!doctype html><html lang="fr"><head><meta charset="utf-8"/>'
         '<meta name="description" content="Défaut"/><title>Zariha</title></head>'
         '<body><div id="root"></div><script src="/static/js/main.js"></script></body></html>')


def _svc():
    svc = SeoService.__new__(SeoService)
    svc.site = "https://zariha.cd"
    return svc


# ─── Adresses (mêmes règles que multi-www/src/utils/toSlug.js) ───────────────

@pytest.mark.parametrize("name, slug", [
    ("Électronique", "electronique"), ("Mode & Sport", "mode-sport"),
    ("Produits locaux (fufu, chikwangue…)", "produits-locaux-fufu-chikwangue"), ("  Robes longues ", "robes-longues"),
])
def test_to_slug(name, slug):
    assert seo.to_slug(name) == slug


def test_shop_and_product_paths():
    assert seo.shop_path(12, "Mama  -  Sarah") == "/shops/12-mama-sarah"
    assert seo.shop_path(12, "") == "/shops/12"
    assert seo.product_path(12, "Mama Sarah", PID, "Robe wax longue") == f"/shops/12-mama-sarah/robe-wax-longue-{PID}"


def test_parse_segments():
    assert seo.parse_shop_id("12-mama-sarah") == 12 and seo.parse_shop_id("mama-sarah") is None
    assert seo.parse_product_id(f"robe-wax-{PID}") == PID and seo.parse_product_id(str(PID)) == PID
    assert seo.parse_product_id("robe-wax") is None


# ─── Injection dans index.html ───────────────────────────────────────────────

def test_inject_replaces_title_description_and_fills_root():
    page = SeoPage(title="Robe — Zariha", description="Belle robe", path="/shops/12-x/robe-1",
                   image="https://zariha.cd/uploads/r.jpg", json_ld=[{"@type": "Product", "name": "Robe"}],
                   body="<h1>Robe</h1>")
    out = _svc().inject(INDEX, page)
    assert out.count("<title>") == 1 and "<title>Robe — Zariha</title>" in out
    assert out.count('name="description"') == 1 and 'content="Belle robe"' in out
    assert '<link rel="canonical" href="https://zariha.cd/shops/12-x/robe-1"/>' in out
    assert '<meta property="og:image" content="https://zariha.cd/uploads/r.jpg"/>' in out
    assert '<div id="root"><h1>Robe</h1></div>' in out
    assert 'content="index, follow"' in out


def test_inject_noindex_has_no_canonical():
    out = _svc().inject(INDEX, SeoPage(title="Introuvable", path="/x", noindex=True, status=404))
    assert 'content="noindex, nofollow"' in out and "canonical" not in out and "og:url" not in out


INDEX_WITH_GENERIC_PREVIEW = INDEX.replace("</head>", (
    '<!-- Aperçu des liens partagés (WhatsApp, Facebook, X) : les robots ne lisent pas le JavaScript -->'
    '<meta property="og:title" content="Zariha — générique" />'
    '<meta property="og:image" content="https://zariha.cd/og-image.png" />'
    '<meta property="og:url" content="https://zariha.cd/" />'
    '<meta name="twitter:title" content="Zariha — générique" /></head>'))


def test_inject_replaces_generic_preview_of_index():
    """Bug : WhatsApp lisait l'aperçu générique de index.html, placé avant celui du produit."""
    page = SeoPage(title="Robe — Zariha", description="Belle robe", path="/shops/12-x/robe-1",
                   image="https://zariha.cd/og/uploads/products/1/a.jpg")
    out = _svc().inject(INDEX_WITH_GENERIC_PREVIEW, page)
    assert "générique" not in out and "Aperçu des liens" not in out
    assert out.count('property="og:title"') == 1 and out.count('property="og:image"') == 1
    assert out.count('property="og:url"') == 1 and 'content="https://zariha.cd/shops/12-x/robe-1"' in out
    assert '<meta name="twitter:image" content="https://zariha.cd/og/uploads/products/1/a.jpg"/>' in out
    assert '<meta property="og:image:width" content="1200"/>' in out


def test_inject_without_image_uses_default_preview():
    out = _svc().inject(INDEX, SeoPage(title="Catégories — Zariha", path="/categories"))
    assert '<meta property="og:image" content="https://zariha.cd/og-image.png"/>' in out


def test_qa_noindex_keeps_og_url_but_no_canonical(monkeypatch):
    monkeypatch.setattr(seo.settings, "SEO_INDEXABLE", False)
    out = _svc().inject(INDEX, SeoPage(title="Robe", path="/shops/1-x/robe-1"))
    assert "canonical" not in out and 'content="noindex, nofollow"' in out
    assert '<meta property="og:url" content="https://zariha.cd/shops/1-x/robe-1"/>' in out


def test_share_image_converts_our_photos_to_jpeg_preview():
    svc = _svc()
    assert svc.share_image("/uploads/products/9f/abc.webp") == "https://zariha.cd/og/uploads/products/9f/abc.jpg"
    assert svc.share_image("http://localhost:9002/uploads/products/9f/abc.webp") == \
        "https://zariha.cd/og/uploads/products/9f/abc.jpg"
    assert svc.share_image("/uploads/tenants/3/banner/b.png") == "https://zariha.cd/og/uploads/tenants/3/banner/b.jpg"
    assert svc.share_image("https://cdn.example.com/a.webp") == "https://cdn.example.com/a.webp"
    assert svc.share_image(None) is None


def test_vendor_text_cannot_break_out():
    evil = 'Robe "wax" </script><script>alert(1)</script>'
    page = SeoPage(title=evil, description=evil, path="/p", json_ld=[{"@type": "Product", "name": evil}])
    out = _svc().inject(INDEX, page)
    assert "<script>alert" not in out
    ld = re.search(r'<script type="application/ld\+json">(.*?)</script>', out).group(1)
    assert json.loads(ld)["name"] == evil          # JSON-LD intact, sans « </script> » brut


def test_image_urls_made_absolute():
    svc = _svc()
    assert svc.image_url("/uploads/a.jpg") == "https://zariha.cd/uploads/a.jpg"
    assert svc.image_url("http://localhost:9002/uploads/a.jpg") == "https://zariha.cd/uploads/a.jpg"
    assert svc.image_url("https://cdn.example.com/a.jpg") == "https://cdn.example.com/a.jpg"
    assert svc.image_url(None) is None


# ─── Pages inconnues ─────────────────────────────────────────────────────────

@pytest.mark.asyncio
@pytest.mark.parametrize("path", ["/shops/12/robe-sans-uuid", "/shops/a/b/c", "/categories/a/b", "/autre"])
async def test_unknown_paths_are_404_noindex(path):
    page = await _svc().page_for(path)
    assert page.status == 404 and page.noindex


# ─── Sitemap & robots ────────────────────────────────────────────────────────

def test_urlset_escapes_and_dates():
    xml = _svc()._urlset([("/shops/1-a&b", datetime(2026, 10, 8, 12, tzinfo=timezone.utc)), ("/", None)])
    assert "<loc>https://zariha.cd/shops/1-a&amp;b</loc><lastmod>2026-10-08</lastmod>" in xml
    assert "<url><loc>https://zariha.cd/</loc></url>" in xml


@pytest.mark.asyncio
async def test_robots_blocks_private_pages_and_points_to_sitemap():
    txt = await _svc().robots_txt()
    for private in ("/account", "/checkout", "/cart", "/dashboard", "/admin", "/search"):
        assert f"Disallow: {private}\n" in txt
    assert "Sitemap: https://zariha.cd/sitemap.xml" in txt


@pytest.mark.asyncio
@pytest.mark.parametrize("name", ["sitemap-products-0.xml", "sitemap-autre.xml", "sitemap-products-x.xml"])
async def test_unknown_sitemap_files(name):
    assert await _svc()._build_sitemap(name) is None


# ─── Cache ───────────────────────────────────────────────────────────────────

def test_page_survives_cache_roundtrip():
    from dataclasses import asdict
    page = SeoPage(title="Robe", path="/p", og_extra=[("product:price:amount", "25.00")],
                   json_ld=[{"@type": "Product"}], body="<h1>Robe</h1>")
    back = SeoPage(**json.loads(json.dumps(asdict(page))))
    assert _svc().inject(INDEX, back) == _svc().inject(INDEX, page)


@pytest.mark.asyncio
async def test_index_revalidated_after_frontend_deploy(monkeypatch):
    import httpx
    versions = {"etag": '"v1"', "html": INDEX}

    def handler(request):
        if request.headers.get("if-none-match") == versions["etag"]:
            return httpx.Response(304)
        return httpx.Response(200, text=versions["html"], headers={"etag": versions["etag"]})

    monkeypatch.setattr(seo, "_http", httpx.AsyncClient(transport=httpx.MockTransport(handler)))
    monkeypatch.setattr(seo, "_index_cache", None)
    svc = _svc()
    assert await svc._index_html() == INDEX
    assert await svc._index_html() == INDEX                      # 304 : copie gardée
    versions.update(etag='"v2"', html=INDEX.replace("main.js", "main.v2.js"))
    assert "main.v2.js" in await svc._index_html()               # nouveau déploiement vu aussitôt


# ─── Environnement de test (QA) ──────────────────────────────────────────────

@pytest.mark.asyncio
async def test_qa_is_never_indexed(monkeypatch):
    monkeypatch.setattr(seo.settings, "SEO_INDEXABLE", False)
    assert await _svc().robots_txt() == "User-agent: *\nDisallow: /\n"
    out = _svc().inject(INDEX, SeoPage(title="Robe", path="/p"))
    assert 'content="noindex, nofollow"' in out and "canonical" not in out


def test_category_texts_target_local_searches():
    from app.services.seo_service import CATEGORY_INTROS, DEFAULT_DESCRIPTION, DEFAULT_TITLE, \
        category_description, category_title, to_slug
    assert "Kinshasa" in DEFAULT_TITLE and len(DEFAULT_TITLE) <= 60 and len(DEFAULT_DESCRIPTION) <= 160
    assert category_title("Mode", None) == "Mode en ligne à Kinshasa et en RDC"
    assert category_title("Perruques", "Cheveux") == "Perruques (Cheveux) en ligne à Kinshasa"
    assert len(category_description("Chapeaux, casquettes et foulards")) <= 160
    # Les 6 catégories principales ont leur présentation (même slug que le front)
    assert all(to_slug(n) in CATEGORY_INTROS for n in ("Alimentation", "Beauté", "Electronique", "Maison", "Mode", "Sport"))
