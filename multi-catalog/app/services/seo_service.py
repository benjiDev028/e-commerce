"""SEO : pages publiques prêtes pour Google, WhatsApp et Facebook, sitemap et robots.txt.

nginx envoie ici les adresses publiques (accueil, catégories, boutiques, produits).
On renvoie la page du frontend (index.html) avec, déjà remplis : titre, description,
adresse canonique, aperçu de partage (Open Graph), données structurées schema.org
et un contenu lisible dans #root — que React remplace dès le chargement.

Les adresses suivent les mêmes règles que le frontend (utils/toSlug.js) :
  boutique  /shops/12-mama-sarah
  produit   /shops/12-mama-sarah/robe-wax-longue-<uuid>
  catégorie /categories/robes-longues
"""
import html
import json
import math
import re
import unicodedata
import uuid
from dataclasses import asdict, dataclass, field
from datetime import datetime
from decimal import Decimal

import httpx
from fastapi import HTTPException

from app.core.cache import get_redis
from app.core.clients.tenant_client import list_public_tenants
from app.core.config import settings
from app.core.logging import get_logger
from app.repositories.category_repository import CategoryRepository
from app.repositories.product_repository import ProductRepository
from app.services.product_service import ProductService

logger = get_logger("seo_service")

SITE_NAME = "Zariha"
# Textes visés par la recherche Google (achat en ligne à Kinshasa / en RDC).
# ⚠️ Identiques côté front : multi-www/src/constants/seoTexts.js
DEFAULT_TITLE = "Zariha — Achat en ligne à Kinshasa et en RDC"
DEFAULT_DESCRIPTION = (
    "Achetez en ligne à Kinshasa et en RDC : mode, beauté, électronique, maison… "
    "auprès de boutiques congolaises. Paiement Mobile Money ou carte."
)
# Présentation des catégories principales (texte visible de la page catégorie)
CATEGORY_INTROS = {
    "alimentation": "Épicerie, boissons, produits frais et produits locaux comme le fufu ou la chikwangue : "
                    "faites vos courses en ligne auprès des commerçants de Kinshasa et de RDC.",
    "beaute": "Soins du visage et du corps, maquillage, parfums, mèches et perruques : les produits de beauté "
              "des boutiques de Kinshasa et de RDC, à commander en ligne.",
    "electronique": "Téléphones, tablettes, ordinateurs, TV, accessoires et énergie solaire : l'électronique "
                    "des boutiques de Kinshasa et de RDC, à commander en ligne.",
    "maison": "Cuisine, vaisselle, décoration et équipement : tout pour la maison, vendu par des boutiques "
              "de Kinshasa et de RDC.",
    "mode": "Vêtements, pagne et wax, chaussures et accessoires pour femme, homme et enfant : la mode des "
            "créateurs et boutiques de Kinshasa et de RDC.",
    "sport": "Vêtements, chaussures et équipements de sport, vendus par des boutiques de Kinshasa et de RDC.",
}


def category_title(name: str, parent: str | None) -> str:
    return f"{name} ({parent}) en ligne à Kinshasa" if parent else f"{name} en ligne à Kinshasa et en RDC"


def category_description(name: str) -> str:
    return (f"{name} : achetez en ligne auprès de boutiques de Kinshasa et de RDC sur Zariha. "
            "Paiement Mobile Money ou carte, livraison à domicile.")


LIST_LIMIT = 24                 # produits listés dans le contenu d'une catégorie / boutique
SITEMAP_PAGE_SIZE = 5000        # produits par fichier sitemap
SITEMAP_CACHE_TTL = 3600
PAGE_CACHE_TTL = 60             # données d'une page publique (prix, stock à jour en 1 min)

