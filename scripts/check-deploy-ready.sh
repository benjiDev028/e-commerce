#!/bin/bash
# =============================================================================
# check-deploy-ready.sh — Vérifie que TOUT est en place avant le premier déploiement
# Usage: VPS_HOST=x.x.x.x VPS_USER=ubuntu ./scripts/check-deploy-ready.sh
# =============================================================================
set -euo pipefail

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; NC='\033[0m'
ok()   { echo -e "  ${GREEN}[OK]${NC} $*"; }
fail() { echo -e "  ${RED}[FAIL]${NC} $*"; FAILURES=$((FAILURES + 1)); }
info() { echo -e "  ${YELLOW}[??]${NC} $*"; }

REPO="benjiDev028/e-commerce"
VPS_HOST="${VPS_HOST:-}"
VPS_USER="${VPS_USER:-}"
FAILURES=0

echo "=== Check CI/CD Deploy Ready ==="
echo ""

# ============================
# 1. GitHub Secrets
# ============================
echo ">>> Secrets GitHub"

if ! command -v gh &>/dev/null; then
  info "gh CLI absent — skip vérification secrets GitHub"
  echo "     Installe gh : https://cli.github.com"
else
  REQUIRED_SECRETS=(
    "VPS_HOST"
    "VPS_USER"
    "VPS_SSH_KEY"
    "GHCR_PAT"
    "REACT_APP_API_URL"
    "REACT_APP_CATALOG_URL"
    "REACT_APP_TENANT_URL"
    "REACT_APP_CART_URL"
    "REACT_APP_ORDER_URL"
    "REACT_APP_PAYMENT_URL"
    "REACT_APP_GOOGLE_MAPS_API_KEY"
  )

  EXISTING=$(gh secret list -R "$REPO" 2>/dev/null | awk '{print $1}' || echo "")

  for secret in "${REQUIRED_SECRETS[@]}"; do
    if echo "$EXISTING" | grep -qx "$secret"; then
      ok "$secret"
    else
      fail "$secret manquant → lance ./scripts/add-gh-secrets.sh"
    fi
  done
fi

# ============================
# 2. Connexion VPS
# ============================
echo ""
echo ">>> Connexion VPS"

if [ -z "$VPS_HOST" ] || [ -z "$VPS_USER" ]; then
  info "VPS_HOST ou VPS_USER non fourni — skip vérifications VPS"
  echo "     Usage : VPS_HOST=x.x.x.x VPS_USER=ubuntu $0"
else
  if ssh -o ConnectTimeout=5 -o BatchMode=yes "${VPS_USER}@${VPS_HOST}" "echo ok" &>/dev/null; then
    ok "SSH ${VPS_USER}@${VPS_HOST}"
  else
    fail "SSH impossible vers ${VPS_USER}@${VPS_HOST}"
    echo "       Vérifie ta clé SSH et l'IP du VPS"
    echo "       Pour ajouter ta clé : ssh-copy-id ${VPS_USER}@${VPS_HOST}"
  fi

  # ============================
  # 3. Environnement VPS
  # ============================
  echo ""
  echo ">>> Environnement VPS"

  ssh "${VPS_USER}@${VPS_HOST}" bash << 'REMOTE'
RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; NC='\033[0m'
ok()   { echo -e "  ${GREEN}[OK]${NC} $*"; }
fail() { echo -e "  ${RED}[FAIL]${NC} $*"; }
info() { echo -e "  ${YELLOW}[??]${NC} $*"; }

# Docker
if command -v docker &>/dev/null; then
  ok "Docker $(docker --version | awk '{print $3}' | tr -d ',')"
else
  fail "Docker non installé → lance setup-vps.sh"
fi

# Docker Compose
if docker compose version &>/dev/null 2>&1; then
  ok "Docker Compose $(docker compose version --short)"
else
  fail "docker compose plugin manquant → Docker Engine >= 23 requis"
fi

# Dossier app
if [ -d /opt/e-commerce ]; then
  ok "/opt/e-commerce existe"
else
  fail "/opt/e-commerce manquant → lance setup-vps.sh"
fi

# docker-compose.prod.yml
if [ -f /opt/e-commerce/docker-compose.prod.yml ]; then
  ok "docker-compose.prod.yml présent"
else
  fail "docker-compose.prod.yml manquant → lance deploy-envs.sh"
fi

# Fichiers .env
for f in .env.user .env.catalog .env.tenant .env.cart .env.order .env.payment .env.notification; do
  if [ -f "/opt/e-commerce/$f" ]; then
    ok "$f présent"
  else
    fail "$f manquant → lance deploy-envs.sh"
  fi
done

# GHCR login (test pull d'une image publique)
if docker system info 2>/dev/null | grep -qi "ghcr.io"; then
  ok "GHCR login actif"
else
  info "GHCR login : sera fait par le CI (GHCR_PAT secret)"
fi

# Groupe docker
if groups "$USER" | grep -q docker; then
  ok "User dans groupe docker"
else
  fail "User $USER PAS dans le groupe docker → sudo usermod -aG docker $USER puis re-connexion"
fi
REMOTE
fi

# ============================
# Résultat final
# ============================
echo ""
echo "=================================="
if [ "$FAILURES" -eq 0 ]; then
  echo -e "${GREEN}Tout est en ordre !${NC} Push sur master pour déclencher le déploiement."
else
  echo -e "${RED}$FAILURES problème(s) détecté(s).${NC} Corrige-les puis relance ce script."
  exit 1
fi
