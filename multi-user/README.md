# User Service

Microservice d'identité et d'authentification. Gère les comptes utilisateurs, les sessions JWT et les adresses de livraison.

- **Port** : 9000
- **Base de données** : `multi_user` (PostgreSQL)
- **Prefix API** : `/v1`

---

## Stack

| Outil | Version |
|---|---|
| Python | 3.12 |
| FastAPI | 0.135 |
| SQLAlchemy | 2.0 (async) |
| Alembic | 1.18 |
| PostgreSQL | 16 |
| bcrypt | 4.0 |
| python-jose | 3.5 |

---

## Variables d'environnement

| Variable | Obligatoire | Description |
|---|---|---|
| `DATABASE_URL` | Oui | `postgresql+asyncpg://...` |
| `JWT_SECRET` | Oui | Clé partagée avec tous les services |
| `ACCESS_TOKEN_TTL` | Oui | Durée du token d'accès (minutes, ex : `15`) |
| `REFRESH_TOKEN_TTL` | Oui | Durée du refresh token (minutes, ex : `10080` = 7j) |
| `ALGORITHM` | Non | Algorithme JWT (défaut : `HS256`) |
| `JWT_ISSUER` | Non | Issuer JWT (défaut : `multi-user-service`) |
| `JWT_AUDIENCE` | Non | Audience JWT (défaut : `identity-service-users`) |
| `RABBITMQ_URL` | Non | `amqp://...` — optionnel |
| `ENVIRONMENT` | Non | `development` \| `production` |

---

## Lancer en local

```bash
docker compose up -d postgres_user multi_user
```

---

## Modèles DB

| Table | Description |
|---|---|
| `users` | Comptes utilisateurs — email, hash mdp, rôle |
| `refresh_tokens` | Tokens de refresh (stockés hashés en SHA256) |
| `email_verifications` | Codes de vérification e-mail à 6 chiffres (TTL 10 min) |
| `user_addresses` | Adresses de livraison d'un utilisateur |

---

## Endpoints implémentés

### Auth

| Méthode | Route | Description | Auth |
|---|---|---|---|
| `POST` | `/v1/auth/login` | Connexion — retourne access + refresh token | aucune |
| `POST` | `/v1/auth/refresh` | Renouvelle la paire de tokens (rotation) | aucune |
| `POST` | `/v1/auth/logout` | Révoque le refresh token | aucune |
| `POST` | `/v1/auth/send-verification` | Envoie un code de vérification e-mail | aucune |
| `POST` | `/v1/auth/verify-email` | Valide le code et marque l'e-mail comme vérifié | aucune |

### Utilisateurs

| Méthode | Route | Description | Auth |
|---|---|---|---|
| `POST` | `/v1/users/signup` | Créer un compte (rôle `customer` par défaut) | aucune |
| `GET` | `/v1/users/me` | Récupère le profil de l'utilisateur connecté | JWT |

### Adresses

| Méthode | Route | Description | Auth |
|---|---|---|---|
| `POST` | `/v1/addresses/{user_id}` | Créer une adresse | aucune |
| `GET` | `/v1/addresses/{user_id}` | Lister les adresses (paginé) | aucune |
| `PUT` | `/v1/addresses/{user_id}/{address_id}` | Mettre à jour une adresse | aucune |
| `DELETE` | `/v1/addresses/{user_id}/{address_id}` | Supprimer une adresse | aucune |
| `PATCH` | `/v1/addresses/{user_id}/{address_id}/default` | Définir l'adresse par défaut | aucune |

### Admin

| Méthode | Route | Description | Auth |
|---|---|---|---|
| `GET` | `/v1/admin/users` | Liste tous les utilisateurs (paginé) | admin |
| `PATCH` | `/v1/admin/users/{user_id}` | Promouvoir un utilisateur en `owner` | admin |

---

## Tester les endpoints

### Prérequis communs

```bash
export USER_URL=http://localhost:9000
```

---

### POST /v1/users/signup

Créer un compte. Le rôle attribué est toujours `customer`.

```bash
curl -X POST $USER_URL/v1/users/signup \
  -H "Content-Type: application/json" \
  -d '{
    "email": "user@example.com",
    "password": "password123",
    "first_name": "Jean",
    "last_name": "Dupont",
    "phone_number": "+33612345678"
  }'
```

**Réponse 200 :**
```json
{
  "id": "uuid",
  "email": "user@example.com",
  "role": "customer",
  "is_active": true,
  "email_verified": false,
  "first_name": "Jean",
  "last_name": "Dupont",
  "phone_number": "+33612345678",
  "created_at": "2024-01-01T12:00:00Z",
  "updated_at": "2024-01-01T12:00:00Z"
}
```

| Code | Situation |
|---|---|
| 200 | Compte créé |
| 409 | E-mail déjà utilisé |

---

### POST /v1/auth/login

