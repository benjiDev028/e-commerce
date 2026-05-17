# CART-004 Checklist

Ticket: modification de quantite d'un item existant.

## Scope

- [x] Service concerne: `multi-cart`.
- [x] Endpoint ajoute: `PATCH /cart/items/{item_id}`.
- [x] Auth supportee via JWT customer.
- [x] Guest flow supporte via `X-Cart-Token`.

## Request

- [x] Body attendu:

```json
{
  "qty": 3
}
```

- [x] `qty` obligatoire.
- [x] `qty >= 0`.

## Resolution Et Ownership

- [x] Le panier actif est resolu via `user_id` ou `cart_token`.
- [x] Retour `404` si aucun panier actif n'est trouve.
- [x] L'item est charge par `item_id`.
- [x] Ownership verifie: `cart_item.cart_id` doit correspondre au panier actif.
- [x] Retour `404` si l'item est absent ou n'appartient pas a ce panier.

## Suppression

- [x] Si `qty == 0`, suppression de l'item.
- [x] Retour `204 No Content` apres suppression.

## Mise A Jour

- [x] Si `qty > ancienne qty`, appel Catalog-service.
- [x] Verification stock en temps reel: `stock >= nouvelle qty`.
- [x] Retour `400` si stock insuffisant.
- [x] Si `qty <= ancienne qty`, update sans appel stock.
- [x] Update effectue: `cart_item.qty = qty`.
- [x] Retour `200` avec item et `subtotal`.

## Validation Locale

- [x] Compilation Python: `python3 -m py_compile`.
- [x] Test manuel Docker guest: update quantite retourne `200`.
- [x] Test manuel Docker guest: `qty=0` retourne `204`.
- [x] Test manuel Docker auth: update quantite retourne `200`.
- [x] Test manuel Docker auth: `qty=0` retourne `204`.
- [x] Test manuel Docker: stock insuffisant retourne `400`.
- [x] Test manuel Docker: item d'un autre panier retourne `404`.
- [x] Postman mis a jour avec update/suppression guest.
- [x] Postman mis a jour avec update/suppression auth.
- [x] README racine mis a jour.
- [x] README `multi-cart` mis a jour.
