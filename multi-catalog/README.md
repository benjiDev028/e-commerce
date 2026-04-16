# Catalog Service

Microservice gérant le catalogue global : catégories et produits des tenants.

- **Port** : 9002
- **Base de données** : `multi_catalog` (PostgreSQL)
- **Prefix API** : `/v1`

---

## Stack

| Outil | Version |
|---|---|
| Python | 3.12 |
| FastAPI | 0.135 |
| SQLAlchemy | 2.0 (async) |
| Alembic | 1.18 |
| PostgreSQL | 16 |
| Redis | 7 |

---

## Variables d'environnement

| Variable | Obligatoire | Description |
|---|---|---|
| `DATABASE_URL` | Oui | `postgresql+asyncpg://...` |
| `JWT_SECRET` | Oui | Clé partagée avec l'identity service |
| `TENANT_SERVICE_URL` | Non | URL interne du tenant-service (défaut : `http://tenant_api:9001`) |
| `RABBITMQ_URL` | Non | `amqp://...` |
| `REDIS_URL` | Non | `redis://redis:6379/0` — si absent, le cache est désactivé |
| `ENVIRONMENT` | Non | `development` \| `production` |

---

## Lancer en local

```bash
# Depuis la racine du projet
docker compose up -d postgres_catalog redis rabbitmq multi_catalog
```

---

## Modèles DB

| Table | Description |
|---|---|
| `categories` | Catégories globales (pas de tenant_id), arborescence via `parent_id` |
| `products` | Produits d'un tenant, liés à une category |
| `products_images` | Images d'un produit, ordonnées par `sort_order` |
| `moderation_log` | Historique des actions admin (DEACTIVATE / DELETE / RESTORE) |

---

## Endpoints implémentés

### Catégories — Public

| Méthode | Route | Description | Auth |
|---|---|---|---|
| `GET` | `/v1/categories` | Liste plate des catégories actives | aucune |
| `GET` | `/v1/categories?tree=true` | Arbre hiérarchique des catégories actives | aucune |

> Résultat mis en cache Redis **1h** (clés `categories:flat` / `categories:tree`).
> Si `REDIS_URL` non défini, requête DB directe à chaque appel.

### Admin — Catégories

| Méthode | Route | Description | Auth |
|---|---|---|---|
| `POST` | `/v1/admin/categories` | Créer une catégorie | admin |

### Owner — Produits

| Méthode | Route | Description | Auth |
|---|---|---|---|
| `POST` | `/v1/products` | Créer un produit dans le tenant de l'owner | owner (JWT) |

---

## Tester les endpoints

### Prérequis communs

Les services suivants doivent être démarrés :

```bash
docker compose up -d postgres_catalog postgres_tenant postgres_user \
                     redis rabbitmq \
                     multi_catalog multi_tenant multi_user
```

---

### GET /v1/categories

Aucune auth requise.

```bash
# Liste plate
curl http://localhost:9002/v1/categories

# Arbre hiérarchique
curl http://localhost:9002/v1/categories?tree=true
```

**Conditions pour obtenir un résultat non vide :** au moins une catégorie active en base (`is_active = true`, `deleted_at = null`). Créer via `POST /v1/admin/categories` au préalable.

---

### POST /v1/admin/categories

Requiert un JWT avec `role = admin`.

**Étapes :**

1. S'authentifier sur le user-service (`POST /v1/auth/login`) avec un compte admin → récupérer le `access_token`.
2. Appeler l'endpoint :

```bash
curl -X POST http://localhost:9002/v1/admin/categories/create \
  -H "Authorization: Bearer <access_token>" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Smartphones",
    "parent_id": null,
    "is_active": true
  }'
```

**Réponses attendues :**

| Code | Situation |
|---|---|
| 201 | Catégorie créée |
| 401 | Token absent ou invalide |
| 403 | Role != admin |
| 409 | Nom de catégorie déjà existant |

---

### POST /v1/products

Requiert un JWT avec `role = owner`. Le tenant de l'owner doit exister et être `active`. La catégorie doit exister et être active.

**Étapes :**

1. S'authentifier avec un compte owner → récupérer le `access_token`.
2. Vérifier que ce compte owner possède un tenant avec `status = active` (via le tenant-service).
3. Récupérer un `category_id` valide et actif via `GET /v1/categories`.
4. Appeler l'endpoint :

```bash
curl -X POST http://localhost:9002/v1/products \
  -H "Authorization: Bearer <access_token>" \
  -H "Content-Type: application/json" \
  -d '{
    "category_id": "<uuid-categorie-active>",
    "title": "iPhone 15 Pro",
    "description": "Smartphone Apple 256Go",
    "price": 999.99,
    "currency": "USD",
    "stock": 50,
    "status": "ACTIVE"
  }'
```

**Réponse 201 :**

```json
{
  "id": "uuid",
  "tenant_id": 1,
  "category_id": "uuid",
  "title": "iPhone 15 Pro",
  "price": 999.99,
  "currency": "USD",
  "stock": 50,
  "status": "ACTIVE",
  "created_at": "2026-04-16T10:00:00Z"
}
```

**Réponses attendues :**

| Code | Situation |
|---|---|
| 201 | Produit créé |
| 400 | `category_id` inexistant ou inactif |
| 401 | Token absent ou invalide |
| 403 | Role != owner, ou tenant absent, ou tenant non `active` |
| 422 | Payload invalide (prix ≤ 0, stock < 0, currency inconnue, etc.) |
| 503 | Tenant-service injoignable |

**Valeurs valides pour `currency` :** `USD`, `EUR`, `GBP`, `MAD`, `CAD`, `CHF`

**Valeurs valides pour `status` :** `ACTIVE`, `INACTIVE`

---

## Conventions

- **Repository** : accès DB brut, lève `RuntimeError` sur erreur SQL, `ValueError` sur contrainte métier.
- **Service** : logique métier, lève `HTTPException`.
- **Router** : délègue au service, pas de logique métier.
- **Schemas** : `*Create` pour les requêtes, `*Read` pour les réponses.
- Les catégories sont **globales** (aucun `tenant_id`).
- Les produits sont liés à un **tenant** via `tenant_id` (BIGINT, FK logique vers le tenant-service).
- Soft delete via `deleted_at` (pas de suppression physique pour les catégories/produits).
- Le `tenant_id` est **toujours résolu via le JWT** — jamais accepté dans le body.
