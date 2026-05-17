# CART-007 Checklist

Ticket: checkout du panier actif.

## Scope

- [x] Service principal concerne: `multi-cart`.
- [x] Endpoint ajoute: `POST /cart/checkout`.
- [x] Checkout guest refuse.
- [x] Integration Order-service via HTTP.
- [x] Rollback des orders deja creees en cas d'echec.

## Request

- [x] Body attendu:

```json
{
  "delivery_method": "HOME",
  "address_id": "uuid-adresse",
  "pickup_info": null
}
```

- [x] `delivery_method` limite a `HOME` ou `PICKUP`.
- [x] `address_id` obligatoire si `delivery_method = HOME`.
- [x] JWT obligatoire.

## Logique Metier

- [x] Extraction du `user_id` depuis le JWT.
- [x] Retour `401` si aucun JWT valide n'est fourni.
- [x] Recuperation du panier `ACTIVE` du customer.
- [x] Retour `400` si le panier est vide.
- [x] Groupement des items par `tenant_id` en Python.
- [x] Recuperation de `tenant_name` via Tenant-service.
- [x] Construction du payload Order avec `items_snapshot`, livraison et subtotal.
- [x] Creation d'une order par tenant via `POST {ORDER_URL}/orders`.
- [x] Conservation des `order_id` crees.
- [x] En cas d'erreur Order-service, rollback via `DELETE {ORDER_URL}/orders/{order_id}`.
- [x] En cas d'erreur, retour `503` et panier conserve actif.
- [x] Si toutes les orders sont creees, panier marque `CHECKED_OUT`.
- [x] Retour `201`.

## Response

- [x] Response expose:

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

## Validation Locale

- [x] Compilation Python: `python3 -m py_compile`.
- [x] Test manuel Docker: checkout guest retourne `401`.
- [x] Test manuel Docker: panier vide retourne `400`.
- [x] Test manuel Docker: checkout multi-tenant retourne `201`.
- [x] Test manuel Docker: une order est creee par tenant.
- [x] Test manuel Docker: apres succes, le panier n'est plus `ACTIVE`.
- [x] Test manuel Docker: erreur Order-service retourne `503`.
- [x] Test manuel Docker: apres rollback, le panier reste `ACTIVE` avec ses items.
- [x] Postman mis a jour avec `Checkout Auth Cart`.
- [x] README racine mis a jour.
- [x] README `multi-cart` mis a jour.
