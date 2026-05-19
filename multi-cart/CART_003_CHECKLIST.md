# CART-003 Checklist

Ticket: lecture du panier actif avec items groupes par tenant.

## Scope

- [x] Service concerne: `multi-cart`.
- [x] Endpoint ajoute: `GET /cart`.
- [x] Auth supportee via JWT customer.
- [x] Guest flow supporte via `X-Cart-Token`.
- [x] Aucun JOIN complexe ajoute pour le regroupement tenant.

## Resolution Du Panier

- [x] Si JWT present, le `user_id` est extrait du token.
- [x] Si pas de JWT, le service utilise `X-Cart-Token`.
- [x] Recherche du panier `ACTIVE` par `user_id` pour un customer authentifie.
- [x] Recherche du panier `ACTIVE` par `cart_token` pour un guest.
- [x] Retour `404` si aucun panier actif n'est trouve.

## Chargement Des Items

- [x] Les items sont charges via `cart_id`.
- [x] La requete SQL reste simple: `SELECT cart_items WHERE cart_id = ?`.
- [x] Les items sont groupes en memoire avec un dict Python par `tenant_id`.

## Integration Tenant-Service

- [x] Variable d'environnement ajoutee: `TENANT_URL`.
- [x] Appel effectue: `GET {TENANT_URL}/tenants/{tenant_id}/public`.
- [x] `tenant_name` est recupere depuis Tenant-service.
- [x] Retour `404` si Tenant-service ne trouve pas le tenant actif.
- [x] Retour `502` si Tenant-service est indisponible ou renvoie une erreur non metier.

## Calculs

- [x] `item.subtotal = unit_price_snapshot * qty`.
- [x] `tenant.subtotal = somme des sous-totaux des items du tenant`.
- [x] `cart.total = somme des sous-totaux par tenant`.
- [x] Le total est arrondi a 2 decimales.
- [x] La devise globale est exposee dans `currency`.

## Response

- [x] Retour HTTP `200`.
- [x] Response expose:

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

## Validation Locale

- [x] Compilation Python: `python3 -m py_compile`.
- [x] Test manuel Docker: `GET /cart` guest retourne `200`.
- [x] Test manuel Docker: `GET /cart` customer authentifie retourne `200`.
- [x] Test manuel Docker: les items sont groupes par tenant.
- [x] Test manuel Docker: `tenant_name` est recupere depuis Tenant-service.
- [x] Test manuel Docker: `subtotal` tenant et `total` global sont calcules.
- [x] Test manuel Docker: sans JWT ni `X-Cart-Token`, retour `404`.
- [x] Postman mis a jour avec `Get Active Guest Cart`.
- [x] Postman mis a jour avec `Get Active Auth Cart`.
- [x] README racine mis a jour.
- [x] README `multi-cart` mis a jour.
