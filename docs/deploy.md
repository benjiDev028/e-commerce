# Guide de déploiement — MultiShop VPS Contabo

## Vue d'ensemble

Le déploiement est entièrement automatisé via GitHub Actions.

```
git push origin master
  → GitHub Actions: test → build image → push GHCR → SSH VPS → docker compose up
```

Chaque service a son propre workflow indépendant dans `.github/workflows/`.

**VPS** : `217.77.6.90` — user `benjivps`
**App dir** : `/opt/e-commerce`
**Images** : `ghcr.io/benjidev028/multi-*:latest`

---

## Secrets GitHub requis

À configurer sur : **github.com → repo → Settings → Secrets and variables → Actions**

| Secret | Valeur |
|---|---|
| `VPS_HOST` | IP du VPS Contabo |
| `VPS_USER` | `benjivps` |
| `VPS_SSH_KEY` | Contenu de `~/.ssh/id_ed25519` (clé privée) |
| `GHCR_PAT` | Token GitHub avec `write:packages` + `read:packages` |
| `REACT_APP_API_URL` | `http://217.77.6.90:9000` |
| `REACT_APP_CATALOG_URL` | `http://217.77.6.90:9002` |
| `REACT_APP_TENANT_URL` | `http://217.77.6.90:9001` |
| `REACT_APP_CART_URL` | `http://217.77.6.90:9003` |
| `REACT_APP_ORDER_URL` | `http://217.77.6.90:9004` |

---

## Premier déploiement (setup initial)

### Prérequis locaux
- Accès SSH au VPS sans mot de passe (clé dans `~/.ssh/authorized_keys` sur le VPS)
- Token GHCR (`ghp_...`) avec permissions `write:packages` + `read:packages`
- Fichiers `.env.*` de prod créés (voir section ci-dessous)

### Étapes dans l'ordre

**1. Setup Docker sur le VPS** (une seule fois)
```bash
VPS_HOST=217.77.6.90 VPS_USER=benjivps ./scripts/setup-vps.sh
```

**2. Créer les fichiers .env de prod**
```bash
cp .env.user.ci.example .env.user
cp .env.catalog.ci.example .env.catalog
cp .env.tenant.ci.example .env.tenant
cp .env.cart.ci.example .env.cart
cp .env.order.ci.example .env.order
cp .env.payment.ci.example .env.payment
cp .env.notification.ci.example .env.notification
```

Valeurs à changer dans chaque fichier :
- `ENV=CI` → `ENV=production`
- `DATABASE_URL` : remplacer `multi_password` par `multi` (correspond au password dans docker-compose.prod.yml)
- `JWT_SECRET=change_me` → même valeur aléatoire dans **tous** les services : `openssl rand -hex 32`
- `SECRET_KEY=change_me` → valeur aléatoire : `openssl rand -hex 32`
- `SERVICE_JWT_SECRET=change_me` → même valeur dans cart + order : `openssl rand -hex 32`

**3. Envoyer les .env sur le VPS**
```bash
VPS_HOST=217.77.6.90 VPS_USER=benjivps GHCR_PAT=ghp_xxx ./scripts/deploy-envs.sh
```

**4. Configurer les secrets GitHub**

Manuellement sur github.com → Settings → Secrets, ou via le script interactif (nécessite `gh` CLI) :
```bash
./scripts/add-gh-secrets.sh
```

**5. Vérifier que tout est en place**
```bash
VPS_HOST=217.77.6.90 VPS_USER=benjivps ./scripts/check-deploy-ready.sh
```

**6. Déclencher le déploiement**
```bash
git push origin master
```

---

## Déploiements suivants

Simplement :
```bash
git push origin master
```

GitHub Actions s'occupe du reste. Suivre sur : **github.com/benjiDev028/e-commerce/actions**

---

## Mettre à jour les .env sur le VPS

