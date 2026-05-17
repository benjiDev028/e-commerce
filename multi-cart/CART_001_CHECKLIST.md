# CART-001 Checklist - Create Or Get Cart

Objectif du ticket: permettre a un customer connecte ou a un guest de creer ou recuperer son panier actif.

Statuts:

- `[x]` traite et valide
- `[~]` traite partiellement ou a clarifier
- `[ ]` non traite

## Scope Et Contraintes

- [x] Toucher uniquement le service `multi-cart` pour CART-001.
- [x] Ne pas coordonner avec d'autres services sauf validation JWT via `multi-user`.
- [~] Dependence CART-000: a confirmer cote merge fonctionnel. Le service cart demarre et migre, mais cette checklist ne valide pas l'etat Git/merge de CART-000.
- [x] CART-002 hors scope: ajout produit au panier non implemente ici.
- [x] Regle CART-002 documentee: lors de l'ajout produit, appeler Catalog-service et copier `tenant_id`, `price`, `title` en snapshot dans `cart_items`.
- [x] Ne jamais faire confiance au body pour les snapshots produit. A appliquer dans CART-002.

## API CART-001

Endpoint cible:

```text
POST /cart
```

- [x] Endpoint expose par `multi-cart/app/api/v1/cart_router.py`.
- [x] Endpoint accepte un JWT optionnel.
- [x] Endpoint accepte les guests sans JWT.
- [x] Retourne un schema `CartRead`.
- [x] Retourne `201 Created` quand un panier est cree.
- [x] Retourne `200 OK` quand un panier actif existant est retrouve.

## Logique Authentifiee

Regle ticket:

```text
Si JWT present -> extraire user_id
SELECT cart WHERE user_id=? AND status='ACTIVE'
Si trouve -> return 200 avec panier existant
Si absent -> INSERT nouveau cart
Return 201
```

- [x] JWT lu depuis `Authorization: Bearer <token>`.
- [x] JWT decode avec `JWT_SECRET`, `JWT_ISSUER`, `JWT_AUDIENCE`.
- [x] Le claim `sub` est extrait comme `user_id`.
- [x] Le token doit etre de type `access`.
- [x] Si le token est valide, `cart.user_id` est renseigne.
- [x] Recherche panier actif par `user_id` et `status='ACTIVE'`.
- [x] Creation d'un nouveau panier authentifie si aucun panier actif n'existe.
- [x] Retour du meme panier au deuxieme appel avec le meme JWT.

Validation locale:

```text
auth1 id= c11c37b2-a3be-49df-94ea-ecf05069d364 user_id= 2c47b0f0-db4a-4ff4-8e3f-8f923502c6c0 cart_token= None
auth2 id= c11c37b2-a3be-49df-94ea-ecf05069d364 user_id= 2c47b0f0-db4a-4ff4-8e3f-8f923502c6c0 cart_token= None
```

Conclusion: flux authentifie valide.

## Logique Guest

Regle ticket:

```text
Si pas de JWT -> guest flow (cart_token)
SELECT cart WHERE cart_token=? AND status='ACTIVE'
Si trouve -> return 200 avec panier existant
Si absent -> INSERT nouveau cart
Si guest -> generer cart_token = str(uuid4())
Return 201
```

- [x] Sans JWT, le service bascule en guest flow.
- [x] Un `cart_token` est genere pour un nouveau panier guest.
- [x] Le `cart_token` est retourne dans la reponse.
- [x] Le panier guest est cree avec `user_id = null`.
- [x] La recherche repository par `cart_token` et `status='ACTIVE'` existe.
- [x] Le router lit le token guest existant via le header `X-Cart-Token`.
- [x] Reutilisation du panier guest complete cote API.

Point important:

Le router genere un nouveau `cart_token` uniquement quand aucun JWT n'est present et qu'aucun panier actif n'est trouve via `X-Cart-Token`. Le frontend doit stocker ce token en localStorage et le renvoyer dans le header `X-Cart-Token`.

Validation locale:

```text
guest first status=201
guest first id=bbcc5053-210d-4a6e-b636-5208c8af7852 token=13c37df1-5726-4311-b6f9-e39810da1482
guest reuse status=200
guest reuse id=bbcc5053-210d-4a6e-b636-5208c8af7852 same=yes
```

Conclusion: creation guest et reutilisation guest validees.

Comportement choisi:

