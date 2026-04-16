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

---

## Conventions

- **Repository** : accès DB brut, lève `RuntimeError` sur erreur SQL, `ValueError` sur contrainte métier.
- **Service** : logique métier, lève `HTTPException`.
- **Router** : délègue au service, pas de logique métier.
- **Schemas** : `*Create` pour les requêtes, `*Read` pour les réponses.
- Les catégories sont **globales** (aucun `tenant_id`).
- Les produits sont liés à un **tenant** via `tenant_id` (BIGINT, FK logique vers le tenant-service).
- Soft delete via `deleted_at` (pas de suppression physique pour les catégories/produits).
