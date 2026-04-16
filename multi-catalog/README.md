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
| `AWS_S3_BUCKET` | Non* | Nom du bucket S3 (`*` requis pour l'upload d'images) |
| `AWS_S3_REGION` | Non | Région AWS (défaut : `eu-west-3`) |
| `AWS_ACCESS_KEY_ID` | Non* | Clé d'accès AWS |
| `AWS_SECRET_ACCESS_KEY` | Non* | Clé secrète AWS |
| `AWS_CLOUDFRONT_URL` | Non | Base URL CDN CloudFront (ex: `https://xxx.cloudfront.net`) |
| `ALLOWED_IMAGE_DOMAINS` | Non | Domaines autorisés pour les URLs d'images (défaut : `amazonaws.com,cloudfront.net`) |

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
| `PATCH` | `/v1/admin/categories/{category_id}` | Renommer ou activer/désactiver une catégorie | admin |
| `DELETE` | `/v1/admin/categories/{category_id}` | Soft delete — refuse si des produits actifs y sont liés | admin |

### Admin — Produits

| Méthode | Route | Description | Auth |
|---|---|---|---|
| `GET` | `/v1/admin/products` | Tous les produits de tous les tenants (outil modération) | admin |
| `PATCH` | `/v1/admin/products/{product_id}/status` | Changer le statut d'un produit + log audit | admin |

### Owner — Produits

