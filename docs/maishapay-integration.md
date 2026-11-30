# Intégration MaishaPay — v2 (Mobile Money) + v3 (Carte) — rapport d'intégration

> Version 1.0 — **payloads vérifiées contre la vraie sandbox** (clés de test `MP-SBPK-*`, `gatewayMode "0"`), le 06-09-2026.
> Remplace l'intégration v1.0 (`POST /payment/rest/vers1.0/merchant`, MPESA seul, synchrone) et l'ancien Checkout v1 (`/webhook/maishapay`).

---

## 1. État de la migration

| | v1 (supprimé) | v2 mobile money | v3 carte |
|---|---|---|---|
| Endpoint | `/payment/rest/vers1.0/merchant` + `/payment/rest/vers1.0/merchant/checkout` | `POST /api/collect/v2/store/mobileMoney` | `POST /api/collect/v3/store/card` |
| Opérateurs | MPESA uniquement, synchrone (bloquant 120 s) | AIRTEL, ORANGE, MPESA, MTN — push USSD immédiat, **callback POST** | Carte toute marque — **`paymentPage` réutilisable**, **callback GET** + **Transaction Lookup** |
| Confirmation | connexion ouverte | callback POST | callback GET **vérifié** par lookup serveur |

**Résultats vérifiés en sandbox réelle** (collecteurs finaux, vraies clés) :

| Appel | Réponse sandbox | Interprétation |
|---|---|---|
| Mobile `AIRTEL` + `+243991234567` | 200, `transactionStatus` `SUCCESS`, `transactionId` 267129, frais 68 CDF calculés | push accepté → notre code garde **PENDING**, confirmé ensuite par callback. Lookup de cette tx → `SUCCESS` → **PAID** ✅ |
| Carte `VISA`, sans numéro de carte | 202, `PENDING`, **`paymentPage`** `…/api/collect/v3/postRedirectionRequest/267130` | lien CyberSource réutilisable. Tant que non finalisée → lookup `PENDING` (correct, fail-safe) ✅ |

> **Gardé PRIVATE** : la clé de test n'est pas dupliquée en clair dans le dépôt (un seul `.env.payment.ci.example` gitignoré avec les vraies clés ; le fichier `.env.*.example` suivi au root contient des valeurs `<REDACTED>`). Jamais de PAN/CVV : la saisie de la carte se fait **sur la page CyberSource**, `raw_request` est systématiquement `redacted`.

---

## 2. Payloads officielles (vérifiées)

### Mobile Money — v2

```
POST https://marchand.maishapay.online/api/collect/v2/store/mobileMoney
```
```json
{
  "transactionReference": "pay-<uuid>",
  "order": {
    "amount": "1500",
    "currency": "CDF",
    "customerFullName": "Jean Dupont",
    "customerEmailAdress": "jean@email.com"
  },
  "paymentChannel": {
    "channel": "MOBILEMONEY",
    "provider": "AIRTEL",
    "walletID": "+24399XXXXXXX",
    "callbackUrl": "https://<domaine-public>/v1/payments/callback/mobile-money"
  }
}
```

**Règles constatées**
- `channel` = `"MOBILEMONEY"` (un seul mot, majuscules). `provider` = `AIRTEL` | `ORANGE` | `MPESA` | `MTN`.
- `walletID` : format E.164 `+243…`. **Doit correspondre à l'opérateur** (« Veuillez renseigner un numéro correspondant au provider X » sinon). En prod, choisir le provider selon le préfixe du numéro du client.
- MTN peut répondre « Commission not configured » → dépend du compte marchand.
- Réponse initiale : 200/202 + `transactionStatus` `SUCCESS` ou `PENDING` + `transactionId`, `originatingTransactionId` (notre ref), et `order.cost = { amount, frais, total, currency }` (à afficher au client).

### Carte — v3

```
POST https://marchand.maishapay.online/api/collect/v3/store/card
```
```json
{
  "transactionReference": "pay-<uuid>",
  "order": {
    "amount": "1",
    "currency": "USD",
    "customerFirstname": "Joe",
    "customerLastname": "Doe",
    "customerAddress": "1 Crystal Palace",
    "customerCity": "Kinshasa",
    "customerPhoneNumber": "+24381XXXXXXX",
    "customerEmailAdress": "joe@email.com"
  },
  "paymentChannel": {
    "channel": "CARD",
    "provider": "VISA",
    "callbackUrl": "https://<domaine-public>/v1/payments/callback/card"
  }
}
```
**Aucune donnée de carte dans la requête** — la saisie se fait sur la `paymentPage` (CyberSource). Réponse : 202, `transactionStatus` `PENDING`, **`paymentPage`** (lien réutilisable : envoyé par email pour le paiement à la livraison, ou redirection immédiate pour PAY_NOW).

