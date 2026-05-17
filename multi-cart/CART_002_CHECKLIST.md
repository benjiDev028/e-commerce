# CART-002 Checklist

Ticket: ajout d'un produit au panier.

## Scope

- [x] Service concerne: `multi-cart` uniquement.
- [x] Endpoint ajoute: `POST /cart/items`.
- [x] Auth supportee via JWT customer.
- [x] Guest flow supporte via `X-Cart-Token`.
- [x] Aucun champ critique produit n'est accepte depuis le body.

## Request

- [x] Body attendu:

```json
{
  "product_id": "uuid-product",
  "qty": 2
}
```

- [x] `product_id` valide comme UUID.
- [x] `qty` obligatoire et strictement positif.

## Resolution Du Panier

- [x] Si JWT present, le `user_id` est extrait du token.
- [x] Si pas de JWT, le service utilise `X-Cart-Token`.
- [x] Recherche du panier `ACTIVE` par `user_id` pour un customer authentifie.
- [x] Recherche du panier `ACTIVE` par `cart_token` pour un guest.
- [x] Retour `404` si aucun panier actif n'est trouve.

## Integration Catalog-Service

- [x] Variable d'environnement ajoutee: `CATALOG_URL`.
- [x] Appel effectue: `GET {CATALOG_URL}/products/{product_id}`.
- [x] Retour `404` si Catalog renvoie produit absent.
- [x] Retour `404` si `status != ACTIVE`.
- [x] Retour `400` si le stock est insuffisant.
- [x] Retour `502` si Catalog-service est indisponible ou renvoie une erreur non metier.

## Snapshot Produit

- [x] `tenant_id` copie depuis la reponse Catalog-service.
- [x] `unit_price_snapshot` copie depuis `price`.
- [x] `title_snapshot` copie depuis `title`.
- [x] `currency` copie depuis Catalog-service.
- [x] Le body de la requete ne permet pas d'injecter `tenant_id`, `price`, `title` ou `currency`.

## Persistance

- [x] `cart_items.tenant_id` est un entier pour matcher Catalog/Tenant.
- [x] Contrainte unique ajoutee: `uq_cart_items_cart_product`.
- [x] Migration Alembic ajoutee: `002_cart_item_product_unique.py`.
- [x] Si le produit n'existe pas dans le panier, insertion d'une nouvelle ligne.
- [x] Si le produit existe deja, increment de `qty`.
- [x] La quantite incrementee est revalidee contre le stock.

## Response

- [x] Retour HTTP `201` sur insertion.
- [x] Retour HTTP `201` sur increment de ligne existante.
- [x] Response expose:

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

## Validation Locale

- [x] Compilation Python: `python3 -m py_compile`.
- [x] Migration Alembic appliquee sur PostgreSQL Docker.
- [x] Test manuel guest: creation panier puis ajout produit.
- [x] Test manuel increment: meme produit, meme ligne, quantite augmentee.
- [x] Test manuel stock insuffisant: retour `400`.
- [x] Test manuel panier absent: retour `404`.
- [x] Test manuel produit absent: retour `404`.
- [x] Postman mis a jour avec les requetes CART-002.
- [x] README racine mis a jour.
- [x] README `multi-cart` mis a jour.

## Note Frontend

Le frontend peut gerer l'incrementation cote UI, mais le backend conserve quand meme la regle d'integrite: un seul item par `(cart_id, product_id)` et increment automatique si le produit existe deja.
