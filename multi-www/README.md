# Front-end — MultiShop

Application e-commerce multi-boutiques. Permet aux clients de parcourir les boutiques, les produits, gérer leur panier et passer commande.

- **Port** : 3000
- **Type** : SPA (Single Page Application)
- **Point d'entrée** : `src/index.js`

---

## Stack

| Outil | Version | Rôle |
|---|---|---|
| React | 19 | UI |
| React Router | v7 | Routing client-side |
| TanStack Query | v5 | Fetching & cache serveur |
| Zustand | v5 | État global client (auth, panier) |
| Axios | 1.x | Client HTTP |
| React Hook Form | v7 | Gestion des formulaires |
| Zod | v4 | Validation des schémas |
| Tailwind CSS | v3 | Styles utilitaires |
| SCSS / Sass | 1.x | Variables, reset, styles globaux |
| class-variance-authority | 0.7 | Variantes de composants (CVA) |
| lucide-react | 0.577 | Icônes |

---

## Variables d'environnement

| Variable | Valeur par défaut | Description |
|---|---|---|
| `REACT_APP_API_URL` | `http://localhost:9000` | URL de base du backend (user service) |

Créer un fichier `.env.local` à la racine du projet pour surcharger :

```env
REACT_APP_API_URL=http://localhost:9000
```

---

## Lancer en local

```bash
# Depuis multi-www/
npm install
npm start        # http://localhost:3000
npm run build    # build de production dans /build
```

> Les services backend suivants doivent être démarrés :
>
> ```bash
> docker compose up -d postgres_user postgres_catalog postgres_tenant \
>                      redis rabbitmq \
>                      multi_user multi_catalog multi_tenant
> ```

---

## Architecture

```
src/
├── app/
│   └── router.jsx              → Déclaration des routes (createBrowserRouter)
│
├── assets/
│   ├── images/                 → Assets statiques (catégories, diagonales…)
│   └── styles/                 → SCSS (index, variables, base, forms, auth)
│
├── components/
│   ├── ui/                     → Composants atomiques (Button, Card, Input, Navbar)
│   └── common/                 → Composants partagés (Navbar, Field, PhoneField…)
│
├── constants/
│   ├── routes.js               → Constantes ROUTES (chemins d'URL)
│   └── categories.js           → Données statiques des catégories
│
├── features/                   → Modules métier
│   ├── auth/                   → Login, Register, CustomerRegister
│   ├── account/                → Profil, Adresses, AccountLayout
│   ├── cart/                   → Page panier
│   ├── checkout/               → Page commande
│   ├── orders/                 → Liste commandes + détail
│   ├── products/               → Page produit
│   └── shops/                  → Liste boutiques + page boutique
│
├── hooks/                      → Hooks globaux réutilisables
│
├── layouts/
│   ├── AppLayout.jsx           → Layout principal avec Header
│   ├── AuthLayout.jsx          → Layout centré (Register)
│   └── LoginLayout.jsx         → Layout avec header (Login)
│
├── lib/
│   ├── api/
│   │   ├── client.js           → Instance Axios + intercepteurs JWT
│   │   ├── auth.api.js         → Appels auth/users (login, register, me…)
│   │   ├── shop.api.js         → Appels boutiques
│   │   ├── product.api.js      → Appels produits
│   │   ├── order.api.js        → Appels commandes
│   │   └── user.api.js         → Appels profil utilisateur
│   └── queryClient.js          → Configuration TanStack Query
│
├── pages/
│   ├── HomePage.jsx
│   ├── CategoryPage.jsx
│   └── WelcomePage.jsx
│
├── store/
│   ├── authStore.js            → Store Zustand — token + user
│   └── cartStore.js            → Store Zustand — panier (items, quantités)
│
└── utils/
    ├── cn.js                   → clsx + tailwind-merge
    ├── formatPrice.js          → Formatage des prix
    └── validators.js           → Règles de validation réutilisables
```

---

## Routing

| Route | Protection | Composant | Description |
|---|---|---|---|
| `/` | publique | `HomePage` | Accueil — vitrine générale |
| `/login` | publique | `LoginPage` | Connexion |
| `/register` | publique | `RegisterPage` | Choix du type de compte |
| `/register/customer` | publique | `CustomerRegisterPage` | Inscription client |
| `/welcome` | JWT | `WelcomePage` | Page d'accueil post-connexion |
| `/categories/:slug` | publique | `CategoryPage` | Produits par catégorie |
| `/shops` | publique | `ShopsPage` | Liste de toutes les boutiques |
| `/shops/:shopSlug` | publique | `ShopPage` | Page d'une boutique |
| `/shops/:shopSlug/:productId` | publique | `ProductPage` | Détail d'un produit |
| `/cart` | publique | `CartPage` | Panier |
| `/checkout` | JWT | `CheckoutPage` | Commande |
| `/account/profile` | JWT | `ProfilePage` | Profil utilisateur |
| `/account/addresses` | JWT | `AddressesPage` | Adresses de livraison |
| `/account/orders` | JWT | `OrdersPage` | Historique commandes |
| `/account/orders/:id` | JWT | `OrderDetailPage` | Détail d'une commande |