Callback GET : `?status=200&description=APPROVED&transactionRefId=…&operatorRefId=…` (échec : `DECLINED`/`CANCELED`).

---

## 3. Transaction Lookup (vérification serveur)

```
POST https://marchand.maishapay.online/api/transaction/rest/v2/check?useRef=1
```
```json
{
  "gatewayMode": 1,
  "publicApiKey": "MP-…",
  "secretApiKey": "MP-…",
  "transactionId": "<NOTRE ref — originatingTransactionId>"
}
```
- `?useRef=1` : recherche **par notre référence** (sinon par l'ID MaishaPay).
- Réponse : `{ transaction_type, status_code, transactionStatus, transactionId, originatingTransactionId, order:{…, cost}, paymentChannel, walletID, timestamps }`.
- **`transactionStatus` `SUCCESS` = paiement validé** (notre `verify()` le classe **PAID** ; `PENDING` = pas encore finalisé → reste PENDING ; `FAILED`/`DECLIN` = refus).
- **Fail-safe** : si le lookup est indisponible (réseau, chemin), le paiement **reste PENDING** — on ne marque jamais PAID ni FAILED sur un lookup défaillant.
- Validation réelle : carte non finalisée → lookup `PENDING` ✅ ; mobile auto-complétée → lookup `SUCCESS` → `PAID` ✅ (les deux formats `gatewayMode` "0"/0 passent).

---

## 4. Flux « paiement à la livraison » (lien email)

| Méthode | Lien envoyé par email | Au clic |
|---|---|---|
| Carte | `paymentPage` (généré à la commande, stocké `payment_page_url`) | redirige vers CyberSource ; callback GET + lookup confirment |
| Mobile money | **notre lien** `{FRONTEND_URL}/paiement/{token}` | notre page `/paiement/:token` → `POST …/initiate` → push v2 à cet instant |

- Route publique : `GET /v1/payments/paiement/{token}` (données + statut, sans auth), `POST /v1/payments/paiement/{token}/initiate` (idempotent ; retry → nouvelle `transaction_reference` suffixée `-{n}`).
- Emails : template `payment_link` (+ `payment_link_owner`), variables `payment_link`, `amount`, `currency`, `expires_days`.

---

## 5. Callbacks côté service (multi-payment)

| Callback | Méthode | Matching | Déclenchement |
|---|---|---|---|
| `/v1/payments/callback/mobile-money` | POST | `transactionReference` (ou `transactionId`) → `payment.transaction_reference`/`provider_reference` | `_confirm_payment` → `payment.completed` → auto-confirmation commande (multi-order) |
| `/v1/payments/callback/card` | GET | `transactionRefId` retrouvé **dans l'un ou l'autre** (notre ref ou l'ID MaishaPay) | **toujours** `verify()` (lookup) avant de marquer PAID |

- Single-writer : `_confirm_payment` est l'unique autrice de `UNPAID/PENDING → PAID` + `payment.completed` (pas de double publication).
- Un callback GET altéré (ou un lookup défaillant) ne peut pas créer de faux paiement : il reste PENDING.

---

## 6. Configuration & déploiement

Valeurs attendues en prod (`.env.payment` ou environnement) :

| Variable | Valeur prod | Notes |
|---|---|---|
| `MAISHAPAY_BASE_URL` | `https://marchand.maishapay.online/api` | inchangée |
| `MAISHAPAY_GATEWAY_MODE` | `1` | `0` sandbox |
| `MAISHAPAY_LOOKUP_PATH` | `/transaction/rest/v2/check` | configurable |
| `PAYMENT_LINK_BASE_URL` | **URL publique réelle** du service payment (ex. `https://pay.<domaine>`) | **Critique** : la sandbox valide `callbackUrl` (`validation.url`) — le placeholder `<url-publique-du-service-payment>` du `.env` de dev est refusé en sandbox. Sans URL publique, les callbacks MaishaPay ne peuvent pas nous joindre. |
| `FRONTEND_URL` | URL publique du front (lien `/paiement/{token}` et `returnUrl`) | |

- Les endpoints v1 (`/webhook/maishapay`, `/v1/payments/pay/{token}`) sont **supprimés** → 404.
- Migration appliquée : `004_add_payment_v2v3_fields` (colonnes `transaction_reference`, `payment_page_url`, `raw_request`, `raw_response`).

---

## 7. Vérifications effectuées

- [x] Collecteurs v2/v3 → vrai sandbox : 202 + `paymentPage` (carte), 200 + `transactionId` (mobile).
- [x] Transaction Lookup réel : HTTP 200, classification `SUCCESS→PAID`, `PENDING→PENDING`, fail-safe sur lookup défaillant.
- [x] App multi-payment : `/v1/health` ok, appels reload sans traceback, callbacks POST/GET → 200, v1 → 404.
- [x] Frontend : `CI=false npm run build` → ok (checkout PAY_NOW carte → `payment_page_url` → redirection auto ; garde-fous « carte indisponible » retirés).
- [x] aucun secret en clair ; probes temporaires supprimées.

---

## 7bis. Tests réels du 05-09 — correctifs après le premier E2E

**Symptôme** : paiements mobiles SUCCESS sur le dashboard MaishaPay (tous opérateurs) mais **PENDING chez nous** ; carte PENDING sans `paymentPage` ; lien livraison → **404**.

**Causes racines identifiées et corrigées** :

1. **Runtime `.env` incorrect** : le `docker-compose` chargeait `.env.payment.ci.example` (root, tracké, clés `<REDACTED>` **malformées** + `PAYMENT_LINK_BASE_URL` placeholder `<url-publique-du-service-payment>`). Or un placeholder est refusé par la sandbox via la validation `callbackUrl` (`validation.url`) → initiation réseau avec des clés invalides → rejet avalé.
   → **Fix** : cours le service avec les vraies clés de test (`MAISHAPAY_PUBLIC_KEY=MP-SBPK-…`) et `PAYMENT_LINK_BASE_URL=https://payment.multimart.app` via `.env.payment.local` (gitignoré). Le `docker-compose` charge maintenant `${PAYMENT_ENV_FILE:-.env.payment.local}` (le CI crée déjà `.env.payment.local`).
2. **Erreurs applicatives avalées** : un 400/validation MaishaPay devenait un `PENDING` silencieux sans `provider_reference` ni `payment_page_url` → le paiement restait PENDING à vie.
   → **Fix** : `MaishaPayClient.raise_for_app_error` (levée dès `status_code ≥ 400`, les deux formes d'enveloppe) + `unwrap` tolérant aux réponses non-dict (lookup sur référence inconnue renvoie une liste).
3. **Pas de réconciliation** : un paiement PENDING dans la vraie vie est confirmé par callback entrant ; sans callback joignable en dev, il restait PENDING pour toujours côté MaishaPay (=SUCCESS).
   → **Fix** : `PaymentService._maybe_reconcile` — au poll du checkout (`get_payment_by_order`) et de la page lien (`get_payment_link_data`), un lookup `v2/check` confirme (PAID/FAILED) pour de bon, throttlé à `RECONCILE_INTERVAL_SECONDS` (20 s).
4. **`provider_reference` int** : le lookup renvoie `transactionId: 267135` (int) — la colonne DB est String → crash UPDATE.
   → **Fix** : `str(...)` dans `verify()` des deux collecteurs.
5. **Route `/paiement/:token` absente du bundle servi** : le conteneur frontend datait du 07-07 (avant l'ajout de la route) → le lien de livraison renvoyait 404.
   → **Fix** : rebuild de l'image frontend (`docker compose build multi_www`).

**Re-vérifié en sandbox réelle après correctifs** :

| Test | Résultat |
|---|---|
| Initiation mobile v2 (+24389… orange) | PENDING + `provider_reference 267133` ✅ (avant : ref NULL) |
| Lookup référence inconnue | PENDING (fail-safe, plus de crash) ✅ |
| Initiation mobile v2 + réconciliation | PENDING → **PAID** (`provider_reference 267136`) ✅ |
| Initiation carte v3 | PENDING + `paymentPage …/postRedirectionRequest/267137` ✅ |
| Lookup avec `provider_reference` | renvoyé en `str` (plus de DataError) ✅ |

---

## 8. Règles de la documentation officielle (vérifiées le 09-10-2026)

Source : collection Postman « Maishapay REST API DOC »
(https://documenter.getpostman.com/view/22376672/2sAYQXnCU4). Appliquées par
`app/services/payment_rules.py` **avant** l'appel à MaishaPay (message clair, pas de commande bloquée).

| Règle | Mobile Money v2 | Carte v3 |
|---|---|---|
| Devises | CDF, USD (« valid currency based on the country ») | **USD, EUR** uniquement |
| Montant minimum | 100 (monnaie locale), 0,5 USD | > 0 |
| Téléphone | `walletID` +243…, **doit correspondre à l'opérateur** | `customerPhoneNumber` +243… **obligatoire** |
| Opérateur / réseau | `AIRTEL`, `ORANGE`, `MTN`… — jamais deviné | `VISA`, `MASTERCARD`, `AMERICAN EXPRESS` |
| callbackUrl | URL valide | **HTTPS obligatoire** → carte opérationnelle seulement avec le domaine |
| Notification finale | **POST** (corps JSON : `status_code`, `transactionStatus` SUCCESS/FAILED, `originatingTransactionId` = notre réf.) | **GET** `?status=…&description=APPROVED/DECLINED/CANCELED&transactionRefId=<notre réf>&operatorRefId=<ID MaishaPay>` |

- La doc ne prévoit **pas de `returnUrl`** : la notification GET de la carte est l'arrivée du navigateur du
  client ; `/v1/payments/callback/card` le renvoie (303) vers `{FRONTEND_URL}/paiement/retour/{payment_id}`.
- Les statuts peuvent contenir des espaces (`"PENDING "` dans la doc) : ils sont nettoyés avant lecture.
- Devises du catalogue limitées à **USD et CDF** (migration `b8d4e2f6a1c3` ajoute CDF) ; la carte n'est
  proposée au paiement que pour une commande en USD.

### Préfixes mobiles RDC

La section précédente de ce document (« 081/082 = Orange, 084/085 = Airtel… ») était **fausse** : elle
contredisait nos propres tests réels en sandbox (`+243 99…` accepté pour **AIRTEL**, `+243 89…` pour
**ORANGE**). Préfixes retenus (`app/core/identity.py`, identique dans user, tenant, order et payment) :

| Préfixe | Opérateur |
|---|---|
| 81, 82, 83 | Vodacom (M-Pesa) |
| 97, 98, 99 | Airtel Money |
| 80, 84, 85, 89 | Orange Money |
| 90 | Africell (pas de mobile money) |

⚠️ La doc officielle de la v2 ne cite pour la RDC que **Orange Money et Airtel Money** : la disponibilité de
**M-Pesa en v2** est à confirmer auprès de MaishaPay (non testée en sandbox).

## 9. Nouvelle tentative de paiement

Chaque tentative a sa propre référence (`pay-<id>`, `pay-<id>-2`…). Avant d'en créer une nouvelle,
l'ancienne est gardée dans `metadata_.previous_references` : si le client valide finalement une ancienne
tentative (PIN tapé en retard, ancienne page carte toujours valide), le callback la retrouve
(`PaymentRepository.find_by_any_reference`) et la réconciliation interroge aussi les anciennes références.
Un paiement confirmé ainsi est marqué PAID même s'il était FAILED (l'argent est encaissé) ; seul l'échec de
la tentative **en cours** fait échouer le paiement.

## 9bis. Fiabilisation (audit du 13-11-2026)

- **Réconciliation en arrière-plan** (`app/services/reconcile_worker.py`) : toutes les `RECONCILE_LOOP_SECONDS` (30 s), les paiements PENDING avec référence (moins de `RECONCILE_MAX_AGE_DAYS`, 10 j) sont vérifiés par lookup — toutes les 20 s la 1re heure, 15 min le 1er jour, puis 2 h. Verrou `FOR UPDATE SKIP LOCKED` (plusieurs workers uvicorn).
- **Expiration des commandes** : avant d'annuler, multi-order appelle `GET /v1/internal/payments/order/{id}/status` (clé `X-Internal-Api-Key`, vérifie chez MaishaPay). Pas d'annulation si PAID, si service payment injoignable, ou si PENDING depuis moins de `ORDER_PAYMENT_PENDING_MAX_HOURS` (6 h).
- **Remboursement requis** : commande CANCELLED + payment_status PAID → filtre « Remboursement requis » et bandeau dans l'admin (`/admin/orders?refund_required=true`).
- **Montant contrôlé** : un lookup SUCCESS dont le montant (`order.amount`, `amount` ou `order.cost.amount`) est inférieur à l'attendu, ou la devise différente, n'est pas accepté (reste PENDING, `metadata_.amount_mismatch` + log ERROR). Lookup sans montant → accepté.
- **Montant envoyé** : entier en CDF, 2 décimales en USD (`format_amount`).
- **Lien « à la livraison »** : en PENDING, réconciliation puis nouveau push si numéro/opérateur changé ou dernier push plus vieux que `PAYMENT_RETRY_COOLDOWN_MINUTES`.
- Messages d'erreur MaishaPay jamais montrés au client (logs uniquement) ; callbacks tolérants (valeurs non texte, corps non JSON) ; `returnUrl` retiré (non prévu par la doc) ; client Flutterwave supprimé ; polling front limité à 5 min.

## 10. Reste éventuel

- Confirmer avec MaishaPay : M-Pesa en v2 pour la RDC ; comportement exact de la redirection carte.
- E2E complet en conditions réelles avec le domaine en HTTPS (carte).
