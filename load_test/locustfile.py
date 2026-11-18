"""
Load test — Zariha e-commerce
Services:
  9000 → identity-service  (auth/users)
  9001 → tenant-service
  9002 → catalog-service   (products)
  9003 → cart-service
  9004 → order-service
  9005 → frontend (React)

Scénarios simulés:
  - GuestUser     : browse produits + détail produit (60%)
  - LoggedInUser  : login → browse → ajout panier → checkout (30%)
  - AdminUser     : login admin → stats tenants + produits (10%)
"""

import random
import string
import json
from locust import HttpUser, TaskSet, task, between, events
from locust.exception import StopUser

BASE_USER    = "http://217.77.6.90:9000"
BASE_TENANT  = "http://217.77.6.90:9001"
BASE_CATALOG = "http://217.77.6.90:9002"
BASE_CART    = "http://217.77.6.90:9003"
BASE_ORDER   = "http://217.77.6.90:9004"
BASE_FRONT   = "http://217.77.6.90:9005"

# Données réelles récupérées depuis l'app
KNOWN_PRODUCTS = [
    "d81eb771-312c-44c9-b05c-5de48cb982c8",  # Sofa
    "d5b1506b-db67-43dd-a28b-df9a036a6025",  # iphone 17 pro max
]
KNOWN_TENANT_IDS = [1, 2]

# Compte test existant (créé au préalable)
TEST_USER_EMAIL    = "loadtest_seed@test.com"
TEST_USER_PASSWORD = "Test1234x"


def random_email():
    suffix = "".join(random.choices(string.ascii_lowercase + string.digits, k=8))
    return f"loadtest_{suffix}@test.com"


# ─── Guest : navigation publique ────────────────────────────────────────────

class GuestBrowse(TaskSet):
    """Utilisateur non connecté : frontend + catalogue."""

    @task(3)
    def homepage(self):
        self.client.get("/", name="[Front] Homepage")

    @task(5)
    def product_list(self):
        with self.client.get(
            f"{BASE_CATALOG}/v1/products",
            name="[Catalog] GET /v1/products",
            catch_response=True,
        ) as r:
            if r.status_code == 200:
                data = r.json()
                prods = data.get("data", [])
                if prods:
                    # Mémorise les IDs pour les requêtes de détail
                    self.user.product_ids = [p["id"] for p in prods]
                r.success()
            else:
                r.failure(f"status {r.status_code}")

    @task(3)
    def product_detail(self):
        product_ids = getattr(self.user, "product_ids", KNOWN_PRODUCTS)
        if not product_ids:
            return
        pid = random.choice(product_ids)
        with self.client.get(
            f"{BASE_CATALOG}/v1/products/{pid}",
            name="[Catalog] GET /v1/products/:id",
            catch_response=True,
        ) as r:
            if r.status_code in (200, 404):
                r.success()
            else:
                r.failure(f"status {r.status_code}")

    @task(1)
    def tenant_public(self):
        tid = random.choice(KNOWN_TENANT_IDS)
        self.client.get(
            f"{BASE_TENANT}/v1/tenants/{tid}/public",
            name="[Tenant] GET /v1/tenants/:id/public",
        )

    @task(1)
    def health_checks(self):
        self.client.get(f"{BASE_USER}/v1/health",    name="[User]    GET /health")
        self.client.get(f"{BASE_CATALOG}/v1/health", name="[Catalog] GET /health")
        self.client.get(f"{BASE_CART}/v1/health",    name="[Cart]    GET /health")


# ─── Utilisateur connecté : login → panier → checkout ───────────────────────

