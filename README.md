# E-commerce Microservices

Projet e-commerce compose de plusieurs microservices lances avec Docker Compose.

## Services

| Service | URL locale | Description |
| --- | --- | --- |
| Frontend | http://localhost:3000 | Application web React servie par Nginx |
| User API | http://localhost:9000 | Authentification, utilisateurs, adresses |
| Tenant API | http://localhost:9001 | Boutiques / tenants |
| Catalog API | http://localhost:9002 | Categories, produits, images |
| Cart API | http://localhost:9003 | Paniers client/guest |
| Order API | http://localhost:9004 | Base du service commandes |
| Notification API | http://localhost:9005 | Notifications asynchrones SMS/email |
| RabbitMQ UI | http://localhost:15672 | Interface RabbitMQ |

RabbitMQ utilise les credentials par defaut:

```text
guest / guest
```

## Prerequis

- Docker
- Docker Compose v2

Verifier:

```bash
docker --version
docker compose version
```

## Demarrer Le Projet

Depuis la racine du projet:

```bash
cd /home/netcheyodaniel/projects/e_commerce/e-commerce
docker compose up -d --build
```

Cette commande:

- construit les images Docker locales;
- demarre PostgreSQL, Redis et RabbitMQ;
- demarre tous les microservices;
- charge les fichiers `.env.*.ci.example`;
- execute les migrations Alembic automatiquement quand `RUN_MIGRATIONS=1`.

Les fichiers d'environnement CI utilises par Docker Compose sont:

```text
.env.user.ci.example
.env.tenant.ci.example
.env.catalog.ci.example
.env.cart.ci.example
.env.order.ci.example
.env.notification.ci.example
```

## Verifier Le Demarrage

Etat des containers:

```bash
docker compose ps
```

Health checks:

```bash
curl http://localhost:9000/v1/health
curl http://localhost:9001/v1/health
curl http://localhost:9002/v1/health
curl http://localhost:9003/health
curl http://localhost:9003/v1/health
curl http://localhost:9004/health
curl http://localhost:9005/v1/health
```

Tester le panier:

```bash
curl -X POST http://localhost:9003/cart \
  -H "Content-Type: application/json" \
  -d '{}'
```

## Compte Admin Seed

Le service `multi-user` cree un compte admin au demarrage:

```text
email: admin@admin.com
password: ********
```

Ces valeurs peuvent etre surchargees avec:

```text
SEED_ADMIN_EMAIL
SEED_ADMIN_PASSWORD
```

## Postman

Deux fichiers sont prets a importer dans Postman:

```text
postman/ecommerce-local.postman_collection.json
postman/ecommerce-local.postman_environment.json
```

Dans Postman:

1. Importer la collection `ecommerce-local.postman_collection.json`.
2. Importer l'environnement `ecommerce-local.postman_environment.json`.
3. Selectionner l'environnement **E-commerce Local Docker**.
4. Lancer d'abord le dossier `Health`.

Ordre conseille pour tester un flow complet:

```text
Health
Auth & Users / Login Admin
Auth & Users / Signup Customer
Auth & Users / Login Customer
Cart / Create Guest Cart
Cart / Reuse Guest Cart
Auth & Users / Signup Owner Candidate
Auth & Users / Login Owner Candidate
Auth & Users / Become Owner
Tenant / Create Tenant
Catalog / Admin Create Category
Catalog / Owner Create Product
Cart / Add Product To Guest Cart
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

La collection stocke automatiquement les tokens et IDs utiles dans l'environnement Postman:

```text
admin_access_token
customer_access_token
owner_access_token
tenant_id
category_id
product_id
cart_id
cart_item_id
cart_token
```

Important: l'endpoint login utilise `x-www-form-urlencoded` avec les champs:

```text
username
password
```

## URLs Principales

### User

```text
GET  /v1/health
POST /v1/users/signup
POST /v1/auth/login
POST /v1/auth/refresh
GET  /v1/users/me
PATCH /v1/users/me/become-owner
```

### Tenant

```text
GET  /v1/health
POST /v1/tenants/create
GET  /v1/tenants/me
GET  /v1/tenants/{tenant_id}/public
GET  /v1/admin/tenants
GET  /v1/admin/tenants/stats
```

### Catalog

```text
GET  /v1/health
GET  /v1/categories
POST /v1/admin/categories/create
POST /v1/admin/categories/{category_id}/attributes
GET  /v1/products
POST /v1/products
GET  /v1/products/{product_id}
GET  /v1/products/me
POST /v1/products/{product_id}/images
```

### Cart

```text
GET  /health
GET  /v1/health
GET  /cart
POST /cart
POST /cart/merge
POST /cart/checkout
POST /cart/items
PATCH /cart/items/{item_id}
DELETE /cart/items/{item_id}
```

Pour reutiliser un panier guest, renvoyer le token stocke cote frontend:

```text
X-Cart-Token: <cart_token>
```

Ajouter un produit au panier:

```json
{
  "product_id": "uuid-product",
  "qty": 2
}
```

`POST /cart/items` accepte soit `Authorization: Bearer <token>`, soit `X-Cart-Token: <cart_token>`. Le service Cart appelle Catalog-service pour verifier le produit et le stock, puis copie `tenant_id`, `title`, `price` et `currency` en snapshot dans `cart_items`.

Lire le panier actif:

```text
GET /cart
Authorization: Bearer <token>
```

ou:

```text
GET /cart
X-Cart-Token: <cart_token>
```

La reponse groupe les items par tenant, recupere le nom de boutique depuis Tenant-service, puis calcule les sous-totaux par tenant et le total global.

Modifier la quantite d'un item:

```json
{
  "qty": 3
}
```

`PATCH /cart/items/{item_id}` verifie que l'item appartient bien au panier actif du customer/token courant. Si `qty` augmente, Cart-service verifie le stock en temps reel via Catalog-service. Si `qty` vaut `0`, l'item est supprime et la reponse est `204 No Content`.

Supprimer explicitement un item:

```text
DELETE /cart/items/{item_id}
```

`DELETE /cart/items/{item_id}` resout le panier actif puis supprime uniquement si l'item appartient a ce panier. La reponse attendue est `204 No Content`.

Fusionner un panier guest apres login:

```json
{
  "cart_token": "guest-cart-token"
}
```

`POST /cart/merge` requiert `Authorization: Bearer <token>`. Le service recupere le panier guest actif, recupere ou cree le panier actif du customer, fusionne les items sans depasser le stock Catalog, puis marque le panier guest en `MERGED`.

Checkout du panier authentifie:

```json
{
  "delivery_method": "PICKUP",
  "address_id": null,
  "pickup_info": {
    "note": "Pickup at store"
  }
}
```

`POST /cart/checkout` requiert `Authorization: Bearer <token>`. Le service groupe les items par tenant, cree une order par tenant dans Order-service, rollback les orders deja creees si une creation echoue, puis marque le panier en `CHECKED_OUT`.

### Order

```text
GET /health
GET /v1/health
POST /orders
GET /orders/{order_id}
POST /orders/{order_id}/confirm
POST /orders/{order_id}/ship
POST /orders/{order_id}/deliver
POST /orders/{order_id}/cancel
DELETE /orders/{order_id}
```

### Notification

```text
GET /health
GET /v1/health
POST /v1/notifications
GET /v1/notifications/{event_id}
```

Le service Notification accepte une demande, la publie dans RabbitMQ, puis un worker rend le template Mustache et envoie via SMTP ou Africa's Talking selon la configuration.

Tests Postman dedies ORD-001:

```text
postman/order-service-ord-001.postman_environment.json
postman/order-service-ord-001.postman_collection.json
```

## Commandes Utiles

Voir les logs de tous les services:

```bash
docker compose logs -f
```

Voir les logs d'un service:

```bash
docker compose logs -f multi_cart
docker compose logs -f multi_user
docker compose logs -f multi_catalog
```

Redemarrer un service:

```bash
docker compose restart multi_cart
```

Rebuilder un service:

```bash
docker compose build multi_cart
docker compose up -d multi_cart
```

Arreter le projet:

```bash
docker compose down
```

Arreter et supprimer aussi les volumes de base de donnees:

```bash
docker compose down -v
```

Attention: `docker compose down -v` supprime les donnees PostgreSQL locales.

## Bases De Donnees

Ports PostgreSQL locaux:

| Service DB | Port hote |
| --- | --- |
| postgres_user | 5433 |
| postgres_tenant | 5434 |
| postgres_catalog | 5435 |
| postgres_cart | 5436 |
| postgres_order | 5437 |

Exemple pour inspecter la DB cart:

```bash
docker exec -it postgres_cart psql -U multi -d multi_cart
```

Lister les tables:

```sql
\dt
```

## Migrations

Les migrations sont executees automatiquement par les entrypoints Docker lorsque:

```text
RUN_MIGRATIONS=1
```

Pour lancer manuellement les migrations d'un service:

```bash
docker compose exec multi_cart alembic upgrade head
docker compose exec multi_catalog alembic upgrade head
docker compose exec multi_user alembic upgrade head
docker compose exec multi_tenant alembic upgrade head
docker compose exec multi_order alembic upgrade head
```

## Depannage

Si un endpoint repond `Empty reply from server` juste apres un redemarrage, attendre quelques secondes: Uvicorn peut avoir demarre le reloader mais pas encore le processus applicatif.

Verifier les logs:

```bash
docker compose logs --tail=120 multi_cart
```

Si une migration echoue:

```bash
docker compose logs --tail=200 <service>
```

Puis relancer le service:

```bash
docker compose restart <service>
```
