# Multi-Cart Service

Microservice FastAPI responsable des paniers d'achat guest et authentifies.

## Role Du Service

Le service cart permet actuellement de:

- verifier l'etat du service;
- creer un panier guest;
- creer ou recuperer le panier actif d'un utilisateur authentifie;
- ajouter un produit au panier avec snapshot depuis Catalog-service;
- executer ses migrations PostgreSQL automatiquement via Docker.

## Endpoints

| Methode | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| GET | `/health` | Non | Health check simple |
| GET | `/v1/health` | Non | Health check versionne |
| GET | `/cart` | JWT ou `X-Cart-Token` | Lit le panier actif groupe par tenant |
| POST | `/cart` | Optionnelle | Cree ou recupere un panier actif |
| POST | `/cart/merge` | JWT | Fusionne un panier guest dans le panier user |
| POST | `/cart/checkout` | JWT | Cree les orders par tenant et checkout le panier |
| POST | `/cart/items` | JWT ou `X-Cart-Token` | Ajoute un produit au panier actif |
| PATCH | `/cart/items/{item_id}` | JWT ou `X-Cart-Token` | Modifie ou supprime un item |
| DELETE | `/cart/items/{item_id}` | JWT ou `X-Cart-Token` | Supprime explicitement un item |

Pour reutiliser un panier guest, le frontend doit renvoyer:

```text
X-Cart-Token: <cart_token>
```

## Demarrer Avec Docker

Depuis la racine du projet:

```bash
cd /home/netcheyodaniel/projects/e_commerce/e-commerce
docker compose up -d --build postgres_cart rabbitmq multi_cart
```

Ou, si tout le projet doit etre lance:

```bash
docker compose up -d --build
```

Le service utilise le fichier d'environnement suivant via `docker-compose.yml`:

```text
.env.cart.ci.example
```

Variables importantes:

```text
DATABASE_URL=postgresql+asyncpg://multi:multi_password@postgres_cart:5432/multi_cart
JWT_SECRET=change_me
RABBITMQ_URL=amqp://guest:guest@rabbitmq:5672/
REDIS_URL=redis://redis:6379/0
JWT_ISSUER=identity-service
JWT_AUDIENCE=identity-service-users
CATALOG_URL=http://multi_catalog:9002/v1
TENANT_URL=http://multi_tenant:9001/v1
ORDER_URL=http://multi_order:9004
```

## Migrations

Les migrations sont lancees automatiquement au demarrage du container lorsque:

```text
RUN_MIGRATIONS=1
```

L'entrypoint:

1. attend PostgreSQL;
2. attend RabbitMQ;
3. convertit l'URL async en URL sync pour Alembic;
4. prend un advisory lock PostgreSQL;
5. execute `alembic upgrade head`;
6. lance Uvicorn sur le port `9003`.

Lancer les migrations manuellement:

```bash
docker compose exec multi_cart alembic upgrade head
```

Verifier la version Alembic:

```bash
docker exec postgres_cart psql -U multi -d multi_cart \
  -c "SELECT version_num FROM alembic_version;"
```

## Tester Rapidement

Health:

```bash
curl http://localhost:9003/health
curl http://localhost:9003/v1/health
```

Creer un panier guest:

```bash
curl -X POST http://localhost:9003/cart \
  -H "Content-Type: application/json" \
  -d '{}'
```

Recuperer un panier guest existant:

```bash
curl -X POST http://localhost:9003/cart \
  -H "Content-Type: application/json" \
  -H "X-Cart-Token: <CART_TOKEN>" \
  -d '{}'
```

Lire le panier actif guest:

```bash
curl http://localhost:9003/cart \
  -H "X-Cart-Token: <CART_TOKEN>"
```

Creer ou recuperer un panier authentifie:

```bash
curl -X POST http://localhost:9003/cart \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -d '{}'
```

Lire le panier actif authentifie:

```bash
curl http://localhost:9003/cart \
  -H "Authorization: Bearer <ACCESS_TOKEN>"
```

Ajouter un produit au panier guest:

```bash
curl -X POST http://localhost:9003/cart/items \
  -H "Content-Type: application/json" \
  -H "X-Cart-Token: <CART_TOKEN>" \
  -d '{
    "product_id": "<PRODUCT_ID>",
    "qty": 2
  }'
```

Ajouter un produit au panier authentifie:

```bash
curl -X POST http://localhost:9003/cart/items \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -d '{
    "product_id": "<PRODUCT_ID>",
    "qty": 2
  }'
```

Modifier la quantite d'un item:

```bash
curl -X PATCH http://localhost:9003/cart/items/<ITEM_ID> \
  -H "Content-Type: application/json" \
  -H "X-Cart-Token: <CART_TOKEN>" \
  -d '{
    "qty": 3
  }'
```

Supprimer un item:

```bash
curl -X PATCH http://localhost:9003/cart/items/<ITEM_ID> \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -d '{
    "qty": 0
  }'
```

Supprimer explicitement un item:

```bash
curl -X DELETE http://localhost:9003/cart/items/<ITEM_ID> \
  -H "X-Cart-Token: <CART_TOKEN>"
```

Fusionner un panier guest dans le panier authentifie:

```bash
curl -X POST http://localhost:9003/cart/merge \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -d '{
    "cart_token": "<GUEST_CART_TOKEN>"
  }'
```

Checkout du panier authentifie:

```bash
curl -X POST http://localhost:9003/cart/checkout \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -d '{
    "delivery_method": "PICKUP",
    "address_id": null,
    "pickup_info": {
      "note": "Pickup at store"
    }
  }'
```

Reponse typique:

```json
{
  "id": "06044e13-f049-40b0-a25c-715ee287a156",
  "user_id": null,
  "cart_token": "13c37df1-5726-4311-b6f9-e39810da1482",
  "status": "ACTIVE",
  "items": [],
  "created_at": "2026-05-17T13:52:08.202294"
}
```

## Tester Avec Postman

Depuis la racine du projet, importer dans Postman:

```text
postman/ecommerce-local.postman_collection.json
postman/ecommerce-local.postman_environment.json
```

Selectionner l'environnement:

```text
E-commerce Local Docker
```

Requetes utiles dans la collection:

```text
Health / Cart Health
Health / Cart V1 Health
Cart / Create Guest Cart
Cart / Reuse Guest Cart
Cart / Add Product To Guest Cart
Cart / Increment Product In Guest Cart
Cart / Update Guest Cart Item Quantity
Cart / Get Active Guest Cart
Cart / Merge Guest Cart Into Auth Cart
Cart / Delete Guest Cart Item
Cart / Remove Guest Cart Item
Cart / Create Auth Cart
Cart / Add Product To Auth Cart
Cart / Update Auth Cart Item Quantity
Cart / Get Active Auth Cart
Cart / Checkout Auth Cart
Cart / Delete Auth Cart Item
Cart / Remove Auth Cart Item
```

Pour tester `Create Auth Cart`, lancer d'abord:

```text
Auth & Users / Signup Customer
Auth & Users / Login Customer
```

Le script Postman stocke automatiquement:

```text
customer_access_token
cart_id
cart_item_id
cart_token
```

## CART-002: Ajout Produit Au Panier

`POST /cart/items` resout d'abord le panier actif:

- avec `Authorization: Bearer <ACCESS_TOKEN>` pour un customer authentifie;
- avec `X-Cart-Token: <CART_TOKEN>` pour un guest.

Si aucun panier `ACTIVE` n'existe, le service renvoie `404`.

Request:

```json
{
  "product_id": "uuid-product",
  "qty": 2
}
```

Le service appelle ensuite Catalog-service:

```text
GET {CATALOG_URL}/products/{product_id}
```

Regles appliquees:

- `404` si le produit n'existe pas ou si son `status` n'est pas `ACTIVE`;
- `400` si le stock disponible est inferieur a la quantite demandee;
- `tenant_id`, `title_snapshot`, `unit_price_snapshot` et `currency` sont copies depuis Catalog-service uniquement;
- le body client ne peut jamais fournir `tenant_id`, le prix, le titre ou la devise;
- si le produit existe deja dans le panier, la ligne existante est incrementee et la nouvelle quantite est revalidee contre le stock;
- une contrainte unique `uq_cart_items_cart_product` garantit un seul item par couple `(cart_id, product_id)`.

Response:

```json
{
  "id": "uuid-item",
  "cart_id": "uuid-cart",
  "product_id": "uuid-product",
  "tenant_id": 1,
  "title_snapshot": "iPhone 15 Pro",
  "unit_price_snapshot": 999.99,
  "currency": "USD",
  "qty": 2,
  "subtotal": 1999.98
}
```

## CART-003: Lecture Panier Actif

`GET /cart` resout le panier actif avec la meme logique que l'ajout d'item:

- `Authorization: Bearer <ACCESS_TOKEN>` pour un customer authentifie;
- `X-Cart-Token: <CART_TOKEN>` pour un guest;
- `404` si aucun panier `ACTIVE` n'est trouve.

