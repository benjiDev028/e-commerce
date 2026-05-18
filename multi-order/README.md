# Multi Order

Service FastAPI async responsable de la creation des commandes, des snapshots
metier, du lifecycle order et de l'audit trail.

## Tables

- `orders`: commande principale, snapshot tenant, livraison/pickup, montants, statut.
- `order_items`: snapshot produits/prix, sans FK cross-service vers Catalog.
- `order_events`: historique immutable des evenements metier.

## State Machine

Flow principal:

```text
PENDING -> CONFIRMED -> SHIPPED -> DELIVERED
```

Annulation:

```text
PENDING -> CANCELLED
CONFIRMED -> CANCELLED
```

`DELIVERED` et `CANCELLED` sont des etats finaux.

## Endpoints

```text
GET    /health
GET    /v1/health
GET    /admin/orders
GET    /admin/orders/stats
POST   /orders
GET    /orders/me
GET    /orders/tenant
GET    /orders/{order_id}
PATCH  /orders/{order_id}/status
PATCH  /orders/{order_id}/cancel
POST   /orders/{order_id}/transition
POST   /orders/{order_id}/confirm
POST   /orders/{order_id}/ship
POST   /orders/{order_id}/deliver
POST   /orders/{order_id}/cancel
DELETE /orders/{order_id}
```

`POST /orders` est l'endpoint ORD-001. Il est appele par `multi-cart` pendant
`POST /cart/checkout`, avec un JWT service-to-service `type=service` et le scope
`orders:create`.

Le contrat principal utilise `items`:

```json
{
  "user_id": "uuid-customer",
  "tenant_id": 1,
  "delivery_method": "HOME",
  "address_snapshot": {
    "street": "123 Rue Principale",
    "city": "Montreal",
    "postal_code": "H1A 1A1",
    "country": "CA"
  },
  "pickup_snapshot": null,
  "currency": "USD",
  "delivery_fee": 9.99,
  "items": [
    {
      "product_id": "uuid",
      "title_snapshot": "iPhone 15 Pro",
      "unit_price_snapshot": 999.99,
      "qty": 1
    }
  ]
}
```

Le service calcule `subtotal`, `line_total` et `total`. Par compatibilite CART-07,
il accepte aussi l'ancien champ `items_snapshot`.

`DELETE /orders/{order_id}` reste disponible pour le rollback inter-service de
`multi-cart`. Il annule uniquement les commandes dont la state machine autorise
encore l'annulation.

## Roles

- `customer`: peut annuler sa propre commande en `PENDING`.
- `owner` / `admin`: peuvent confirmer, expedier, livrer et annuler une commande
  en `PENDING` ou `CONFIRMED`.
- `DELIVERED` ne peut plus etre annule.

Les roles sont lus depuis le JWT emis par Identity service.

## ORD-003

`GET /orders/me` liste les commandes du customer connecte, tous tenants
confondus. Les resultats sont tries par date decroissante et pagines.

Query supportee:

```text
status=PENDING|CONFIRMED|SHIPPED|DELIVERED|CANCELLED
page=1
limit=10
```

Postman:

- `postman/order-service-ord-003.postman_environment.json`
- `postman/order-service-ord-003.postman_collection.json`

## ORD-004

`GET /orders/tenant` liste les commandes recues par le tenant de l'owner
connecte. Le `tenant_id` vient uniquement du JWT owner, jamais d'un query param.

Query supportee:

```text
status=PENDING|CONFIRMED|SHIPPED|DELIVERED|CANCELLED
page=1
limit=20
sort=newest|oldest
```

Postman:

- `postman/order-service-ord-004.postman_environment.json`
- `postman/order-service-ord-004.postman_collection.json`

## ORD-005

`PATCH /orders/{order_id}/status` applique la machine d'etat stricte des
commandes et journalise chaque transition dans `order_events`.

Transitions autorisees:

```text
PENDING -> CONFIRMED      owner, admin
CONFIRMED -> SHIPPED      owner, admin
SHIPPED -> DELIVERED      owner, admin
PENDING -> CANCELLED      owner, admin, customer proprietaire
CONFIRMED -> CANCELLED    admin uniquement
```

Toute autre transition retourne `400 Bad Request`.

Postman:

- `postman/order-service-ord-005.postman_environment.json`
- `postman/order-service-ord-005.postman_collection.json`

## ORD-006

`PATCH /orders/{order_id}/cancel` annule une commande avec une raison
obligatoire et journalise l'evenement `CANCELLED`.

Regles d'annulation:

```text
customer -> PENDING uniquement, commande propre au customer
owner    -> PENDING ou CONFIRMED, commande de son tenant
admin    -> PENDING, CONFIRMED ou SHIPPED
```

`DELIVERED` et une commande deja `CANCELLED` retournent `400 Bad Request`.
Quand l'annulation arrive apres paiement (`CONFIRMED` ou `SHIPPED`), l'event
marque le refund comme `pending_payment_service` pour le branchement futur avec
Payment-service.

Postman:

- `postman/order-service-ord-006.postman_environment.json`
- `postman/order-service-ord-006.postman_collection.json`

## ORD-007

`GET /admin/orders` liste toutes les commandes de la plateforme pour les admins.
Les filtres sont optionnels et cumulables.

Query supportee:

```text
tenant_id=1
user_id=uuid
status=PENDING|CONFIRMED|SHIPPED|DELIVERED|CANCELLED
from=2026-01-01
to=2026-05-11
page=1
limit=20
```

Le filtre de periode est inclusif sur les dates fournies. Seul le role `admin`
peut acceder a cette vue.

Postman:

- `postman/order-service-ord-007.postman_environment.json`
- `postman/order-service-ord-007.postman_collection.json`

## ORD-008

`GET /admin/orders/stats` retourne le widget de statistiques commandes du
dashboard admin.

Query supportee:

```text
from=2026-05-01
to=2026-05-31
```

La periode filtre les counts par statut et le CA brut des commandes
`DELIVERED`. `late_orders` compte les commandes encore `CONFIRMED` depuis plus
de 3 jours, en attente d'expedition.

Postman:

- `postman/order-service-ord-008.postman_environment.json`
- `postman/order-service-ord-008.postman_collection.json`

## Postman

Fichiers dedies:

- `postman/order-service-ord-001.postman_environment.json`
- `postman/order-service-ord-001.postman_collection.json`

La collection genere automatiquement un JWT service-to-service HS256 a partir
des variables d'environnement Postman.