# Balises d'aperçu déjà présentes dans index.html (aperçu générique de l'accueil) :
# retirées avant d'ajouter celles de la page, sinon WhatsApp/Facebook lisent les
# premières trouvées et affichent l'aperçu générique pour un produit.
_GENERIC_HEAD_TAGS = re.compile(
    r'\s*<meta\s+(?:property|name)="(?:og:[^"]*|twitter:[^"]*|robots)"[^>]*>'
    r'|\s*<link\s+rel="canonical"[^>]*>'
    r'|\s*<!--\s*Aperçu des liens partagés.*?-->',
    re.S,
)
OG_IMAGE_SIZE = (1200, 630)     # format d'aperçu WhatsApp / Facebook / iMessage
DEFAULT_OG_IMAGE = "/og-image.png"

_UUID_AT_END = re.compile(r"([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$", re.I)
# index.html du frontend : revalidé à chaque rendu (304 si inchangé), pour ne jamais
# servir après un déploiement une page qui pointe vers d'anciens fichiers JS.
_index_cache: tuple[str, str] | None = None     # (etag, html)
_http: httpx.AsyncClient | None = None


# ─── Adresses (identiques à multi-www/src/utils/toSlug.js) ───────────────────

def to_slug(name: str | None) -> str:
    """« Électronique » → « electronique », « Mode & Sport » → « mode-sport »."""
    text = unicodedata.normalize("NFD", (name or "").lower())
    text = "".join(c for c in text if not 0x300 <= ord(c) <= 0x36F)
    text = re.sub(r"[^a-z0-9\s-]", "", text).strip()
    return re.sub(r"\s+", "-", text)


def url_slug(text: str | None, max_len: int = 80) -> str:
    return re.sub(r"-+", "-", to_slug(text))[:max_len].strip("-")


def shop_segment(shop_id: int, name: str | None) -> str:
    slug = url_slug(name)
    return f"{shop_id}-{slug}" if slug else str(shop_id)


def product_segment(product_id, title: str | None) -> str:
    slug = url_slug(title)
    return f"{slug}-{product_id}" if slug else str(product_id)


def shop_path(shop_id: int, name: str | None) -> str:
    return f"/shops/{shop_segment(shop_id, name)}"


def product_path(tenant_id: int, tenant_name: str | None, product_id, title: str | None) -> str:
    return f"{shop_path(tenant_id, tenant_name)}/{product_segment(product_id, title)}"


def parse_shop_id(segment: str) -> int | None:
    m = re.match(r"^\d+", segment or "")
    return int(m.group(0)) if m else None


def parse_product_id(segment: str) -> uuid.UUID | None:
    m = _UUID_AT_END.search(segment or "")
    return uuid.UUID(m.group(1)) if m else None


# ─── Page ────────────────────────────────────────────────────────────────────

@dataclass
class SeoPage:
    title: str = DEFAULT_TITLE                  # titre complet (avec « — Zariha »)
    description: str = DEFAULT_DESCRIPTION
    path: str | None = None                     # adresse canonique ; None si noindex
    status: int = 200
    noindex: bool = False
    image: str | None = None
    og_type: str = "website"
    og_extra: list[tuple[str, str]] = field(default_factory=list)
    json_ld: list[dict] = field(default_factory=list)
    body: str = ""                              # HTML déjà échappé


def _clip(text: str | None, max_len: int) -> str:
    t = re.sub(r"\s+", " ", text or "").strip()
    return t if len(t) <= max_len else t[: max_len - 1].rstrip() + "…"


def _page_title(title: str) -> str:
    return f"{_clip(title, 70)} — {SITE_NAME}"


def _e(text) -> str:
    return html.escape(str(text if text is not None else ""), quote=True)


def _json_ld(data: dict) -> str:
    # Pas de « </script> » possible dans un texte vendeur
    raw = json.dumps(data, ensure_ascii=False, default=str)
    return raw.replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")


def _price(value) -> str:
    return f"{Decimal(str(value)):.2f}"


def _currency(value) -> str:
    return str(getattr(value, "value", value))


def _not_found() -> SeoPage:
    return SeoPage(title=_page_title("Page introuvable"), status=404, noindex=True)