Si tu changes une variable d'environnement :
```bash
# Édite le fichier localement
nano .env.user

# Renvoie sur le VPS
VPS_HOST=217.77.6.90 VPS_USER=benjivps ./scripts/deploy-envs.sh

# Redémarre le service concerné sur le VPS
ssh benjivps@217.77.6.90 "cd /opt/e-commerce && docker compose -f docker-compose.prod.yml up -d --no-deps user_api"
```

---

## Scripts disponibles

| Script | Usage |
|---|---|
| `scripts/setup-vps.sh` | Setup initial Docker + dossier sur le VPS |
| `scripts/deploy-envs.sh` | Copie les .env + docker-compose.prod.yml sur le VPS |
| `scripts/add-gh-secrets.sh` | Configure les secrets GitHub (nécessite `gh` CLI) |
| `scripts/check-deploy-ready.sh` | Vérifie que tout est en place avant de déployer |

---

## Commandes utiles sur le VPS

```bash
ssh benjivps@217.77.6.90

# Voir l'état de tous les containers
docker compose -f /opt/e-commerce/docker-compose.prod.yml ps

# Voir les logs d'un service
docker logs multi_user_api -f
docker logs multi_catalog_api -f

# Redémarrer un service
docker compose -f /opt/e-commerce/docker-compose.prod.yml restart user_api

# Tout redémarrer
docker compose -f /opt/e-commerce/docker-compose.prod.yml up -d
```

---

## Erreurs rencontrées et solutions

### `/opt/e-commerce: Permission denied` lors du scp
```
scp: /opt/e-commerce//docker-compose.prod.yml: Permission denied
```
**Cause** : le dossier `/opt/e-commerce` appartient à root.
**Fix** :
```bash
ssh benjivps@217.77.6.90
sudo chown -R benjivps:benjivps /opt/e-commerce
exit
```

### `sudo: a terminal is required` lors du SSH
```
sudo: a terminal is required to read the password; either use the -S option
```
**Cause** : on essayait de lancer `sudo` via SSH non-interactif.
**Fix** : se connecter directement au VPS (`ssh benjivps@217.77.6.90`) et lancer `sudo` en interactif.

### Le frontend ne se déployait jamais
**Cause** : `www-ci-cd.yml` ne pushait pas le tag `:latest` sur GHCR, mais `docker-compose.prod.yml` utilisait `:latest` pour le service `multi_www`.
**Fix** : ajout du tag `ghcr.io/benjidev028/multi-www:latest` dans le workflow.

### `DATABASE_URL` avec mauvais password
**Cause** : les `.env.*.ci.example` avaient `multi_password` dans la DATABASE_URL mais `docker-compose.prod.yml` définit `POSTGRES_PASSWORD: multi`.
**Fix** : remplacer `multi_password` par `multi` dans tous les DATABASE_URL des `.env` de prod.

### Git divergence master / origin/master
```
Your branch is behind 'origin/master' by 36 commits
```
**Cause** : des PRs avaient été mergées sur GitHub directement, le local était en retard.
**Fix** :
```bash
git pull origin master --no-rebase
git push origin master
```

---

## Architecture du CI/CD

```
.github/workflows/
  user-ci-cd.yml         → test + build + push + deploy multi-user
  catalog-ci-cd.yml      → test + build + push + deploy multi-catalog
  tenant-ci-cd.yml       → test + build + push + deploy multi-tenant
  cart-ci-cd.yml         → test + build + push + deploy multi-cart
  order-ci-cd.yml        → test + build + push + deploy multi-order
  payment-ci-cd.yml      → test + build + push + deploy multi-payment
  notification-ci-cd.yml → test + build + push + deploy multi-notification
  www-ci-cd.yml          → build + push + deploy multi-www
```

Chaque workflow :
1. **Test** : démarre les containers Docker en CI, smoke test HTTP
2. **Build & Push** : construit l'image Docker, push sur `ghcr.io/benjidev028/` avec tags `latest`, `master`, `sha`
3. **Deploy** : SSH sur le VPS → `docker compose pull` → `docker compose up -d --no-deps`