Le service charge les items du panier:

```text
SELECT cart_items WHERE cart_id = ?
```

Puis il groupe les items en memoire par `tenant_id`, sans JOIN complexe. Pour chaque tenant, il appelle Tenant-service:

```text
GET {TENANT_URL}/tenants/{tenant_id}/public
```

Response:

```json
{
  "id": "uuid-cart",
  "status": "ACTIVE",
  "total": 1799.98,
  "currency": "USD",
  "tenants": [
    {
      "tenant_id": 1,
      "tenant_name": "BoutiqueA",
      "subtotal": 999.99,
      "items": [
        {
          "id": "uuid-item",
          "product_id": "uuid",
          "title_snapshot": "iPhone 15 Pro",
          "unit_price_snapshot": 999.99,
          "qty": 1,
          "subtotal": 999.99
        }
      ]
    }
  ]
}
```

Calculs:

- `item.subtotal = unit_price_snapshot * qty`;
- `tenant.subtotal = somme des sous-totaux des items du tenant`;
- `total = somme des sous-totaux par tenant`;
- `tenant_name` vient de Tenant-service.

## CART-004: Modification Quantite Item

`PATCH /cart/items/{item_id}` modifie la quantite d'un item existant du panier actif.

Request:

```json
{
  "qty": 3
}
```

Regles appliquees:

- le panier actif est resolu via JWT ou `X-Cart-Token`;
- ownership obligatoire: `cart_item.cart_id` doit correspondre au panier actif;
- `404` si l'item n'existe pas ou n'appartient pas a ce panier;
- si `qty = 0`, l'item est supprime et le service renvoie `204 No Content`;
- si `qty` augmente, Cart-service appelle Catalog-service et verifie `stock >= nouvelle qty`;
- si le stock est insuffisant, retour `400`;
- si `qty` diminue ou reste identique, pas besoin d'appel Catalog-service.

Response update:

```json
{
  "id": "uuid-item",
  "cart_id": "uuid-cart",
  "product_id": "uuid-product",
  "tenant_id": 1,
  "title_snapshot": "iPhone 15 Pro",
  "unit_price_snapshot": 999.99,
  "currency": "USD",
  "qty": 3,
  "subtotal": 2999.97
}
```

## CART-005: Suppression Explicite Item

`DELETE /cart/items/{item_id}` correspond a l'action remove du bouton poubelle frontend. Cette route est distincte du `qty = 0` de CART-004.

Regles appliquees:

- le panier actif est resolu via JWT ou `X-Cart-Token`;
- ownership obligatoire: `cart_item.cart_id` doit correspondre au panier actif;
- `404` si l'item est absent ou n'appartient pas a ce panier;
- suppression de l'item;
- retour `204 No Content`.

Exemple:

```bash
curl -X DELETE http://localhost:9003/cart/items/<ITEM_ID> \
  -H "Authorization: Bearer <ACCESS_TOKEN>"
```

## CART-006: Fusion Guest Vers Auth

`POST /cart/merge` fusionne le panier guest dans le panier du customer au moment du login.

Request:

```json
{
  "cart_token": "guest-cart-token"
}
```

Headers:

```text
Authorization: Bearer <ACCESS_TOKEN>
```

Regles appliquees:

- JWT obligatoire pour identifier le `user_id`;
- recherche du panier guest avec `cart_token` et `status = ACTIVE`;
- `404` si le panier guest est absent;
- recuperation ou creation du panier actif du user connecte;
- pour chaque item guest, appel Catalog-service pour verifier le stock;
- si le produit existe deja dans le panier user, addition des quantites;
- si le produit n'existe pas dans le panier user, insertion avec les snapshots du guest;
- si le stock est insuffisant, l'item est ignore et `items_skipped` est incremente;
- le panier guest est marque `MERGED`;
- retour `200`.

Response:

```json
{
  "id": "uuid-cart-connecte",
  "status": "ACTIVE",
  "items_merged": 3,
  "items_skipped": 1,
  "total": 2799.97
}
```

## CART-007: Checkout

`POST /cart/checkout` transforme le panier actif du customer en commandes par tenant.

Request:

```json
{
  "delivery_method": "HOME",
  "address_id": "uuid-adresse",
  "pickup_info": null
}
```

Regles appliquees:

- JWT obligatoire: le checkout guest est refuse;
- `address_id` est obligatoire si `delivery_method = HOME`;
- recuperation du panier `ACTIVE` du customer;
- retour `400` si le panier est vide;
- groupement des items par `tenant_id` avec un dict Python;
- appel Tenant-service pour recuperer `tenant_name`;
- construction d'un payload order par tenant avec `items_snapshot`, livraison et subtotal;
- appel `POST {ORDER_URL}/orders` pour chaque tenant;
- si une creation d'order echoue, rollback via `DELETE {ORDER_URL}/orders/{order_id}` pour toutes les orders deja creees;
- en cas d'echec, retour `503` et le panier reste `ACTIVE`;
- si toutes les orders sont creees, le panier passe a `CHECKED_OUT`;
- retour `201`.

Response:

```json
{
  "cart_id": "uuid",
  "orders": [
    {
      "order_id": "uuid-order-1",
      "tenant_id": 1,
      "tenant_name": "BoutiqueA",
      "subtotal": 999.99,
      "status": "PENDING"
    }
  ],
  "total": 999.99
}
```

## Schema Base De Donnees

### Table `carts`

| Colonne | Type | Nullable | Notes |
| --- | --- | --- | --- |
| `id` | VARCHAR(36) | Non | Primary key |
| `user_id` | VARCHAR(36) | Oui | ID utilisateur pour panier authentifie |
| `cart_token` | VARCHAR(128) | Oui | Token unique pour panier guest |
| `status` | VARCHAR(32) | Non | `ACTIVE`, `MERGED`, `CHECKED_OUT`, `COMPLETED` |
| `created_at` | DateTime | Non | Creation |
| `updated_at` | DateTime | Non | Derniere modification |

### Table `cart_items`

| Colonne | Type | Nullable | Notes |
| --- | --- | --- | --- |
| `id` | VARCHAR(36) | Non | Primary key |
| `cart_id` | VARCHAR(36) | Non | FK vers `carts.id` |
| `tenant_id` | Integer | Non | Snapshot tenant |
| `product_id` | VARCHAR(36) | Non | ID produit catalog |
| `qty` | Integer | Non | Quantite |
| `unit_price_snapshot` | Decimal(10,2) | Non | Prix snapshot |
| `title_snapshot` | VARCHAR(255) | Non | Titre snapshot |
| `currency` | VARCHAR(8) | Non | Devise |
| `created_at` | DateTime | Non | Creation |

## Indexation

Index/contraintes en place:

```text
carts_pkey
carts_cart_token_key
uq_carts_active_user
ix_carts_status_updated_at
cart_items_pkey
ix_cart_items_cart_id
ix_cart_items_cart_product
uq_cart_items_cart_product
```

Roles:

- `carts_cart_token_key`: recherche rapide et unicite des paniers guest;
- `uq_carts_active_user`: garantit un seul panier `ACTIVE` par user authentifie;
- `ix_carts_status_updated_at`: utile pour les jobs futurs de nettoyage;
- `ix_cart_items_cart_id`: chargement rapide des items d'un panier;
- `ix_cart_items_cart_product`: recherche rapide d'un produit dans un panier.
- `uq_cart_items_cart_product`: empeche les doublons pour un meme produit dans un meme panier.

Verifier les index dans PostgreSQL:

```bash
docker exec postgres_cart psql -U multi -d multi_cart \
  -c "SELECT tablename, indexname, indexdef FROM pg_indexes WHERE tablename IN ('carts', 'cart_items') ORDER BY tablename, indexname;"
```

## Structure

```text
multi-cart/
├── alembic/
│   └── versions/
├── app/
│   ├── api/v1/
│   ├── core/
│   ├── db/
│   ├── repositories/
│   └── services/
├── tests/
├── alembic.ini
├── dockerfile
├── entrypoint.sh
└── requirements.txt
```

## Commandes Utiles

Logs:

```bash
docker compose logs -f multi_cart
```

Redemarrer:

```bash
docker compose restart multi_cart
```

Rebuilder:

```bash
docker compose build multi_cart
docker compose up -d multi_cart
```

Entrer dans le container:

```bash
docker compose exec multi_cart sh
```

Ouvrir psql:

```bash
docker exec -it postgres_cart psql -U multi -d multi_cart
```

## Notes Fonctionnelles

- Un panier guest recoit un `cart_token` au format UUID.
- Le frontend doit conserver le `cart_token` localement et le renvoyer dans le header `X-Cart-Token` pour reutiliser le panier guest.
- Pour un utilisateur authentifie, le panier est retrouve via le `user_id` extrait du JWT.
- Les items stockent des snapshots produit: tenant, produit, prix, titre, devise.
- Les prochaines evolutions naturelles sont l'ajout d'items, la mise a jour des quantites, le merge guest vers authenticated et le checkout.