class SeoService:
    def __init__(self, db):
        self.products = ProductService(db)
        self.product_repo = ProductRepository(db)
        self.categories = CategoryRepository(db)
        self.site = settings.PUBLIC_SITE_URL.rstrip("/")

    def url(self, path: str) -> str:
        return f"{self.site}{path}"

    def image_url(self, url: str | None) -> str | None:
        if not url:
            return None
        if url.startswith("/"):
            return self.url(url)
        return re.sub(r"^https?://localhost(:\d+)?", self.site, url)

    def share_image(self, url: str | None) -> str | None:
        """Image d'aperçu des liens partagés : nos photos (WebP, que WhatsApp
        n'affiche pas toujours) passent par /og/…jpg, une version JPEG 1200×630
        générée par le catalogue. Une image externe (CDN) est gardée telle quelle."""
        if not url:
            return None
        local = re.match(r"^(?:https?://localhost(?::\d+)?|" + re.escape(self.site) + r")?(/uploads/[^?#]+)$", url)
        if not local:
            return self.image_url(url)
        base = re.sub(r"\.[A-Za-z0-9]+$", "", local.group(1))
        return self.url(f"/og{base}.jpg")

    # ── Rendu ────────────────────────────────────────────────────────────────

    async def render(self, path: str) -> tuple[str, int]:
        page = await self._cached_page(path)
        return self.inject(await self._index_html(), page), page.status

    async def _cached_page(self, path: str) -> SeoPage:
        """Données de la page, gardées 1 min dans Redis : les pages les plus vues
        (accueil, catégories) ne refont pas leurs requêtes à chaque visiteur."""
        redis = await get_redis()
        key = f"seo:page:{path.split('?')[0][:300]}"
        if redis and (cached := await redis.get(key)):
            return SeoPage(**json.loads(cached))
        page = await self.page_for(path)
        if redis:
            await redis.set(key, json.dumps(asdict(page), default=str), ex=PAGE_CACHE_TTL)
        return page

    async def page_for(self, path: str) -> SeoPage:
        parts = [p for p in path.split("?")[0].split("/") if p]
        try:
            if not parts:
                return await self._home()
            if parts[0] == "categories":
                if len(parts) == 1:
                    return await self._all_categories()
                if len(parts) == 2:
                    return await self._category(parts[1])
            if parts[0] == "shops":
                if len(parts) == 1:
                    return await self._all_shops()
                if len(parts) == 2:
                    return await self._shop(parts[1])
                if len(parts) == 3:
                    return await self._product(parts[2])
        except HTTPException as exc:
            if exc.status_code == 404:
                return _not_found()
            raise
        return _not_found()

    def inject(self, index_html: str, page: SeoPage) -> str:
        if not settings.SEO_INDEXABLE:
            page = SeoPage(**{**page.__dict__, "noindex": True})
        image = page.image or self.url(DEFAULT_OG_IMAGE)
        head = [
            f'<meta name="robots" content="{"noindex, nofollow" if page.noindex else "index, follow"}"/>',
            f'<meta property="og:site_name" content="{SITE_NAME}"/>',
            f'<meta property="og:locale" content="fr_FR"/>',
            f'<meta property="og:type" content="{_e(page.og_type)}"/>',
            f'<meta property="og:title" content="{_e(page.title)}"/>',
            f'<meta property="og:description" content="{_e(page.description)}"/>',
            f'<meta property="og:image" content="{_e(image)}"/>',
            f'<meta property="og:image:alt" content="{_e(page.title)}"/>',
            '<meta name="twitter:card" content="summary_large_image"/>',
            f'<meta name="twitter:title" content="{_e(page.title)}"/>',
            f'<meta name="twitter:description" content="{_e(page.description)}"/>',
            f'<meta name="twitter:image" content="{_e(image)}"/>',
        ]
        if image.endswith(".jpg") or image.endswith(DEFAULT_OG_IMAGE):
            # Taille connue : l'aperçu s'affiche dès le premier partage
            head += [f'<meta property="og:image:width" content="{OG_IMAGE_SIZE[0]}"/>',
                     f'<meta property="og:image:height" content="{OG_IMAGE_SIZE[1]}"/>']
        if page.path and page.status == 200:
            # og:url même en QA (noindex) : l'aperçu pointe vers la bonne page
            head.append(f'<meta property="og:url" content="{_e(self.url(page.path))}"/>')
            if not page.noindex:
                head.append(f'<link rel="canonical" href="{_e(self.url(page.path))}"/>')
        head += [f'<meta property="{_e(k)}" content="{_e(v)}"/>' for k, v in page.og_extra]
        head += [f'<script type="application/ld+json">{_json_ld(d)}</script>' for d in page.json_ld]

        index_html = _GENERIC_HEAD_TAGS.sub("", index_html)
        out = re.sub(r"<title>.*?</title>", lambda _: f"<title>{_e(page.title)}</title>", index_html, count=1, flags=re.S)
        out = re.sub(r'<meta\s+name="description"[^>]*>',
                     lambda _: f'<meta name="description" content="{_e(page.description)}"/>', out, count=1)
        out = out.replace("</head>", "".join(head) + "</head>", 1)
        return out.replace('<div id="root"></div>', f'<div id="root">{page.body}</div>', 1)

    async def _index_html(self) -> str:
        global _index_cache, _http
        if _http is None:
            _http = httpx.AsyncClient(timeout=3.0)          # connexion gardée ouverte
        headers = {"If-None-Match": _index_cache[0]} if _index_cache else {}
        resp = await _http.get(settings.WWW_INDEX_URL, headers=headers)
        if resp.status_code == 304 and _index_cache:
            return _index_cache[1]
        resp.raise_for_status()
        _index_cache = (resp.headers.get("etag", ""), resp.text)
        return resp.text

    # ── Données communes ─────────────────────────────────────────────────────

    async def _category_chain(self) -> tuple[list, dict]:
        cats = await self.categories.get_all_active()
        return cats, {c.id: c for c in cats}

    @staticmethod
    def _ancestors(cat, by_id: dict) -> list:
        chain, cur, guard = [], cat, 0
        while cur is not None and guard < 10:
            chain.insert(0, cur)
            cur, guard = by_id.get(cur.parent_id), guard + 1
        return chain

    def _breadcrumb(self, items: list[tuple[str, str]]) -> dict:
        return {
            "@context": "https://schema.org", "@type": "BreadcrumbList",
            "itemListElement": [
                {"@type": "ListItem", "position": i + 1, "name": name, "item": self.url(path)}
                for i, (name, path) in enumerate(items)
            ],
        }

    def _product_list_html(self, products) -> str:
        if not products:
            return ""
        items = "".join(
            f'<li><a href="{_e(product_path(p.tenant_id, p.tenant_name, p.id, p.title))}">{_e(p.title)}</a>'
            f" — {_e(_price(p.client_price))} {_e(_currency(p.currency))} · {_e(p.tenant_name)}</li>"
            for p in products
        )
        return f"<ul>{items}</ul>"

    def _item_list(self, products) -> dict:
        return {
            "@context": "https://schema.org", "@type": "ItemList",
            "itemListElement": [
                {"@type": "ListItem", "position": i + 1,
                 "url": self.url(product_path(p.tenant_id, p.tenant_name, p.id, p.title))}
                for i, p in enumerate(products)
            ],
        }

    async def _latest(self, **filters):
        res = await self.products.get_products(
            tenant_id=filters.get("tenant_id"), category_id=filters.get("category_id"), q=None,
            min_price=None, max_price=None, currency=None, sort="newest", page=1, limit=LIST_LIMIT,
        )
        return res.data, res.total

    # ── Pages ────────────────────────────────────────────────────────────────

    async def _home(self) -> SeoPage:
        cats, _ = await self._category_chain()
        roots = [c for c in cats if c.parent_id is None]
        products, _ = await self._latest()
        body = (
            f"<h1>{_e(DEFAULT_TITLE)}</h1><p>{_e(DEFAULT_DESCRIPTION)}</p>"
            + "<nav><ul>" + "".join(f'<li><a href="/categories/{_e(to_slug(c.name))}">{_e(c.name)}</a></li>' for c in roots)
            + '<li><a href="/shops">Toutes les boutiques</a></li></ul></nav>'
            + self._product_list_html(products)
        )
        return SeoPage(
            path="/", body=body,
            json_ld=[
                {"@context": "https://schema.org", "@type": "WebSite", "name": SITE_NAME, "url": self.url("/"),
                 "potentialAction": {"@type": "SearchAction",
                                     "target": self.url("/search?q={search_term_string}"),
                                     "query-input": "required name=search_term_string"}},
                {"@context": "https://schema.org", "@type": "Organization", "name": SITE_NAME, "url": self.url("/"),
                 "logo": self.url("/logo512.png")},
            ],
        )

    async def _all_categories(self) -> SeoPage:
        cats, by_id = await self._category_chain()
        lines = "".join(
            f'<li><a href="/categories/{_e(to_slug(c.name))}">'
            f'{_e(" › ".join(a.name for a in self._ancestors(c, by_id)))}</a></li>'
            for c in sorted(cats, key=lambda c: [a.name for a in self._ancestors(c, by_id)])
        )
        return SeoPage(
            title=_page_title("Toutes les catégories"),
            description="Mode, beauté, électronique, maison, alimentation, sport : toutes les catégories "
                        "des boutiques de Kinshasa et de RDC, à commander en ligne sur Zariha.",
            path="/categories", body=f"<h1>Toutes les catégories</h1><ul>{lines}</ul>",
        )

    async def _category(self, slug: str) -> SeoPage:
        cats, by_id = await self._category_chain()
        cat = next((c for c in cats if to_slug(c.name) == slug), None)
        if cat is None:
            return _not_found()
        chain = self._ancestors(cat, by_id)
        parent = chain[-2] if len(chain) > 1 else None
        children = [c for c in cats if c.parent_id == cat.id]
        products, total = await self._latest(category_id=cat.id)
        path = f"/categories/{to_slug(cat.name)}"
        crumbs = [("Accueil", "/")] + [(c.name, f"/categories/{to_slug(c.name)}") for c in chain]
        body = (
            "<nav>" + " › ".join(f'<a href="{_e(p)}">{_e(n)}</a>' for n, p in crumbs) + "</nav>"
            + f"<h1>{_e(cat.name)}</h1>"
            + (f"<p>{_e(CATEGORY_INTROS[to_slug(cat.name)])}</p>" if to_slug(cat.name) in CATEGORY_INTROS else "")
            + f"<p>{total} article{'s' if total > 1 else ''}</p>"
            + ("<ul>" + "".join(f'<li><a href="/categories/{_e(to_slug(c.name))}">{_e(c.name)}</a></li>' for c in children) + "</ul>" if children else "")
            + self._product_list_html(products)
        )
        return SeoPage(
            title=_page_title(category_title(cat.name, parent.name if parent else None)),
            description=_clip(category_description(cat.name), 160),
            path=path, body=body,
            json_ld=[self._breadcrumb(crumbs)] + ([self._item_list(products)] if products else []),
        )

    async def _all_shops(self) -> SeoPage:
        shops = await list_public_tenants()
        lines = "".join(f'<li><a href="{_e(shop_path(s["id"], s["name"]))}">{_e(s["name"])}</a></li>' for s in shops)
        return SeoPage(
            title=_page_title("Boutiques en ligne de Kinshasa et de RDC"),
            description="Toutes les boutiques de Zariha : créateurs, commerçants et artisans de Kinshasa et de RDC "
                        "réunis sur une seule plateforme. Paiement Mobile Money ou carte.",
            path="/shops", body=f"<h1>Les boutiques</h1><ul>{lines}</ul>",
        )

    async def _active_tenant(self, tenant_id: int) -> dict | None:
        return (await self.products._resolve_tenants([tenant_id])).get(tenant_id)

    async def _shop(self, segment: str) -> SeoPage:
        shop_id = parse_shop_id(segment)
        if shop_id is None:
            # Ancienne adresse par nom (/shops/mama-sarah)
            match = next((s for s in await list_public_tenants() if to_slug(s["name"]) == segment), None)
            shop_id = match["id"] if match else None
        tenant = await self._active_tenant(shop_id) if shop_id is not None else None
        if not tenant:
            return _not_found()
        name = tenant["name"]
        products, total = await self._latest(tenant_id=shop_id)
        description = tenant.get("description") or f"{name} : découvrez tous les articles de la boutique sur Zariha."
        logo = self.image_url(tenant.get("logo_url"))
        path = shop_path(shop_id, name)
        body = (
            f'<nav><a href="/">Accueil</a> › <a href="/shops">Boutiques</a></nav><h1>{_e(name)}</h1>'
            f"<p>{_e(description)}</p><p>{total} article{'s' if total > 1 else ''}</p>"
            + self._product_list_html(products)
        )
        org = {"@context": "https://schema.org", "@type": "Organization", "name": name, "url": self.url(path),
               "description": description}
        if logo:
            org["logo"] = logo
        return SeoPage(
            title=_page_title(name), description=_clip(description, 160), path=path, body=body,
            image=self.share_image(tenant.get("banner_url") or tenant.get("logo_url")),
            json_ld=[org, self._breadcrumb([("Accueil", "/"), ("Boutiques", "/shops"), (name, path)])]
                    + ([self._item_list(products)] if products else []),
        )

    async def _product(self, segment: str) -> SeoPage:
        product_id = parse_product_id(segment)
        if product_id is None:
            return _not_found()
        p = await self.products.get_product_detail(product_id)   # 404 si supprimé
        if str(getattr(p.status, "value", p.status)).upper() != "ACTIVE" or not await self._active_tenant(p.tenant_id):
            return _not_found()

        cats, by_id = await self._category_chain()
        chain = self._ancestors(by_id[p.category.id], by_id) if p.category.id in by_id else []
        path = product_path(p.tenant_id, p.tenant_name, p.id, p.title)
        price, currency = _price(p.client_price), _currency(p.currency)  # prix client, frais inclus
        in_stock = p.stock > 0 or any(v.stock > 0 for v in p.variants)
        images = [u for u in (self.image_url(i.url) for i in p.images) if u]
        crumbs = [("Accueil", "/")] + [(c.name, f"/categories/{to_slug(c.name)}") for c in chain] + [(p.title, path)]
        description = p.description or f"{p.title} à {price} {currency} chez {p.tenant_name}, sur Zariha."

        offer = {
            "@type": "Offer", "url": self.url(path), "price": price, "priceCurrency": currency,
            "availability": f"https://schema.org/{'InStock' if in_stock else 'OutOfStock'}",
            "itemCondition": "https://schema.org/NewCondition",
            "seller": {"@type": "Organization", "name": p.tenant_name},
        }
        product_ld = {
            "@context": "https://schema.org", "@type": "Product", "name": p.title, "sku": str(p.id),
            "description": _clip(description, 5000), "brand": {"@type": "Brand", "name": p.tenant_name},
            "offers": offer,
        }
        if images:
            product_ld["image"] = images
        if chain:
            product_ld["category"] = " > ".join(c.name for c in chain)

        body = (
            "<nav>" + " › ".join(f'<a href="{_e(u)}">{_e(n)}</a>' for n, u in crumbs[:-1]) + "</nav>"
            + f"<h1>{_e(p.title)}</h1><p>{_e(price)} {_e(currency)} · {'En stock' if in_stock else 'Épuisé'}</p>"
            + f'<p>Vendu par <a href="{_e(shop_path(p.tenant_id, p.tenant_name))}">{_e(p.tenant_name)}</a></p>'
            + (f'<img src="{_e(images[0])}" alt="{_e(p.title)}" width="600"/>' if images else "")
            + (f"<p>{_e(p.description)}</p>" if p.description else "")
        )
        return SeoPage(
            title=_page_title(f"{p.title} | {p.tenant_name}"), description=_clip(description, 160),
            path=path, image=self.share_image(p.images[0].url) if p.images else None,
            og_type="product", body=body,
            og_extra=[("product:price:amount", price), ("product:price:currency", currency),
                      ("product:availability", "in stock" if in_stock else "out of stock")],
            json_ld=[product_ld, self._breadcrumb(crumbs)],
        )

    # ── Sitemap & robots ─────────────────────────────────────────────────────

    async def robots_txt(self) -> str:
        if not settings.SEO_INDEXABLE:
            return "User-agent: *\nDisallow: /\n"
        private = ["/account", "/cart", "/checkout", "/orders", "/paiement", "/pay", "/dashboard", "/admin",
                   "/onboarding", "/auth", "/login", "/register", "/welcome", "/search"]
        return "User-agent: *\n" + "".join(f"Disallow: {p}\n" for p in private) + f"\nSitemap: {self.url('/sitemap.xml')}\n"

    async def sitemap(self, name: str) -> str | None:
        """name : « sitemap.xml », « sitemap-pages.xml », « sitemap-shops.xml » ou « sitemap-products-N.xml »."""
        redis = await get_redis()
        key = f"seo:{name}"
        if redis and (cached := await redis.get(key)):
            return cached
        xml = await self._build_sitemap(name)
        if xml and redis:
            await redis.set(key, xml, ex=SITEMAP_CACHE_TTL)
        return xml

    async def _build_sitemap(self, name: str) -> str | None:
        if name == "sitemap.xml":
            pages = max(1, math.ceil(await self.product_repo.count_active() / SITEMAP_PAGE_SIZE))
            files = ["sitemap-pages.xml", "sitemap-shops.xml"] + [f"sitemap-products-{i}.xml" for i in range(1, pages + 1)]
            entries = "".join(f"<sitemap><loc>{_e(self.url('/' + f))}</loc></sitemap>" for f in files)
            return ('<?xml version="1.0" encoding="UTF-8"?>'
                    f'<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{entries}</sitemapindex>')
        if name == "sitemap-pages.xml":
            cats = await self.categories.get_all_active()
            paths = ["/", "/categories", "/shops"] + sorted({f"/categories/{to_slug(c.name)}" for c in cats})
            return self._urlset((p, None) for p in paths)
        if name == "sitemap-shops.xml":
            return self._urlset((shop_path(s["id"], s["name"]), None) for s in await list_public_tenants())
        m = re.fullmatch(r"sitemap-products-(\d+)\.xml", name)
        if m and int(m.group(1)) >= 1:
            rows = await self.product_repo.get_sitemap_rows(
                offset=(int(m.group(1)) - 1) * SITEMAP_PAGE_SIZE, limit=SITEMAP_PAGE_SIZE)
            tenants = await self.products._resolve_tenants(list({r["tenant_id"] for r in rows}))
            return self._urlset(
                (product_path(r["tenant_id"], tenants[r["tenant_id"]]["name"], r["id"], r["title"]), r["updated_at"])
                for r in rows if r["tenant_id"] in tenants   # boutiques suspendues exclues
            )
        return None

    def _urlset(self, entries) -> str:
        def one(path, lastmod: datetime | None):
            mod = f"<lastmod>{lastmod.date().isoformat()}</lastmod>" if lastmod else ""
            return f"<url><loc>{_e(self.url(path))}</loc>{mod}</url>"
        body = "".join(one(p, m) for p, m in entries)
        return f'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{body}</urlset>'
