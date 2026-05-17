# CART-006 Checklist

Ticket: fusion du panier guest vers le panier utilisateur au login.

## Scope

- [x] Service concerne: `multi-cart`.
- [x] Endpoint ajoute: `POST /cart/merge`.
- [x] JWT obligatoire pour identifier le panier cible du customer.
- [x] Le panier guest est identifie par `cart_token`.

## Request

- [x] Body attendu:

```json
{
  "cart_token": "guest-cart-token"
}
```

- [x] Header attendu:

```text
Authorization: Bearer <ACCESS_TOKEN>
```

## Logique Metier

- [x] Extraction du `user_id` depuis le JWT.
- [x] Retour `401` si aucun JWT valide n'est fourni.
- [x] Recherche du panier guest `cart_token + ACTIVE`.
- [x] Retour `404` si le panier guest est absent.
- [x] Recuperation ou creation du panier user `user_id + ACTIVE`.
- [x] Parcours des items du panier guest.
- [x] Verification du stock via Catalog-service pour chaque item.
- [x] Si produit deja present dans le panier user, addition des quantites.
- [x] Si produit absent du panier user, insertion d'un nouvel item.
- [x] Les nouveaux items conservent les snapshots du guest.
- [x] Si stock insuffisant, l'item est ignore.
- [x] `items_merged` compte les lignes fusionnees.
- [x] `items_skipped` compte les lignes ignorees.
- [x] Le panier guest est marque `MERGED`.

## Response

- [x] Retour HTTP `200`.
- [x] Response expose:

```json
{
  "id": "uuid-cart-connecte",
  "status": "ACTIVE",
  "items_merged": 3,
  "items_skipped": 1,
  "total": 2799.97
}
```

## Validation Locale

- [x] Compilation Python: `python3 -m py_compile`.
- [x] Test manuel Docker: merge standard retourne `200`.
- [x] Test manuel Docker: item guest fusionne retourne `items_merged=1`.
- [x] Test manuel Docker: panier guest marque `MERGED` et n'est plus recupere comme actif.
- [x] Test manuel Docker: stock insuffisant retourne `items_skipped=1`.
- [x] Test manuel Docker: sans JWT retourne `401`.
- [x] Test manuel Docker: guest absent retourne `404`.
- [x] Postman mis a jour avec `Merge Guest Cart Into Auth Cart`.
- [x] README racine mis a jour.
- [x] README `multi-cart` mis a jour.
