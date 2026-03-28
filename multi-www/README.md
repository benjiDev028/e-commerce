# MultiShop — Front-end

Application e-commerce multi-boutiques construite avec **React 19**, **TanStack Query**, **Zustand** et **Tailwind CSS**.

---

## Lancer le projet

```bash
npm install
npm start        # http://localhost:3000
npm run build    # build de production
```

> Le projet nécessite le package `sass` (déjà installé) pour compiler les fichiers `.scss`.

---

## Stack technique

| Outil | Rôle |
|---|---|
| React 19 | UI |
| React Router v7 | Routing |
| TanStack Query v5 | Fetching & cache serveur |
| Zustand v5 | État global client (auth, panier) |
| Axios | Client HTTP |
| React Hook Form + Zod | Formulaires & validation |
| Tailwind CSS | Styles utilitaires |
| SCSS | Variables, reset, styles custom |

---

## Architecture

```
src/
├── app/                  → Configuration du router
├── assets/styles/        → SCSS (variables, reset, formulaires)
├── components/
│   ├── ui/               → Composants atomiques réutilisables
│   └── common/           → Composants partagés entre features
├── constants/            → Constantes globales (routes)
├── hooks/                → Hooks globaux réutilisables
├── layouts/              → Gabarits de page (AppLayout, AuthLayout, Header)
├── lib/
│   ├── api/              → Appels HTTP vers le backend (1 fichier par domaine)
│   └── queryClient.js    → Configuration TanStack Query
├── pages/                → Pages non rattachées à une feature (HomePage)
├── features/             → Modules métier (auth, cart, orders…)
├── store/                → Stores Zustand (auth, panier)
└── utils/                → Fonctions utilitaires pures
```

---

## Flow de données

### 1. Point d'entrée

```
index.js
  └── <QueryClientProvider>   → fournit TanStack Query à toute l'app
        └── <App />
              └── <RouterProvider router={router} />
```

`index.js` est le point d'entrée CRA. Il monte les providers globaux puis confie le rendu au router.

---

### 2. Routing (`app/router.jsx`)

Le router est déclaré avec `createBrowserRouter` (React Router v7). Il définit deux arbres de routes :

```
/login  /register        → AuthLayout   (page centrée, sans header)
/  /shops  /cart  …      → AppLayout    (avec Header)
  /checkout              → ProtectedRoute → redirige vers /login si non connecté
  /account/*             → ProtectedRoute → AccountLayout (sidebar nav)
```

**ProtectedRoute** lit le token dans le store Zustand. Si absent → `<Navigate to="/login" />`.

---

### 3. Layouts (`layouts/`)

Les layouts sont des composants qui contiennent un `<Outlet />` — React Router y injecte la page enfant correspondant à la route active.

```
AppLayout
  ├── <Header />     → navigation, panier, compte utilisateur
  └── <Outlet />     → page active (HomePage, ShopsPage, CartPage…)

AuthLayout
  └── <Outlet />     → LoginPage ou RegisterPage (centrés à l'écran)

AccountLayout        → sidebar (Profil / Adresses / Commandes) + <Outlet />
```

---

### 4. Features (`features/`)

Chaque feature est un module autonome organisé en trois couches :

```
features/auth/
  ├── components/    → morceaux d'UI spécifiques à la feature (LoginForm, RegisterForm)
  ├── hooks/         → logique métier (useLogin, useRegister)
  └── pages/         → pages complètes montées par le router (LoginPage, RegisterPage)
```

**Règle** : une feature ne doit importer que depuis `components/ui`, `lib/api`, `store`, `constants` et `utils`. Elle n'importe **jamais** depuis une autre feature.

---

### 5. Appels API (`lib/api/`)

Chaque fichier correspond à un domaine métier du backend :

```
lib/api/
  ├── client.js       → instance Axios configurée (baseURL, intercepteurs JWT)
  ├── auth.api.js     → /api/auth/login|register|logout|me
  ├── shop.api.js     → /api/shops
  ├── product.api.js  → /api/shops/:slug/products
  ├── order.api.js    → /api/orders
  └── user.api.js     → /api/users/me
```

**Intercepteur request** : injecte automatiquement le header `Authorization: Bearer <token>` sur chaque requête.

**Intercepteur response** : si le backend répond `401`, supprime le token et redirige vers `/login`.

Les fonctions API sont consommées dans les hooks via **TanStack Query** :

```js
// dans un hook (features/auth/hooks/useLogin.js)
useMutation({ mutationFn: authApi.login })

// dans une page qui lit des données
useQuery({ queryKey: ['shops'], queryFn: shopApi.getAll })
```

---

### 6. État global (`store/`)

Deux stores Zustand gèrent l'état client :

#### `authStore.js`
```
{ user, token }
  setAuth(user, token)  → persiste le token dans localStorage
  logout()              → vide user + token, supprime localStorage
```
Le token est initialisé depuis `localStorage` au chargement → l'utilisateur reste connecté après refresh.

#### `cartStore.js`
```
{ items: [{ product, shopSlug, quantity }] }
  addItem(product, shopSlug)
  removeItem(productId)
  updateQuantity(productId, quantity)
  clearCart()
```
Le panier vit en mémoire (réinitialisé au refresh). Pour le persister, ajouter le middleware `persist` de Zustand.

---

### 7. Composants UI (`components/ui/`)

Composants **sans logique métier**, entièrement pilotés par leurs props :

| Composant | Description |
|---|---|
| `Button` | Variantes `default / outline / ghost / danger`, tailles `sm / md / lg` via CVA |
| `Card` | Conteneur avec bordure et shadow (`CardHeader`, `CardBody`) |
| `Input` | Champ avec label, gestion d'erreur et style focus |

Tous utilisent `cn()` (`utils/cn.js`) — combinaison de `clsx` et `tailwind-merge` — pour merger les classes Tailwind proprement.

---

### 8. Styles (`assets/styles/`)

```
assets/styles/
  ├── index.scss      → entry point : importe les partials puis @tailwind
  ├── variables.scss  → tokens de design (couleurs, typo, spacing, breakpoints)
  ├── base.scss       → reset CSS global (box-sizing, body, liens, boutons…)
  └── forms.scss      → classes .field et .form réutilisables
```

**Convention** : Tailwind gère le layout et l'espacement dans les composants JSX. Les fichiers SCSS gèrent uniquement le reset global et les classes utilitaires non couvertes par Tailwind.

---

## Ajouter une feature

1. Créer le dossier `src/features/<nom>/`
2. Ajouter les sous-dossiers `components/`, `hooks/`, `pages/` selon le besoin
3. Si des appels API sont nécessaires, créer `src/lib/api/<nom>.api.js`
4. Déclarer les routes dans `src/app/router.jsx`
5. Ajouter les constantes de routes dans `src/constants/routes.js`

---

## Variables d'environnement

| Variable | Valeur par défaut | Description |
|---|---|---|
| `REACT_APP_API_URL` | `http://localhost:8000` | URL de base du backend FastAPI |

Créer un fichier `.env.local` à la racine du projet pour surcharger :

```env
REACT_APP_API_URL=http://localhost:8000
```