- [x] Si `X-Cart-Token` est present et pas de JWT, chercher le panier actif existant par ce token.
- [x] Si trouve, retourner `200`.
- [x] Si absent ou non fourni, generer un nouveau token cote serveur et creer un nouveau panier guest.
- [x] Mettre a jour Postman avec le header `X-Cart-Token: {{cart_token}}`.
- [x] Si JWT et `X-Cart-Token` sont tous les deux presents, le JWT gagne et le flow authentifie est utilise.

## Status Codes

- [x] Creation guest: `201 Created`.
- [x] Creation auth: `201 Created`.
- [x] Recuperation panier auth existant: `200 OK`.
- [x] Recuperation panier guest existant via `X-Cart-Token`: `200 OK`.

## Database Et Migrations

- [x] Table `carts` creee par Alembic.
- [x] Table `cart_items` creee par Alembic.
- [x] Table `alembic_version` presente.
- [x] Migration initiale: `000_initial_cart_tables`.
- [x] Migration index: `001_add_cart_indexes`.
- [x] `alembic upgrade head` passe dans Docker.

Tables attendues:

```text
public.alembic_version
public.carts
public.cart_items
```

## Indexation

- [x] `carts_pkey` sur `carts.id`.
- [x] `carts_cart_token_key` unique sur `carts.cart_token`.
- [x] `uq_carts_active_user` unique partiel sur `carts.user_id WHERE status='ACTIVE'`.
- [x] `ix_carts_status_updated_at` pour futurs nettoyages.
- [x] `cart_items_pkey` sur `cart_items.id`.
- [x] `ix_cart_items_cart_id` pour charger les items d'un panier.
- [x] `ix_cart_items_cart_product` pour futures recherches produit dans panier.

## Docker

- [x] `multi_cart` defini dans `docker-compose.yml`.
- [x] `postgres_cart` defini dans `docker-compose.yml`.
- [x] `multi_cart` charge `.env.cart.ci.example`.
- [x] `RUN_MIGRATIONS=1` active les migrations au demarrage.
- [x] `multi_cart` expose le port `9003`.
- [x] Health endpoints disponibles:

```text
GET /health
GET /v1/health
```

Validation locale:

```text
GET http://localhost:9003/health -> 200
GET http://localhost:9003/v1/health -> 200
POST http://localhost:9003/cart -> 201
```

## Postman

- [x] Collection creee: `postman/ecommerce-local.postman_collection.json`.
- [x] Environnement cree: `postman/ecommerce-local.postman_environment.json`.
- [x] Requete `Cart / Create Guest Cart` presente.
- [x] Requete `Cart / Reuse Guest Cart` presente.
- [x] Requete `Cart / Create Auth Cart` presente.
- [x] Variables `cart_id` et `cart_token` stockees apres creation guest.
- [x] Variable `customer_access_token` utilisee pour creation auth.
- [x] Test Postman de reutilisation guest avec `X-Cart-Token`.

## Tests Manuels Recommandes

### Health

```bash
curl http://localhost:9003/health
curl http://localhost:9003/v1/health
```

### Guest Create

```bash
curl -X POST http://localhost:9003/cart \
  -H "Content-Type: application/json" \
  -d '{}'
```

Attendu:

- `201`
- `user_id = null`
- `cart_token != null`
- `status = ACTIVE`

### Guest Reuse

```bash
CART_TOKEN="<CART_TOKEN>"

curl -X POST http://localhost:9003/cart \
  -H "Content-Type: application/json" \
  -H "X-Cart-Token: $CART_TOKEN" \
  -d '{}'
```

Attendu:

- `200`
- meme `id` que le panier guest initial
- meme `cart_token`
- `user_id = null`

### Auth Create Or Get

```bash
TOKEN="<ACCESS_TOKEN>"

curl -X POST http://localhost:9003/cart \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{}'
```

Attendu premier appel:

- `201` si aucun panier actif
- `user_id != null`
- `cart_token = null`

Attendu deuxieme appel:

- `200`
- meme `id`
- meme `user_id`

## Resultat Global CART-001

- [x] Flux authentifie: traite et valide.
- [x] Creation guest: traitee et validee.
- [x] Recuperation guest par `cart_token`: traitee et validee via `X-Cart-Token`.
- [x] Docker + migrations: traite et valide.
- [x] Health endpoints: traite et valide.
- [x] Postman: collection et environnement disponibles.

Verdict:

```text
CART-001 est complet pour le create/get cart guest et authentifie.
```