Login OAuth2 (form-urlencoded). Retourne access + refresh token.

```bash
curl -X POST $USER_URL/v1/auth/login \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "username=user@example.com&password=password123"
```

**Réponse 200 :**
```json
{
  "access_token": "eyJ0eXAiOiJKV1Q...",
  "refresh_token": "eWk2TGNy...",
  "token_type": "bearer",
  "user": { ... }
}
```

| Code | Situation |
|---|---|
| 200 | Authentifié |
| 401 | Identifiants incorrects |

---

### POST /v1/auth/refresh

Renouvelle la paire de tokens. L'ancien refresh token est révoqué (rotation).

```bash
curl -X POST $USER_URL/v1/auth/refresh \
  -H "Content-Type: application/json" \
  -d '{"refresh_token": "<refresh_token>"}'
```

| Code | Situation |
|---|---|
| 200 | Nouvelle paire retournée |
| 401 | Token invalide, expiré ou révoqué |

---

### POST /v1/auth/logout

Révoque le refresh token. Toujours 200 (même si le token n'existe pas, pour ne pas divulguer d'infos).

```bash
curl -X POST $USER_URL/v1/auth/logout \
  -H "Content-Type: application/json" \
  -d '{"refresh_token": "<refresh_token>"}'
```

---

### POST /v1/auth/send-verification

Envoie un code de vérification à 6 chiffres (TTL 10 min).

```bash
curl -X POST $USER_URL/v1/auth/send-verification \
  -H "Content-Type: application/json" \
  -d '{"email": "user@example.com"}'
```

---

### POST /v1/auth/verify-email

Valide le code reçu par e-mail.

```bash
curl -X POST $USER_URL/v1/auth/verify-email \
  -H "Content-Type: application/json" \
  -d '{"email": "user@example.com", "code": "123456"}'
```

| Code | Situation |
|---|---|
| 200 | E-mail vérifié |
| 400 | Code invalide, expiré ou déjà utilisé |

---

### GET /v1/users/me

```bash
curl $USER_URL/v1/users/me \
  -H "Authorization: Bearer <access_token>"
```

---

### POST /v1/addresses/{user_id}

```bash
curl -X POST $USER_URL/v1/addresses/<user_id> \
  -H "Content-Type: application/json" \
  -d '{
    "label": "Domicile",
    "street": "12 rue de la Paix",
    "city": "Paris",
    "postal_code": "75001",
    "country_code": "FR",
    "is_default": true
  }'
```

**Réponse 201 :**
```json
{
  "id": "uuid",
  "label": "Domicile",
  "street": "12 rue de la Paix",
  "city": "Paris",
  "postal_code": "75001",
  "country_code": "FR",
  "is_default": true,
  "created_at": "2024-01-01T12:00:00Z"
}
```

---

### PATCH /v1/addresses/{user_id}/{address_id}/default

Définit une adresse comme adresse par défaut (toutes les autres passent à `is_default=false`).

```bash
curl -X PATCH $USER_URL/v1/addresses/<user_id>/<address_id>/default
```

---

### PATCH /v1/admin/users/{user_id}

Promouvoir un utilisateur en `owner`. Nécessite un JWT admin.

```bash
curl -X PATCH $USER_URL/v1/admin/users/<user_id> \
  -H "Authorization: Bearer <admin_token>"
```

| Code | Situation |
|---|---|
| 200 | Rôle mis à jour → `owner` |
| 400 | Utilisateur déjà `owner` |
| 403 | Role != admin |
| 404 | Utilisateur introuvable |

---

## Récapitulatif complet du service

### Architecture

```
multi-user (port 9000)
│
├── app/
│   ├── api/endpoints/
│   │   ├── auth_router.py        POST login|refresh|logout|send-verification|verify-email
│   │   ├── user_router.py        POST signup, GET me
│   │   ├── address_router.py     CRUD /addresses/{user_id}
│   │   └── admin_router.py       GET + PATCH /admin/users
│   │
│   ├── services/
│   │   ├── auth_service.py       Login, refresh, logout, vérification e-mail
│   │   ├── user_service.py       Signup, get profil, promotion owner
│   │   └── address_service.py    CRUD adresses + gestion default
│   │
│   ├── repositories/
│   │   ├── user_repository.py
│   │   ├── refresh_token_repository.py
│   │   ├── email_verification_repository.py
│   │   └── address_repository.py
│   │
│   ├── db/models/
│   │   ├── user.py
│   │   ├── refresh_token.py
│   │   ├── email_verification.py
│   │   └── address.py
│   │
│   └── core/
│       ├── security.py           Hash bcrypt, create/decode JWT
│       ├── auth_middleware.py    Middleware non-bloquant — parse JWT
│       └── dependencies/auth.py  get_current_user(), require_roles()
```

---

### Modèles de données

#### `users`

