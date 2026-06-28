# CLAUDE.md — MultiShop E-commerce

Fichier chargé automatiquement à chaque conversation. Maintenir à jour.

## Projet

Marketplace multi-boutiques (type Etsy). Les clients achètent chez différentes boutiques indépendantes (tenants). Un owner crée et gère sa boutique. Un admin supervise tout.

## Architecture — Monorepo microservices

| Service | Dossier | Port | Technologie | Rôle |
|---|---|---|---|---|
| Frontend | `multi-www` | 9005 | React + Vite + Tailwind | Interface client, owner, admin |
| Identity | `multi-user` | 9000 | FastAPI + asyncpg | Auth, users, adresses |
| Tenant | `multi-tenant` | 9001 | FastAPI + asyncpg | Boutiques, owners |
| Catalog | `multi-catalog` | 9002 | FastAPI + asyncpg | Produits, catégories, stock |
| Cart | `multi-cart` | 9003 | FastAPI + asyncpg | Panier, checkout |
| Order | `multi-order` | 9004 | FastAPI + asyncpg | Commandes, statuts |
| PostgreSQL | docker | 5433-5438 | Postgres 16 | 1 DB par service |
| Redis | docker | 6379 | Redis 7 | Cache + sessions |
| RabbitMQ | docker | 5673 | RabbitMQ 3 | Events async |

**Prod** : `docker-compose.prod.yml` — images depuis `ghcr.io/benjidev028/`
**Dev** : `docker-compose.yml` — build local + hot reload

## Backend — Patterns FastAPI

### Structure interne de chaque service
```
app/
  main.py              # FastAPI app + lifespan + middlewares
  core/
    config.py          # Settings (pydantic-settings, depuis .env)
    security.py        # JWT + bcrypt (verify_password_async pour perf)
    auth_middleware.py # Décode le JWT, attache request.state.user
    dependencies/auth.py  # get_current_user, admin_only, require_roles()
    logging.py
  db/
    database.py        # create_async_engine + get_db() dependency
    models/            # SQLAlchemy ORM models
    schemas/           # Pydantic schemas (Read/Create/Update)
    base.py
  repositories/        # Accès DB — classe par entité, méthodes async
  services/            # Logique métier — orchestrent les repos
  api/endpoints/       # Routers FastAPI — un fichier par domaine
```

### Règles de code backend
- **Async partout** : `async def`, `await`, `AsyncSession`
- **Pattern** : `Router → Service → Repository → DB`
- **Exceptions custom** dans les services (ex: `InvalidCredentials`, `TokenError`)
- **Pas de logique dans les routers** — juste orchestration + HTTP errors
- **Logs** : `get_logger("nom_module")` sur chaque fichier
- **Auth** : JWT decode dans middleware → `request.state.user` → dependency `get_current_user`
- **Login** : OAuth2PasswordRequestForm (champ `username`, pas `email`)
- **DB pool** : `pool_size=20, max_overflow=5` dans `database.py`
- **bcrypt** : toujours via `verify_password_async` (run_in_executor) pour ne pas bloquer l'event loop

### Variables d'environnement
Chaque service a son `.env.{service}.ci.example`. En prod : `.env.user`, `.env.catalog`, etc.
Variables clés `multi-user` : `DATABASE_URL`, `JWT_SECRET`, `ACCESS_TOKEN_TTL`, `REFRESH_TOKEN_TTL`, `RABBITMQ_URL`, `REDIS_URL`

### Entrypoint (multi-user)
```sh
# Dev : --reload (1 worker)
# Prod : --workers $UVICORN_WORKERS (défaut 4)
```

## Frontend — Patterns React

### Structure `multi-www/src/`
```
app/
  lib/
    api/               # Fonctions d'appel API par domaine
      client.js        # Axios client (userClient → port 9000)
      catalogClient.js # → port 9002
      cartClient.js    # → port 9003
      tenantClient.js  # → port 9001
      orderClient.js   # → port 9004
      auth.api.js      # login, signup, refresh, logout
      product.api.js   # getProducts, getProductById...
      cart.api.js      # getCart, addItem, checkout...
      admin.api.js      # routes admin (users, tenants, products, orders)
    queryClient.js     # React Query config
    router.jsx         # React Router — toutes les routes
  store/               # Zustand stores
    authStore.js       # tokens, user, sessionExpired
    cartStore.js       # items, total
    cartDrawerStore.js
    wishlistStore.js
    notificationStore.js
    adminNotificationStore.js
    quickViewStore.js
    recentlyViewedStore.js
features/              # Un dossier par domaine métier
  auth/
  products/
  cart/
  checkout/
  orders/
  account/
  dashboard/           # Owner dashboard
  admin/               # Pages admin
  shops/
  onboarding/
components/            # Composants génériques réutilisables
layouts/               # Layout shell (header, footer, etc.)
hooks/                 # Hooks custom
constants/
assets/
```

### Règles de code frontend
- **React Query** pour tous les appels API (useQuery, useMutation)
- **Zustand** pour le state global (auth, cart, notifs)
- **Pas de fetch direct** dans les composants — passer par `lib/api/*.api.js`
- **Tailwind** pour le style — pas de CSS modules, pas de styled-components
- **Routes admin** : toujours sous `/admin/...`
- **Composants admin** : dans `features/admin/`
- **Pas de TypeScript** — JS pur

### Auth flow
1. Login → `authStore.setTokens(access, refresh)` → remet `sessionExpired: false`
2. Requêtes : Bearer token dans header via interceptor Axios
3. 401 → interceptor tente refresh → si échec → `sessionExpired: true` → modal login

## Rôles utilisateurs

| Rôle | Accès |
|---|---|
| `customer` | Achat, panier, commandes, profil |
| `owner` | Tout customer + dashboard boutique (produits, commandes reçues) |
| `admin` | Tout + dashboard admin (tous users, tenants, stats) |

## Domaines métier clés

**Produit** : titre, prix, stock, images, catégorie, `attributes` (JSONB), `variants` (ProductVariant)
**Tenant** : appartient à un owner (user), a un slug, statuts : `pending/active/suspended`
**Cart** : 1 panier par user (lié à user_id), items avec product_id + quantity
**Order** : créée depuis checkout, statuts : `pending → confirmed → shipped → delivered / cancelled`

## Fichiers critiques à connaître

| Fichier | Pourquoi |
|---|---|
| `multi-user/app/core/security.py` | JWT + bcrypt async |
| `multi-user/app/core/auth_middleware.py` | Decode token sur chaque requête |
| `multi-user/app/db/database.py` | Pool connexions async |
| `multi-www/src/lib/router.jsx` | Toutes les routes frontend |
| `multi-www/src/store/authStore.js` | State auth global |
| `docker-compose.prod.yml` | Config déploiement prod |

## Performances — fixes appliqués (mai 2026)

- `multi-user` : 4 workers uvicorn (`UVICORN_WORKERS=4`)
- `verify_password` : async via `run_in_executor` (bcrypt ne bloque plus l'event loop)
- `GET /v1/users/me` : cache Redis TTL 60s, invalidé sur `become-owner`
- DB pool : `pool_size=20, max_overflow=5`
- Résultats load test : confortable jusqu'à ~100u (p95 230ms), dégradation à 200u+

## Commandes utiles

```bash
# Dev local
docker compose up

# Prod
docker compose -f docker-compose.prod.yml up -d

# Load test (locust installé)
cd load_test && locust -f locustfile.py --headless --users 50 --spawn-rate 10 --run-time 60s

# Voir les logs d'un service
docker logs multi_user_api -f
```