| Méthode | Route | Description | Auth |
|---|---|---|---|
| `GET` | `/v1/products` | Vitrine principale — produits actifs de tous les tenants actifs | aucune |
| `GET` | `/v1/products/me` | Dashboard owner — tous ses produits (tous statuts) | owner (JWT) |
| `GET` | `/v1/products/{product_id}` | Détail complet d'un produit avec toutes ses images | aucune |
| `DELETE` | `/v1/products/{product_id}` | Soft delete — passe à `DELETED`, jamais de DELETE SQL | owner (JWT) |
| `PATCH` | `/v1/products/{product_id}` | Mise à jour partielle (prix, stock, description, statut) | owner (JWT) |
| `POST` | `/v1/products/{product_id}/images/presign` | Génère une presigned URL S3 pour upload direct | owner (JWT) |
| `POST` | `/v1/products/{product_id}/images` | Enregistre les URLs d'images après upload S3 | owner (JWT) |
| `DELETE` | `/v1/products/{product_id}/images/{image_id}` | Supprime une image (refusé si image principale d'un produit actif) | owner (JWT) |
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

### PATCH /v1/admin/categories/{category_id}

Requiert un JWT avec `role = admin`. Mise à jour partielle — `name` et/ou `is_active`.

```bash
# Désactiver une catégorie
curl -X PATCH http://localhost:9002/v1/admin/categories/<uuid> \
  -H "Authorization: Bearer <admin_token>" \
  -H "Content-Type: application/json" \
  -d '{"is_active": false}'

# Renommer
curl -X PATCH http://localhost:9002/v1/admin/categories/<uuid> \
  -H "Authorization: Bearer <admin_token>" \
  -H "Content-Type: application/json" \
  -d '{"name": "High-Tech"}'
```

> Désactiver une catégorie (`is_active: false`) masque automatiquement tous ses produits dans `GET /v1/products` — les requêtes publiques filtrent sur `Category.is_active = true`.

**Réponses attendues :**

| Code | Situation |
|---|---|
| 200 | Catégorie mise à jour |
| 401 | Token absent ou invalide |
| 403 | Role != admin |
| 404 | Catégorie introuvable |
| 409 | Nouveau nom déjà utilisé par une autre catégorie |

---

### GET /v1/admin/products

Requiert un JWT avec `role = admin`. Vision globale — tous les produits de tous les tenants, tous statuts.

```bash
# Tous les produits
curl http://localhost:9002/v1/admin/products \
  -H "Authorization: Bearer <admin_token>"

# Filtrer par tenant
curl "http://localhost:9002/v1/admin/products?tenant_id=1" \
  -H "Authorization: Bearer <admin_token>"

# Filtrer par statut + catégorie
curl "http://localhost:9002/v1/admin/products?status=INACTIVE&category_id=<uuid>&page=1&limit=50" \
  -H "Authorization: Bearer <admin_token>"
```

**Query params (tous optionnels) :**

| Param | Description |
|---|---|
| `tenant_id` | Filtrer par tenant |
| `category_id` | Filtrer par catégorie |
| `status` | `ACTIVE`, `INACTIVE`, `DELETED` (absent = tous) |
| `page` / `limit` | Pagination (limit max 100) |

**Réponses attendues :**

| Code | Situation |
|---|---|
| 200 | Liste retournée |
| 401 | Token absent ou invalide |
| 403 | Role != admin |

---

### PATCH /v1/admin/products/{product_id}/status

Requiert un JWT avec `role = admin`. Modifie le statut d'un produit et enregistre un log d'audit dans `moderation_log`.

```bash
# Désactiver un produit
curl -X PATCH http://localhost:9002/v1/admin/products/<product_id>/status \
  -H "Authorization: Bearer <admin_token>" \
  -H "Content-Type: application/json" \
  -d '{"status": "INACTIVE", "reason": "Contenu non conforme à la charte"}'

# Restaurer un produit
curl -X PATCH http://localhost:9002/v1/admin/products/<product_id>/status \
  -H "Authorization: Bearer <admin_token>" \
  -H "Content-Type: application/json" \
  -d '{"status": "ACTIVE", "reason": "Contenu validé après vérification"}'

# Supprimer définitivement (soft delete admin)
curl -X PATCH http://localhost:9002/v1/admin/products/<product_id>/status \
  -H "Authorization: Bearer <admin_token>" \
  -H "Content-Type: application/json" \
  -d '{"status": "DELETED", "reason": "Produit frauduleux signalé par plusieurs utilisateurs"}'
```

**Corps de la requête :**

| Champ | Type | Requis | Description |
|---|---|---|---|
| `status` | enum | Oui | `ACTIVE`, `INACTIVE`, `DELETED` |
| `reason` | string | Oui | Motif de la décision (1–500 caractères) |

**Mapping statut → action d'audit :**

| Statut | Action enregistrée |
|---|---|
| `INACTIVE` | `DEACTIVATE` |
| `ACTIVE` | `RESTORE` |
| `DELETED` | `DELETE` |

**Réponse 200 :**

```json
{
  "id": "uuid-du-produit",
  "status": "INACTIVE"
}
```

**Réponses attendues :**

| Code | Situation |
|---|---|
| 200 | Statut mis à jour, log audit créé |
| 400 | `reason` manquant ou vide / statut invalide |
| 401 | Token absent ou invalide |
| 403 | Role != admin |
| 404 | Produit introuvable |
| 500 | Erreur DB (rollback automatique) |

---

### GET /v1/products

Aucune auth requise. Retourne les produits `ACTIVE` des tenants `active`.

**Query params (tous optionnels sauf `page`/`limit`) :**

| Param | Type | Description |
|---|---|---|
| `category_id` | uuid | Filtrer par catégorie |
| `q` | string | Recherche textuelle (title, description) |
| `min_price` | decimal | Prix minimum |
| `max_price` | decimal | Prix maximum |
| `currency` | string | `USD`, `EUR`, `GBP`, `MAD`, `CAD`, `CHF` |
| `sort` | string | `newest` (défaut), `price_asc`, `price_desc` |
| `page` | int | Défaut : 1 |
| `limit` | int | Défaut : 20, max : 100 |

```bash
# Tous les produits (défaut)
curl http://localhost:9002/v1/products

# Recherche avec filtres
curl "http://localhost:9002/v1/products?q=iphone&min_price=500&currency=USD&sort=price_asc&page=1&limit=20"

# Par catégorie
curl "http://localhost:9002/v1/products?category_id=<uuid>"
```

**Réponse 200 :**

```json
{
  "data": [
    {
      "id": "uuid",
      "tenant_id": 1,
      "tenant_name": "BoutiqueA",
      "category": { "id": "uuid", "name": "Smartphones" },
      "title": "iPhone 15 Pro",
      "price": 999.99,
      "currency": "USD",
      "stock": 50,
      "main_image": "https://cdn.../img.jpg"
    }
  ],
  "total": 240,
  "page": 1,
  "limit": 20
}
```

**Conditions pour tester :**

1. Au moins une catégorie active en base
2. Au moins un tenant avec `status = active` dans le tenant-service
3. Au moins un produit `ACTIVE` créé par cet owner (via `POST /v1/products`)
4. Les noms de tenants sont résolus via `GET /v1/tenants/{id}/public` avec cache Redis (TTL 5 min)

**Réponses attendues :**

| Code | Situation |
|---|---|
| 200 | Liste retournée (peut être vide si aucun produit actif) |
| 422 | Paramètre invalide (ex: `sort` hors enum, `limit` > 100) |

---

### GET /v1/products/me

Requiert un JWT avec `role = owner`. Retourne tous les produits du tenant de l'owner, tous statuts confondus.

**Étapes :**

1. S'authentifier avec un compte owner → récupérer le `access_token`.
2. Appeler l'endpoint :

```bash
# Tous les produits (tous statuts)
curl http://localhost:9002/v1/products/me \
  -H "Authorization: Bearer <access_token>"

# Filtrer par statut
curl "http://localhost:9002/v1/products/me?status=ACTIVE" \
  -H "Authorization: Bearer <access_token>"

# Filtrer par catégorie + paginer
curl "http://localhost:9002/v1/products/me?category_id=<uuid>&page=1&limit=10" \
  -H "Authorization: Bearer <access_token>"
```

**Valeurs valides pour `?status` :** `ACTIVE`, `INACTIVE`, `DELETED` (absent = tous)

**Réponses attendues :**

| Code | Situation |
|---|---|
| 200 | Liste retournée (peut être vide) |
| 401 | Token absent ou invalide |
| 403 | Role != owner |
| 503 | Tenant-service injoignable |

---

### GET /v1/products/{product_id}

Aucune auth requise. Utilisé par la page produit et par le Cart-service pour construire le snapshot panier.

```bash
curl http://localhost:9002/v1/products/<uuid>
```

**Réponse 200 :**

```json
{
  "id": "uuid",
  "tenant_id": 1,
  "tenant_name": "BoutiqueA",
  "category": { "id": "uuid", "name": "Smartphones" },
  "title": "iPhone 15 Pro",
  "description": "Smartphone Apple 256Go",
  "price": 999.99,
  "currency": "USD",
  "stock": 50,
  "status": "ACTIVE",
  "images": [
    { "id": "uuid", "url": "https://cdn.../img1.jpg", "sort_order": 1 },
    { "id": "uuid", "url": "https://cdn.../img2.jpg", "sort_order": 2 }
  ],
  "created_at": "2026-04-16T10:00:00Z"
}
```

**Réponses attendues :**

| Code | Situation |
|---|---|
| 200 | Produit trouvé |
| 404 | Produit introuvable ou supprimé (`deleted_at` non null) |

> `price` et `title` sont utilisés par le Cart-service pour son snapshot — ne jamais retirer ces champs.

---

### DELETE /v1/products/{product_id}

Requiert un JWT avec `role = owner`. Soft delete uniquement — aucun `DELETE SQL` n'est exécuté.

```bash
curl -X DELETE http://localhost:9002/v1/products/<uuid> \
  -H "Authorization: Bearer <access_token>"
```

**Réponse 200 :**

```json
{ "id": "uuid", "status": "DELETED" }
```

**Réponses attendues :**

| Code | Situation |
|---|---|
| 200 | Produit passé à `DELETED` |
| 401 | Token absent ou invalide |
| 403 | Role != owner |
| 404 | Produit introuvable ou n'appartient pas au tenant de l'owner |
| 503 | Tenant-service injoignable |

> Le produit disparaît immédiatement de `GET /v1/products` (filtré par `deleted_at IS NULL`). Les `order_items` conservent leur snapshot — `product_id` reste intact en base.

---

### PATCH /v1/products/{product_id}

Requiert un JWT avec `role = owner`. Mise à jour partielle — seuls les champs envoyés sont modifiés. Vérification d'ownership obligatoire.

**Champs modifiables :** `price`, `stock`, `description`, `status`

```bash
curl -X PATCH http://localhost:9002/v1/products/<uuid> \
  -H "Authorization: Bearer <access_token>" \
  -H "Content-Type: application/json" \
  -d '{"price": 899.99, "stock": 0}'
```

> Si `stock` passe à `0`, le statut est automatiquement forcé à `INACTIVE`, même si `status: "ACTIVE"` est envoyé dans le même body.

**Réponses attendues :**

| Code | Situation |
|---|---|
| 200 | Produit mis à jour |
| 401 | Token absent ou invalide |
| 403 | Role != owner |
| 404 | Produit introuvable ou n'appartient pas au tenant de l'owner |
| 422 | Payload invalide (prix ≤ 0, stock < 0, status inconnu) |
| 503 | Tenant-service injoignable |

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

### Ajouter des images à un produit (flow complet)

L'upload d'images suit un pattern en **3 étapes**. Le fichier ne transite jamais par le backend — il va directement de ton browser vers S3.

#### Pourquoi ce pattern ?

- Le backend ne consomme pas de bande passante pour les fichiers
- S3 gère le stockage, la scalabilité et les accès CDN
- Le backend ne stocke que l'URL finale — simple et découplé

#### Étape 1 — Obtenir une presigned URL

```bash
curl -X POST http://localhost:9002/v1/products/<product_id>/images/presign \
  -H "Authorization: Bearer <access_token>" \
  -H "Content-Type: application/json" \
  -d '{
    "filename": "iphone-front.jpg",
    "content_type": "image/jpeg"
  }'
```

**Réponse :**

```json
{
  "presigned_url": "https://mon-bucket.s3.eu-west-3.amazonaws.com/products/uuid/uuid.jpg?X-Amz-Signature=...",
  "cdn_url": "https://xxx.cloudfront.net/products/uuid/uuid.jpg",
  "expires_in": 3600
}
```

> La `presigned_url` est valide **1 heure**. La `cdn_url` est l'URL définitive à utiliser dans l'étape 3.

#### Étape 2 — Uploader le fichier directement vers S3

```bash
curl -X PUT "<presigned_url>" \
  -H "Content-Type: image/jpeg" \
  --data-binary @/chemin/vers/iphone-front.jpg
```

> Réponse S3 attendue : `200 OK` sans body. Le fichier est maintenant dans le bucket.

#### Étape 3 — Enregistrer les URLs en base

```bash
curl -X POST http://localhost:9002/v1/products/<product_id>/images \
  -H "Authorization: Bearer <access_token>" \
  -H "Content-Type: application/json" \
  -d '{
    "images": [
      { "url": "https://xxx.cloudfront.net/products/uuid/uuid.jpg", "sort_order": 1 },
      { "url": "https://xxx.cloudfront.net/products/uuid/uuid2.jpg", "sort_order": 2 }
    ]
  }'
```

**Réponse 201 :**

```json
[
  { "id": "uuid", "url": "https://xxx.cloudfront.net/products/uuid/uuid.jpg", "sort_order": 1 },
  { "id": "uuid", "url": "https://xxx.cloudfront.net/products/uuid/uuid2.jpg", "sort_order": 2 }
]
```

#### Règles importantes

| Règle | Détail |
|---|---|
| `sort_order = 1` | Image principale affichée dans les listings (`main_image`) |
| `sort_order` unique | Impossible d'avoir deux images avec le même `sort_order` sur un produit — 409 |
| URL obligatoirement `https://` | Toute URL HTTP est rejetée — 400 |
| Domaine autorisé | URL doit pointer vers `amazonaws.com` ou `cloudfront.net` (configurable via `ALLOWED_IMAGE_DOMAINS`) |
| Max 10 images par appel | Limité dans le payload — faire plusieurs appels si besoin |
| Ownership obligatoire | Le produit doit appartenir au tenant de l'owner — 404 sinon |

**Réponses attendues pour `POST /images/presign` :**

| Code | Situation |
|---|---|
| 200 | Presigned URL générée |
| 401 | Token absent ou invalide |
| 403 | Role != owner |
| 404 | Produit introuvable ou n'appartient pas à l'owner |
| 503 | S3 non configuré (`AWS_S3_BUCKET` manquant) ou erreur AWS |

**Réponses attendues pour `POST /images` :**

| Code | Situation |
|---|---|
| 201 | Images enregistrées |
| 400 | URL non `https://` ou domaine non autorisé |
| 401 | Token absent ou invalide |
| 403 | Role != owner |
| 404 | Produit introuvable ou n'appartient pas à l'owner |
| 409 | `sort_order` en doublon (dans le payload ou avec les images existantes) |
| 503 | Tenant-service injoignable |

---

### DELETE /v1/admin/categories/{category_id}

Requiert un JWT avec `role = admin`. Soft delete d'une catégorie : passe `is_active=false` et marque `deleted_at`. Bloqué si des produits `ACTIVE` y sont encore liés.

```bash
curl -X DELETE http://localhost:9002/v1/admin/categories/<category_id> \
  -H "Authorization: Bearer <admin_token>"
```

**Règles :**

| Condition | Résultat |
|---|---|
| Catégorie introuvable | 404 |
| Des produits `ACTIVE` utilisent cette catégorie | 409 — réassigner d'abord |
| Aucun produit actif lié | 204 — soft delete exécuté |

**Réponses attendues :**

| Code | Situation |
|---|---|
| 204 | Catégorie soft-deleted (`is_active=false`, `deleted_at` positionné) |
| 401 | Token absent ou invalide |
| 403 | Role != admin |
| 404 | Catégorie introuvable |
| 409 | Produits actifs encore liés à cette catégorie |

---

### DELETE /v1/products/{product_id}/images/{image_id}

Requiert un JWT avec `role = owner`. Supprime une image spécifique d'un produit.

```bash
curl -X DELETE http://localhost:9002/v1/products/<product_id>/images/<image_id> \
  -H "Authorization: Bearer <owner_token>"
```

**Règles :**

| Condition | Résultat |
|---|---|
| Image avec `sort_order=1` + produit `ACTIVE` | 400 — image principale protégée |
| Image appartenant à un autre produit | 404 |
| Produit n'appartient pas à l'owner | 404 |

**Réponses attendues :**

| Code | Situation |
|---|---|
| 204 | Image supprimée |
| 400 | Tentative de suppression de l'image principale d'un produit actif |
| 401 | Token absent ou invalide |
| 403 | Role != owner |
| 404 | Produit ou image introuvable |
| 503 | Tenant-service injoignable |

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

---

## Récapitulatif complet du service

### Architecture

```
multi-catalog (port 9002)
│
├── app/
│   ├── api/                        Routers FastAPI
│   │   ├── category_router.py      GET /categories (public)
│   │   ├── admin_category_router.py POST|PATCH|DELETE /admin/categories
│   │   ├── product_router.py       CRUD /products (owner + public)
│   │   └── admin_product_router.py GET + PATCH status /admin/products
│   │
│   ├── services/                   Logique métier (lève HTTPException)
│   │   ├── category_service.py
│   │   ├── admin_category_service.py
│   │   ├── product_service.py
│   │   └── admin_product_service.py
│   │
│   ├── repositories/               Accès DB brut (lève RuntimeError/ValueError)
│   │   ├── category_repository.py
│   │   ├── admin_category_repository.py
│   │   ├── product_repository.py
│   │   └── admin_product_repository.py
│   │
│   ├── db/
│   │   ├── models/                 ORM SQLAlchemy
│   │   │   ├── category.py
│   │   │   ├── product.py
│   │   │   ├── product_image.py
│   │   │   └── moderation_log.py
│   │   └── schemas/                Pydantic I/O
│   │       ├── category.py
│   │       ├── product.py
│   │       └── moderation.py
│   │
│   └── core/
│       ├── clients/tenant_client.py   Appels HTTP vers multi-tenant
│       ├── storage/s3.py              Presigned URL boto3
│       ├── cache.py                   Connexion Redis
│       ├── config.py                  Settings (env vars)
│       └── dependencies/auth.py       require_roles()
```

---

### Dépendances inter-services

```
multi-catalog
    │
    ├── → multi-tenant (port 9001)
    │       GET /v1/tenants/me          résoudre tenant_id de l'owner via JWT
    │       GET /v1/tenants/{id}/public  nom + statut d'un tenant (public listing, détail)
    │
    ├── → multi-user (identity service)
    │       JWT partagé — le middleware décode sub (user_id), role, email
    │
    ├── → Redis (port 6379)
    │       Cache catégories flat/tree     TTL 1h
    │       Cache tenant public info       TTL 5min (actif) / 1min (absent)
    │
    └── → AWS S3 + CloudFront
            Presigned PUT URL (boto3, opération locale — pas de réseau)
            Les URLs CDN sont stockées dans products_images
```

---

### Modèles de données

#### `categories`

| Colonne | Type | Description |
|---|---|---|
| `id` | UUID (PK) | Identifiant |
| `name` | VARCHAR(100) unique | Nom de la catégorie |
| `parent_id` | UUID FK self | Catégorie parente (nullable) |
| `is_active` | BOOLEAN | Visible dans la vitrine publique |
| `deleted_at` | TIMESTAMPTZ | Soft delete |
| `created_at` | TIMESTAMPTZ | Horodatage de création |

#### `products`

| Colonne | Type | Description |
|---|---|---|
| `id` | UUID (PK) | Identifiant |
| `tenant_id` | BIGINT | FK logique vers multi-tenant |
| `category_id` | UUID FK categories | Catégorie du produit |
| `title` | VARCHAR | Titre |
| `description` | TEXT | Description longue |
| `price` | NUMERIC | Prix |
| `currency` | ENUM | `USD` `EUR` `GBP` `MAD` `CAD` `CHF` |
| `stock` | INTEGER | Quantité disponible |
| `status` | ENUM | `ACTIVE` `INACTIVE` `DELETED` |
| `deleted_at` | TIMESTAMPTZ | Soft delete |
| `created_at` | TIMESTAMPTZ | Horodatage de création |

#### `products_images`

| Colonne | Type | Description |
|---|---|---|
| `id` | UUID (PK) | Identifiant |
| `product_id` | UUID FK products | Produit associé |
| `url` | TEXT | URL CDN (https uniquement) |
| `sort_order` | INTEGER | Ordre d'affichage — `1` = image principale |

#### `moderation_log`

| Colonne | Type | Description |
|---|---|---|
| `id` | UUID (PK) | Identifiant |
| `admin_id` | UUID | ID de l'admin ayant agi |
| `target_type` | ENUM | `product` |
| `target_id` | UUID | ID de la cible |
| `action` | ENUM | `DEACTIVATE` `RESTORE` `DELETE` |
| `reason` | TEXT | Motif obligatoire (1–500 car.) |
| `created_at` | TIMESTAMPTZ | Horodatage |

---

### Tableau complet des endpoints

#### Public (aucune auth)

| Méthode | Route | Description |
|---|---|---|
| `GET` | `/v1/categories` | Catégories actives — liste plate ou arbre (`?tree=true`) |
| `GET` | `/v1/products` | Vitrine — produits `ACTIVE` de tenants `active` |
| `GET` | `/v1/products/{product_id}` | Détail complet avec images |

#### Owner (JWT — `role=owner`)

| Méthode | Route | Description |
|---|---|---|
| `POST` | `/v1/products` | Créer un produit |
| `GET` | `/v1/products/me` | Mes produits — tous statuts |
| `PATCH` | `/v1/products/{product_id}` | Mise à jour partielle |
| `DELETE` | `/v1/products/{product_id}` | Soft delete → `DELETED` |
| `POST` | `/v1/products/{product_id}/images/presign` | Obtenir une presigned URL S3 |
| `POST` | `/v1/products/{product_id}/images` | Enregistrer les URLs après upload |
| `DELETE` | `/v1/products/{product_id}/images/{image_id}` | Supprimer une image |

#### Admin (JWT — `role=admin`)

| Méthode | Route | Description |
|---|---|---|
| `POST` | `/v1/admin/categories` | Créer une catégorie |
| `PATCH` | `/v1/admin/categories/{category_id}` | Renommer / activer / désactiver |
| `DELETE` | `/v1/admin/categories/{category_id}` | Soft delete (bloqué si produits actifs liés) |
| `GET` | `/v1/admin/products` | Tous les produits de tous les tenants |
| `PATCH` | `/v1/admin/products/{product_id}/status` | Modération + audit log |

---

### Règles métier clés

#### Catégories
- Globales : aucun `tenant_id`, partagées entre tous les tenants.
- Arborescence : `parent_id` auto-référentiel, profondeur libre.
- Cache Redis TTL 1h — invalidé à la prochaine requête après expiration.
- Une catégorie `is_active=false` masque tous ses produits du listing public (JOIN filtré).
- **Soft delete bloqué** si des produits `ACTIVE` pointent encore vers elle → forcer réassignation d'abord.

#### Produits
- `tenant_id` jamais accepté dans le body — toujours résolu via `GET /v1/tenants/me` (JWT).
- Tenant doit avoir `status=active` pour créer un produit → 403 sinon.
- `category_id` vérifié : la catégorie doit exister et avoir `is_active=true` → 400 sinon.
- `stock=0` → statut forcé à `INACTIVE` automatiquement.
- Soft delete : `status=DELETED` + `deleted_at=NOW()`. Jamais de SQL DELETE.

#### Images
- `sort_order=1` = image principale (affichée dans le listing public).
- `sort_order` unique par produit — conflict → 409.
- URLs acceptées uniquement en `https://` et domaine dans `ALLOWED_IMAGE_DOMAINS`.
- Impossible de supprimer `sort_order=1` si le produit est `ACTIVE` → 400.
- Upload en 3 étapes : presign → PUT direct S3 → POST URLs en DB.

#### Modération admin
| Statut appliqué | Action enregistrée dans `moderation_log` |
|---|---|
| `INACTIVE` | `DEACTIVATE` |
| `ACTIVE` | `RESTORE` |
| `DELETED` | `DELETE` |
- `reason` obligatoire (1–500 car.) — pas de modération silencieuse.
- Mise à jour du statut + insertion du log dans **une seule transaction**.

---

### Flux d'upload image (résumé)

```
Owner          Catalog API            S3                DB
  │                 │                  │                 │
  ├─POST /presign──►│                  │                 │
  │◄─{presigned_url,│                  │                 │
  │   cdn_url}──────┤                  │                 │
  │                 │                  │                 │
  ├─PUT {file}─────────────────────►  │                 │
  │◄─ 200 ─────────────────────────   │                 │
  │                 │                  │                 │
  ├─POST /images───►│                  │                 │
  │  [{url,order}]  ├─INSERT──────────────────────────►│
  │◄─ 201 [{id,url}]│                  │                 │
```

---

### Ordre des routes dans product_router.py

FastAPI matche les routes dans l'ordre de déclaration. L'ordre est critique :

```
GET  /products          ← public listing
GET  /products/me       ← dashboard owner  ⚠ AVANT /{product_id}
GET  /products/{id}     ← détail public
DELETE /products/{id}   ← soft delete owner
PATCH  /products/{id}   ← mise à jour owner
DELETE /products/{id}/images/{img_id}
POST   /products/{id}/images/presign
POST   /products/{id}/images
POST   /products        ← création owner
```

Si `/me` était déclaré après `/{product_id}`, FastAPI tenterait de parser `"me"` comme un UUID → 422.