| Colonne | Type | Description |
|---|---|---|
| `id` | UUID (PK) | Identifiant |
| `email` | VARCHAR(255) unique | Adresse e-mail |
| `password_hash` | VARCHAR(255) | Hash bcrypt |
| `role` | ENUM | `customer` `owner` `admin` |
| `is_active` | BOOLEAN | Défaut : true |
| `email_verified` | BOOLEAN | Défaut : false |
| `first_name` | VARCHAR(50) | Optionnel |
| `last_name` | VARCHAR(50) | Optionnel |
| `phone_number` | VARCHAR(20) | Optionnel, pattern `^\+?[0-9]{8,15}$` |
| `created_at` | TIMESTAMPTZ | Horodatage de création |
| `updated_at` | TIMESTAMPTZ | Horodatage de mise à jour |

#### `refresh_tokens`

| Colonne | Type | Description |
|---|---|---|
| `id` | UUID (PK) | Identifiant |
| `user_id` | UUID FK users | Propriétaire |
| `token_hash` | VARCHAR(255) unique | SHA256 du token brut (jamais stocké en clair) |
| `is_revoked` | BOOLEAN | Révoqué → true |
| `expires_at` | TIMESTAMPTZ | Expiration (7 jours) |
| `created_at` | TIMESTAMPTZ | Horodatage |

#### `email_verifications`

| Colonne | Type | Description |
|---|---|---|
| `id` | UUID (PK) | Identifiant |
| `user_id` | UUID FK users | Utilisateur concerné |
| `email` | VARCHAR(255) | E-mail cible |
| `code` | VARCHAR(10) | Code à 6 chiffres |
| `is_used` | BOOLEAN | Usage unique |
| `expires_at` | TIMESTAMPTZ | TTL 10 minutes |
| `created_at` | TIMESTAMPTZ | Horodatage |

#### `user_addresses`

| Colonne | Type | Description |
|---|---|---|
| `id` | UUID (PK) | Identifiant |
| `user_id` | UUID FK users | Propriétaire |
| `label` | VARCHAR(50) | ex : "Domicile", "Bureau" |
| `street` | VARCHAR(255) | Rue |
| `number` | VARCHAR(20) | Numéro civique |
| `city` | VARCHAR(100) | Ville (obligatoire) |
| `province` | VARCHAR(100) | Province/État |
| `postal_code` | VARCHAR(20) | Code postal (obligatoire) |
| `country_code` | VARCHAR(3) | ISO 3166-1 (obligatoire) |
| `delivery_instructions` | TEXT | Instructions livraison |
| `is_default` | BOOLEAN | Adresse principale |
| `created_at` / `updated_at` | TIMESTAMPTZ | Horodatages |

---

### Sécurité

#### JWT

| Propriété | Valeur |
|---|---|
| Algorithme | HS256 |
| TTL access token | 15 minutes (configurable) |
| TTL refresh token | 7 jours (configurable) |
| Claims | `sub` (user_id), `role`, `email`, `jti`, `iss`, `aud`, `type` |

#### Refresh token rotation

```
Login
  └─ Génère access token (15 min) + refresh token (7 j)
  └─ Stocke SHA256(refresh_token) en DB

Refresh
  └─ Vérifie token non révoqué + non expiré
  └─ Révoque l'ancien (is_revoked=true)
  └─ Émet une nouvelle paire

Logout
  └─ Révoque le refresh token
  └─ Retourne toujours 200 (pas de fuite d'info)
```

#### Passwords

- Hachage bcrypt (limit 72 bytes)
- Minimum 8 caractères à l'inscription
- Comparaison en temps constant (`verify_password`)

---

### Middleware & RBAC

```
Request
  │
  ▼
AuthLoggingMiddleware
  ├─ Parse "Authorization: Bearer <token>"
  ├─ Décode JWT (silencieux si invalide)
  ├─ Attache {user_id, role, email} à request.state.user
  └─ Log METHOD /path user=xxx status=200 time=Xms

  ▼
Dépendances FastAPI
  ├─ get_current_user() → 401 si request.state.user absent
  └─ require_roles(role1, role2, ...) → 403 si rôle non autorisé
```

---

### Rôles

| Rôle | Permissions |
|---|---|
| `customer` | Inscription, login, profil, adresses |
| `owner` | Idem + accès aux routes propriétaire (multi-tenant, multi-catalog) |
| `admin` | Tout + gestion des utilisateurs + modération |

Un `customer` devient `owner` via `PATCH /v1/admin/users/{user_id}` (admin uniquement).

---

### Conventions

- **Repository** : accès DB brut, lève `RuntimeError` sur erreur SQL, `ValueError` sur contrainte métier.
- **Service** : logique métier, lève `HTTPException`.
- **Router** : délègue au service, pas de logique métier.
- Les refresh tokens ne sont **jamais stockés en clair** — SHA256 uniquement.
- Le middleware ne bloque jamais les requêtes — l'autorisation est gérée par les dépendances.