**ProtectedRoute** : lit le token dans le store Zustand. Si absent → `<Navigate to="/login" />`.

---

## Gestion de l'authentification

### Client HTTP (`lib/api/client.js`)

**Intercepteur request** : injecte automatiquement `Authorization: Bearer <token>` depuis le `localStorage` sur chaque requête.

**Intercepteur response — silent refresh** : si le backend répond `401` sur une route non-auth :

```
401 reçu
  ├─ Récupère refresh_token depuis localStorage
  ├─ Si absent → clearAndRedirect() → /login
  ├─ Si un refresh est déjà en cours → met la requête en file d'attente
  ├─ POST /v1/auth/refresh → nouvelle paire de tokens
  │   ├─ Succès → stocke les nouveaux tokens, rejoue toutes les requêtes en attente
  │   └─ Échec → clearAndRedirect() → /login
  └─ Retourne la réponse de la requête originale rejouée
```

Ce mécanisme garantit qu'aucune requête n'est perdue lors d'un refresh de token.

### Store Zustand — `authStore`

```js
{ user, token }
  setTokens(accessToken, refreshToken)  → persiste les deux tokens dans localStorage
  setUser(user)                         → met à jour le profil
  logout()                              → vide le store et supprime localStorage
```

Le `token` est initialisé depuis `localStorage` au chargement → l'utilisateur reste connecté après refresh de page.

---

## Gestion du panier

### Store Zustand — `cartStore`

```js
{ items: [{ product, shopSlug, quantity }] }
  addItem(product, shopSlug)            → ajoute ou incrémente
  removeItem(productId)                 → retire l'article
  updateQuantity(productId, quantity)   → met à jour (quantity ≤ 0 → removeItem)
  clearCart()                           → vide le panier
  totalItems                            → nombre total d'articles
  totalPrice                            → prix total
```

> Le panier vit en mémoire — il est réinitialisé au refresh de la page.
> Pour le persister, ajouter le middleware `persist` de Zustand.

---

## Appels API

Chaque fichier `lib/api/*.api.js` correspond à un domaine métier :

| Fichier | Service backend | Endpoints couverts |
|---|---|---|
| `auth.api.js` | multi-user `:9000` | `POST /v1/auth/login`, `/v1/auth/refresh`, `/v1/auth/logout`, `GET /v1/users/me`, `POST /v1/users/signup` |
| `user.api.js` | multi-user `:9000` | Profil utilisateur |
| `shop.api.js` | multi-tenant `:9001` | Liste et détail des boutiques |
| `product.api.js` | multi-catalog `:9002` | Produits par boutique, détail produit |
| `order.api.js` | *(order service)* | Commandes |

Les fonctions API sont consommées dans les hooks des features via TanStack Query :

```js
// Lecture de données
useQuery({ queryKey: ['shops'], queryFn: shopApi.getAll })

// Mutation (login, register…)
useMutation({ mutationFn: authApi.login })
```

---

## Composants UI

Composants sans logique métier, pilotés uniquement par leurs props (`components/ui/`) :

| Composant | Description |
|---|---|
| `Button` | Variantes `default / outline / ghost / danger`, tailles `sm / md / lg` via CVA |
| `Card` | Conteneur avec bordure et shadow (`CardHeader`, `CardBody`) |
| `Input` | Champ avec label et gestion d'erreur |
| `Navbar` | Barre de navigation commune |

Tous utilisent `cn()` (`utils/cn.js`) — combinaison de `clsx` et `tailwind-merge` — pour merger les classes Tailwind proprement.

---

## Styles

```
assets/styles/
  ├── index.scss      → Entry point : importe les partials puis @tailwind
  ├── variables.scss  → Tokens de design (couleurs, typo, spacing, breakpoints)
  ├── base.scss       → Reset CSS global (box-sizing, body, liens, boutons…)
  ├── forms.scss      → Classes .field et .form réutilisables
  └── auth.scss       → Styles spécifiques aux pages auth
```

**Convention** : Tailwind gère le layout et l'espacement dans les composants JSX. Les fichiers SCSS gèrent uniquement le reset global et les classes non couvertes par Tailwind.

---

## Ajouter une feature

1. Créer `src/features/<nom>/`
2. Ajouter les sous-dossiers `components/`, `hooks/`, `pages/` selon le besoin
3. Si des appels API sont nécessaires, créer `src/lib/api/<nom>.api.js`
4. Déclarer les routes dans `src/app/router.jsx`
5. Ajouter les constantes dans `src/constants/routes.js`

**Règle** : une feature n'importe **jamais** depuis une autre feature. Elle ne consomme que `components/ui`, `lib/api`, `store`, `constants` et `utils`.

---

## Dépendances inter-services

```
multi-www (port 3000)
    │
    ├── → multi-user (port 9000)
    │       POST /v1/auth/login|refresh|logout
    │       POST /v1/users/signup
    │       GET  /v1/users/me
    │
    ├── → multi-tenant (port 9001)
    │       Liste et détail des boutiques (tenants)
    │
    └── → multi-catalog (port 9002)
            Produits par boutique, détail produit, catégories
```
