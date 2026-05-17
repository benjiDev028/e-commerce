# CART-005 Checklist

Ticket: suppression explicite d'un item du panier.

## Scope

- [x] Service concerne: `multi-cart`.
- [x] Endpoint ajoute: `DELETE /cart/items/{item_id}`.
- [x] Action distincte de `PATCH /cart/items/{item_id}` avec `qty = 0`.
- [x] Auth supportee via JWT customer.
- [x] Guest flow supporte via `X-Cart-Token`.

## Resolution Et Ownership

- [x] Le panier actif est resolu via `user_id` ou `cart_token`.
- [x] Retour `404` si aucun panier actif n'est trouve.
- [x] Requete item stricte: `item_id` + `cart_id`.
- [x] Retour `404` si l'item est absent ou n'appartient pas au panier actif.

## Suppression

- [x] Suppression de l'item.
- [x] Retour `204 No Content`.

## Validation Locale

- [x] Compilation Python: `python3 -m py_compile`.
- [x] Test manuel Docker guest: mauvais panier retourne `404`.
- [x] Test manuel Docker guest: suppression owner retourne `204`.
- [x] Test manuel Docker guest: suppression repetee retourne `404`.
- [x] Test manuel Docker auth: suppression avec Bearer retourne `204`.
- [x] Postman mis a jour avec `Remove Guest Cart Item`.
- [x] Postman mis a jour avec `Remove Auth Cart Item`.
- [x] README racine mis a jour.
- [x] README `multi-cart` mis a jour.
