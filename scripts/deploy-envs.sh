#!/bin/bash
# =============================================================================
# deploy-envs.sh — Envoie les fichiers .env de prod sur le VPS
# Usage: VPS_HOST=x.x.x.x VPS_USER=ubuntu GHCR_PAT=xxx ./scripts/deploy-envs.sh
#
# Lance ça :
#   - Une fois avant le premier déploiement
#   - À chaque fois qu'un .env change en prod
# =============================================================================
set -euo pipefail

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; NC='\033[0m'
ok()   { echo -e "  ${GREEN}[OK]${NC} $*"; }
fail() { echo -e "  ${RED}[FAIL]${NC} $*"; }
info() { echo -e "  ${YELLOW}[INFO]${NC} $*"; }

VPS_HOST="${VPS_HOST:-}"
VPS_USER="${VPS_USER:-}"
GHCR_PAT="${GHCR_PAT:-}"

if [ -z "$VPS_HOST" ] || [ -z "$VPS_USER" ]; then
  echo "Usage: VPS_HOST=x.x.x.x VPS_USER=ubuntu GHCR_PAT=xxx ./scripts/deploy-envs.sh"
  echo ""
  echo "GHCR_PAT est optionnel si GHCR est déjà configuré sur le VPS."
  exit 1
fi

REMOTE_DIR="/opt/e-commerce"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"

cd "$PROJECT_DIR"

# ---- Vérification des .env locaux ----
echo "==> Vérification des fichiers .env locaux..."
MISSING=0
ENV_FILES=(.env.user .env.catalog .env.tenant .env.cart .env.order .env.payment .env.notification)

for f in "${ENV_FILES[@]}"; do
  if [ -f "$f" ]; then
    ok "$f"
  else
    fail "$f MANQUANT"
    MISSING=1
  fi
done

if [ "$MISSING" -eq 1 ]; then
  echo ""
  echo "Fichiers .env manquants. Crée-les à partir des exemples :"
  for f in "${ENV_FILES[@]}"; do
    service="${f#.env.}"
    example=".env.${service}.ci.example"
    if [ ! -f "$f" ] && [ -f "$example" ]; then
      echo "  cp $example $f  # puis édite les vraies valeurs"
    fi
  done
  exit 1
fi

# ---- Test SSH ----
echo ""
echo "==> Test connexion SSH..."
if ! ssh -o ConnectTimeout=5 -o BatchMode=yes "${VPS_USER}@${VPS_HOST}" "echo ok" &>/dev/null; then
  fail "Impossible de se connecter. Lance d'abord setup-vps.sh"
  exit 1
fi
ok "SSH OK"

# ---- Vérification dossier distant ----
echo ""
echo "==> Vérification du dossier $REMOTE_DIR sur le VPS..."
if ! ssh "${VPS_USER}@${VPS_HOST}" "[ -d $REMOTE_DIR ]"; then
  fail "$REMOTE_DIR n'existe pas sur le VPS."
  echo "  Lance d'abord : VPS_HOST=$VPS_HOST VPS_USER=$VPS_USER ./scripts/setup-vps.sh"
  exit 1
fi
ok "$REMOTE_DIR existe"

# ---- Upload docker-compose.prod.yml ----
echo ""
echo "==> Upload docker-compose.prod.yml..."
scp docker-compose.prod.yml "${VPS_USER}@${VPS_HOST}:${REMOTE_DIR}/"
ok "docker-compose.prod.yml"

# ---- Upload .env files ----
echo ""
echo "==> Upload des .env files..."
for f in "${ENV_FILES[@]}"; do
  scp "$f" "${VPS_USER}@${VPS_HOST}:${REMOTE_DIR}/"
  ok "$f"
done

# ---- Login GHCR sur le VPS ----
if [ -n "$GHCR_PAT" ]; then
  echo ""
  echo "==> Login GHCR sur le VPS..."
  ssh "${VPS_USER}@${VPS_HOST}" \
    "echo '${GHCR_PAT}' | docker login ghcr.io -u benjidev028 --password-stdin"
  ok "GHCR login OK"
else
  info "GHCR_PAT non fourni — le CI/CD s'en charge automatiquement"
fi

# ---- Résumé ----
echo ""
echo "==> Tous les fichiers sont sur le VPS !"
echo ""
echo "Prochaine étape : vérifier que tout est en place"
echo "  VPS_HOST=$VPS_HOST VPS_USER=$VPS_USER ./scripts/check-deploy-ready.sh"
