#!/bin/bash
# =============================================================================
# add-gh-secrets.sh — Configure les secrets GitHub pour le CI/CD
# Usage: ./scripts/add-gh-secrets.sh
#
# Prérequis : gh CLI installé et authentifié (gh auth login)
# =============================================================================
set -euo pipefail

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; NC='\033[0m'
ok()   { echo -e "  ${GREEN}[OK]${NC} $*"; }
fail() { echo -e "  ${RED}[FAIL]${NC} $*"; }
info() { echo -e "  ${YELLOW}[INFO]${NC} $*"; }

REPO="benjiDev028/e-commerce"

# ---- Vérification gh CLI ----
if ! command -v gh &>/dev/null; then
  fail "gh CLI non installé."
  echo "  Installe-le : https://cli.github.com"
  exit 1
fi

if ! gh auth status &>/dev/null; then
  fail "gh CLI non authentifié. Lance : gh auth login"
  exit 1
fi

echo "==> Configuration des secrets GitHub pour $REPO"
echo ""
echo "Tu vas être guidé pour définir chaque secret."
echo "Les valeurs saisies ne s'affichent PAS à l'écran (sécurité)."
echo ""

set_secret() {
  local name="$1"
  local description="$2"
  local example="${3:-}"

  echo "--- $name ---"
  echo "  $description"
  [ -n "$example" ] && echo "  Exemple : $example"

  # Vérifie si le secret existe déjà
  if gh secret list -R "$REPO" 2>/dev/null | grep -q "^${name}"; then
    read -r -p "  Secret existe déjà. Remplacer ? (o/N) " confirm
    if [[ ! "$confirm" =~ ^[Oo]$ ]]; then
      ok "$name conservé (inchangé)"
      echo ""
      return
    fi
  fi

  read -r -s -p "  Valeur : " value
  echo ""

  if [ -z "$value" ]; then
    fail "$name ignoré (valeur vide)"
  else
    echo "$value" | gh secret set "$name" -R "$REPO" --body -
    ok "$name défini"
  fi
  echo ""
}

# ---- Secrets VPS ----
echo ">>> Connexion VPS"
echo ""

set_secret "VPS_HOST" \
  "L'IP publique de ton VPS Contabo" \
  "185.123.45.67"

set_secret "VPS_USER" \
  "L'utilisateur SSH sur le VPS (souvent 'root' ou 'ubuntu')" \
  "ubuntu"

echo "--- VPS_SSH_KEY ---"
echo "  La clé SSH PRIVÉE utilisée par GitHub Actions pour se connecter au VPS."
echo ""
echo "  Si tu n'as pas encore de clé dédiée au CI, génère-en une maintenant :"
echo "    ssh-keygen -t ed25519 -C 'github-actions-deploy' -f ~/.ssh/id_ed25519_deploy -N ''"
echo "    cat ~/.ssh/id_ed25519_deploy.pub >> ~/.ssh/authorized_keys   # sur le VPS"
echo "    (ou : ssh-copy-id -i ~/.ssh/id_ed25519_deploy.pub user@IP_VPS)"
echo ""
echo "  Puis copie la clé PRIVÉE (~/.ssh/id_ed25519_deploy) ici."
echo ""

if gh secret list -R "$REPO" 2>/dev/null | grep -q "^VPS_SSH_KEY"; then
  read -r -p "  Secret existe déjà. Remplacer ? (o/N) " confirm
  if [[ ! "$confirm" =~ ^[Oo]$ ]]; then
    ok "VPS_SSH_KEY conservé (inchangé)"
    echo ""
  else
    echo "  Colle la clé privée (plusieurs lignes), puis tape CTRL+D :"
    key_value=$(cat)
    if [ -n "$key_value" ]; then
      echo "$key_value" | gh secret set "VPS_SSH_KEY" -R "$REPO" --body -
      ok "VPS_SSH_KEY défini"
    else
      fail "VPS_SSH_KEY ignoré (valeur vide)"
    fi
    echo ""
  fi
else
  echo "  Colle la clé privée (plusieurs lignes), puis tape CTRL+D :"
  key_value=$(cat)
  if [ -n "$key_value" ]; then
    echo "$key_value" | gh secret set "VPS_SSH_KEY" -R "$REPO" --body -
    ok "VPS_SSH_KEY défini"
  else
    fail "VPS_SSH_KEY ignoré (valeur vide)"
  fi
  echo ""
fi

# ---- GHCR PAT ----
echo ">>> GHCR (GitHub Container Registry)"
echo ""
echo "  Génère un Personal Access Token sur GitHub avec la permission 'write:packages' :"
echo "  https://github.com/settings/tokens/new?scopes=write:packages,read:packages"
echo ""

set_secret "GHCR_PAT" \
  "Token GitHub avec permission write:packages (pour push/pull images Docker)" \
  "ghp_xxxxxxxxxxxx"

# ---- URLs Frontend ----
echo ">>> URLs des APIs (pour le build du frontend React)"
echo "  Format : http://IP_VPS:PORT ou https://ton-domaine.com/api"
echo ""

VPS_IP_HINT=""
if gh secret list -R "$REPO" 2>/dev/null | grep -q "^VPS_HOST"; then
  VPS_IP_HINT=$(gh secret list -R "$REPO" 2>/dev/null | grep "^VPS_HOST" || true)
fi

set_secret "REACT_APP_API_URL" \
  "URL du service User (port 9000)" \
  "http://185.x.x.x:9000"

set_secret "REACT_APP_CATALOG_URL" \
  "URL du service Catalog (port 9002)" \
  "http://185.x.x.x:9002"

set_secret "REACT_APP_TENANT_URL" \
  "URL du service Tenant (port 9001)" \
  "http://185.x.x.x:9001"

set_secret "REACT_APP_CART_URL" \
  "URL du service Cart (port 9003)" \
  "http://185.x.x.x:9003"

set_secret "REACT_APP_ORDER_URL" \
  "URL du service Order (port 9004)" \
  "http://185.x.x.x:9004"

set_secret "REACT_APP_PAYMENT_URL" \
  "URL du service Payment (port 9006)" \
  "http://185.x.x.x:9006"

set_secret "REACT_APP_GOOGLE_MAPS_API_KEY" \
  "Clé API Google Maps (Google Cloud Console → APIs & Services → Credentials)" \
  "AIzaSyXXXXXXXXXXXXXXXXXXXXXXXXXXXX"

# ---- Résumé ----
echo ""
echo "==> Résumé des secrets configurés :"
gh secret list -R "$REPO" | sort

echo ""
echo "==> Prochaine étape :"
echo "  VPS_HOST=<ip> VPS_USER=<user> ./scripts/check-deploy-ready.sh"
