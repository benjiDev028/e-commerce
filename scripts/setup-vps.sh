#!/bin/bash
# =============================================================================
# setup-vps.sh — Initialisation du VPS (une seule fois)
# Usage: VPS_HOST=217.77.6.90 VPS_USER=ubuntu ./scripts/setup-vps.sh
# =============================================================================
set -euo pipefail

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; NC='\033[0m'
ok()   { echo -e "  ${GREEN}[OK]${NC} $*"; }
fail() { echo -e "  ${RED}[FAIL]${NC} $*"; }
info() { echo -e "  ${YELLOW}[INFO]${NC} $*"; }

VPS_HOST="${VPS_HOST:-}"
VPS_USER="${VPS_USER:-}"

if [ -z "$VPS_HOST" ] || [ -z "$VPS_USER" ]; then
  echo "Usage: VPS_HOST=217.77.6.90 VPS_USER=ubuntu ./scripts/setup-vps.sh"
  exit 1
fi

echo "==> Setup VPS ${VPS_USER}@${VPS_HOST}"
echo ""

# Test connexion SSH avant tout
echo "==> Test connexion SSH..."
if ! ssh -o ConnectTimeout=5 -o BatchMode=yes "${VPS_USER}@${VPS_HOST}" "echo ok" &>/dev/null; then
  fail "Impossible de se connecter en SSH."
  echo ""
  echo "Vérifie que :"
  echo "  - L'IP du VPS est correcte : $VPS_HOST"
  echo "  - Ta clé SSH est dans ~/.ssh/authorized_keys sur le VPS"
  echo "  - Le port 22 est ouvert (firewall Contabo)"
  echo ""
  echo "Pour copier ta clé sur le VPS (avec mot de passe) :"
  echo "  ssh-copy-id ${VPS_USER}@${VPS_HOST}"
  exit 1
fi
ok "SSH OK"

echo ""
echo "==> Installation sur le VPS..."

ssh "${VPS_USER}@${VPS_HOST}" bash << 'REMOTE'
set -e

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; NC='\033[0m'
ok()   { echo -e "  ${GREEN}[OK]${NC} $*"; }
fail() { echo -e "  ${RED}[FAIL]${NC} $*"; }
info() { echo -e "  ${YELLOW}[INFO]${NC} $*"; }

# ---- Docker ----
if command -v docker &>/dev/null; then
  ok "Docker déjà installé ($(docker --version | awk '{print $3}' | tr -d ','))"
else
  info "Installation de Docker..."
  curl -fsSL https://get.docker.com | sh
  ok "Docker installé"
fi

# ---- Groupe docker ----
if groups "$USER" | grep -q docker; then
  ok "User $USER est dans le groupe docker"
else
  info "Ajout de $USER dans le groupe docker..."
  sudo usermod -aG docker "$USER"
  info "Re-connexion SSH nécessaire pour activer le groupe"
fi

# ---- Docker Compose v2 ----
if docker compose version &>/dev/null 2>&1; then
  ok "Docker Compose $(docker compose version --short)"
else
  fail "docker compose plugin manquant — installe Docker Engine >= 23"
  exit 1
fi

# ---- Dossier app ----
if [ -d /opt/e-commerce ]; then
  ok "/opt/e-commerce existe déjà"
else
  sudo mkdir -p /opt/e-commerce
  sudo chown "$USER:$USER" /opt/e-commerce
  ok "/opt/e-commerce créé"
fi

# ---- Résumé ----
echo ""
echo "Setup VPS terminé !"
REMOTE

echo ""
echo "==> Prochaines étapes :"
echo ""
echo "  1. Déployer les fichiers .env sur le VPS :"
echo "     VPS_HOST=217.77.6.90 VPS_USER=benjivps GHCR_PAT=<ton_token> ./scripts/deploy-envs.sh"
echo ""
echo "  2. Ajouter les secrets GitHub (voir instructions dans scripts/add-gh-secrets.sh)"
echo "     ./scripts/add-gh-secrets.sh"
echo ""
echo "  3. Vérifier que tout est prêt :"
echo "     VPS_HOST=217.77.6.90 VPS_USER=benjivps ./scripts/check-deploy-ready.sh"
echo ""
echo "  4. Push sur master → le CI/CD déploie automatiquement"
