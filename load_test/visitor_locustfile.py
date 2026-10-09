"""
Test de charge « visiteurs réels » — navigation uniquement (aucun compte, panier ni commande).

Chaque page vue reproduit les requêtes du site :
  - la page elle-même via nginx (rendu SEO du catalogue)
  - les appels d'API du navigateur (ports des services, comme le frontend)
  - une miniature produit (servie par nginx)
Entre deux pages, le visiteur lit 5 à 15 s (navigation réelle, pas un robot).

Lancement (exemple) :
  locust -f visitor_locustfile.py --headless -u 300 -r 5 -t 6m --csv resultats
"""
import random

from locust import HttpUser, between, task

FRONT = "http://217.77.6.90:9005"
CATALOG = "http://217.77.6.90:9002"
TENANT = "http://217.77.6.90:9001"

CATEGORY_SLUGS = ["mode", "femme", "homme", "electronique", "smartphones", "beaute", "maison", "sport", "alimentation"]
SEARCHES = ["robe", "iphone", "sweater", "chaussures", "sac", "wax"]


class Visitor(HttpUser):
    host = FRONT
    wait_time = between(5, 15)

    def on_start(self):
        # Première visite : accueil (données partagées ensuite par les pages)
        self.products, self.categories = [], []
        self.home()

    def _thumb(self, products):
        imgs = [p["main_image"] for p in products if (p.get("main_image") or "").startswith("/uploads/")]
        if imgs:
            url = random.choice(imgs).rsplit(".", 1)[0] + "-400.webp"
            # Ancienne photo sans miniature : 404 (le site se replie alors sur la photo complète,
            # non téléchargée ici pour ne pas saturer la connexion de la machine de test)
            with self.client.get(url, name="[nginx] miniature", catch_response=True) as r:
                if r.status_code == 404:
                    r.success()

    def _products(self, name, **params):
        r = self.client.get(f"{CATALOG}/v1/products", params=params, name=name)
        data = r.json().get("data", []) if r.ok else []
        if data:
            self.products = data
        return data

    @task(3)
    def home(self):
        self.client.get("/", name="[page] accueil (SEO)")
        r = self.client.get(f"{CATALOG}/v1/categories", name="[api] catégories")
        if r.ok:
            self.categories = r.json()
        self._thumb(self._products("[api] produits récents", sort="newest", limit=4))

    @task(4)
    def category(self):
        slug = random.choice(CATEGORY_SLUGS)
        self.client.get(f"/categories/{slug}", name="[page] catégorie (SEO)")
        cat = next((c for c in self.categories if c["name"].lower().startswith(slug[:4])), None)
        if not cat:
            return
        # Comme le site : la catégorie + une requête par sous-catégorie directe
        ids = [cat["id"]] + [c["id"] for c in self.categories if c.get("parent_id") == cat["id"]]
        found = []
        for cid in ids:
            found += self._products("[api] produits d'une catégorie", category_id=cid, limit=60, status="ACTIVE")
        self._thumb(found)

    @task(5)
    def product(self):
        if not self.products:
            return
        p = random.choice(self.products)
        self.client.get(f"/shops/{p['tenant_id']}/{p['id']}", name="[page] produit (SEO)")
        self.client.get(f"{CATALOG}/v1/products/{p['id']}", name="[api] fiche produit")
        self._thumb([p])

    @task(2)
    def shop(self):
        if not self.products:
            return
        tid = random.choice(self.products)["tenant_id"]
        self.client.get(f"/shops/{tid}", name="[page] boutique (SEO)")
        self.client.get(f"{TENANT}/v1/tenants/{tid}/public", name="[api] boutique")
        self._thumb(self._products("[api] produits d'une boutique", tenant_id=tid, limit=50))

    @task(2)
    def search(self):
        self.client.get("/search", name="[page] recherche")
        self._products("[api] recherche", q=random.choice(SEARCHES), limit=24)