class AuthenticatedFlow(TaskSet):
    """Flux complet d'achat."""

    token = None
    user_id = None
    cart_item_id = None

    def on_start(self):
        self._login_or_register()

    def _login_or_register(self):
        """Tente de se connecter; crée le compte si 401."""
        # API uses OAuth2 form (username field, not email)
        with self.client.post(
            f"{BASE_USER}/v1/auth/login",
            data={"username": TEST_USER_EMAIL, "password": TEST_USER_PASSWORD},
            name="[Auth] POST /v1/auth/login",
            catch_response=True,
        ) as r:
            if r.status_code == 200:
                data = r.json()
                self.token = data.get("access_token")
                r.success()
                return
            elif r.status_code in (401, 403, 404):
                self._register()
                r.success()
            else:
                r.failure(f"login status {r.status_code}")

    def _register(self):
        email = random_email()
        payload = {
            "email": email,
            "password": TEST_USER_PASSWORD,
            "first_name": "Load",
            "last_name": "Tester",
            "terms_accepted": True,
        }
        with self.client.post(
            f"{BASE_USER}/v1/users/signup",
            json=payload,
            name="[Auth] POST /v1/users/signup",
            catch_response=True,
        ) as r:
            if r.status_code in (200, 201):
                data = r.json()
                self.token = data.get("access_token")
                r.success()
            else:
                r.failure(f"signup status {r.status_code}")

    def _headers(self):
        return {"Authorization": f"Bearer {self.token}"} if self.token else {}

    @task(4)
    def browse_products(self):
        with self.client.get(
            f"{BASE_CATALOG}/v1/products",
            name="[Catalog] GET /v1/products",
            catch_response=True,
        ) as r:
            if r.status_code == 200:
                prods = r.json().get("data", [])
                if prods:
                    self.user.product_ids = [p["id"] for p in prods]
                r.success()
            else:
                r.failure(f"status {r.status_code}")

    @task(3)
    def view_product(self):
        product_ids = getattr(self.user, "product_ids", KNOWN_PRODUCTS)
        if not product_ids:
            return
        pid = random.choice(product_ids)
        self.client.get(
            f"{BASE_CATALOG}/v1/products/{pid}",
            name="[Catalog] GET /v1/products/:id",
        )

    @task(2)
    def view_profile(self):
        if not self.token:
            return
        self.client.get(
            f"{BASE_USER}/v1/users/me",
            headers=self._headers(),
            name="[User] GET /v1/users/me",
        )

    @task(2)
    def add_to_cart(self):
        if not self.token:
            return
        product_ids = getattr(self.user, "product_ids", KNOWN_PRODUCTS)
        if not product_ids:
            return
        pid = random.choice(product_ids)
        payload = {"product_id": pid, "quantity": 1}
        with self.client.post(
            f"{BASE_CART}/cart/items",
            json=payload,
            headers=self._headers(),
            name="[Cart] POST /cart/items",
            catch_response=True,
        ) as r:
            if r.status_code in (200, 201):
                data = r.json()
                # Garde l'id du dernier item ajouté
                items = data.get("items", [])
                if items:
                    self.cart_item_id = items[-1].get("id")
                r.success()
            elif r.status_code == 400:
                # Stock épuisé — pas une erreur du serveur
                r.success()
            else:
                r.failure(f"status {r.status_code}")

    @task(1)
    def checkout(self):
        if not self.token:
            return
        payload = {"delivery_method": "HOME"}
        with self.client.post(
            f"{BASE_CART}/cart/checkout",
            json=payload,
            headers=self._headers(),
            name="[Cart] POST /cart/checkout",
            catch_response=True,
        ) as r:
            if r.status_code in (200, 201, 400):
                # 400 = panier vide, acceptable
                r.success()
            else:
                r.failure(f"status {r.status_code}")

    @task(1)
    def my_orders(self):
        if not self.token:
            return
        self.client.get(
            f"{BASE_ORDER}/orders/me",
            headers=self._headers(),
            name="[Order] GET /orders/me",
        )


# ─── Users Locust ────────────────────────────────────────────────────────────

class GuestUser(HttpUser):
    """Visiteur anonyme — charge légère."""
    host       = BASE_FRONT
    wait_time  = between(1, 3)
    weight     = 60
    tasks      = [GuestBrowse]


class ShopperUser(HttpUser):
    """Acheteur connecté — flux complet."""
    host       = BASE_FRONT
    wait_time  = between(2, 5)
    weight     = 30
    tasks      = [AuthenticatedFlow]
    product_ids = []


class AdminUser(HttpUser):
    """Admin — dashboard stats."""
    host      = BASE_USER
    wait_time = between(3, 8)
    weight    = 10

    token = None

    def on_start(self):
        with self.client.post(
            f"{BASE_USER}/v1/auth/login",
            data={"username": "admin@example.com", "password": "Admin1234!"},
            name="[Admin] Login",
            catch_response=True,
        ) as r:
            if r.status_code == 200:
                self.token = r.json().get("access_token")
                r.success()
            else:
                r.success()  # pas d'admin créé = skip silencieux

    def _headers(self):
        return {"Authorization": f"Bearer {self.token}"} if self.token else {}

    @task(2)
    def admin_tenants(self):
        self.client.get(
            f"{BASE_TENANT}/v1/admin/tenants",
            headers=self._headers(),
            name="[Admin] GET /v1/admin/tenants",
        )

    @task(2)
    def admin_products(self):
        self.client.get(
            f"{BASE_CATALOG}/v1/admin/products",
            headers=self._headers(),
            name="[Admin] GET /v1/admin/products",
        )

    @task(1)
    def admin_orders(self):
        self.client.get(
            f"{BASE_ORDER}/admin/orders",
            headers=self._headers(),
            name="[Admin] GET /admin/orders",
        )
