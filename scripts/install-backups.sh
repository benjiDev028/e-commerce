#!/bin/bash
# =============================================================================
# install-backups.sh — Installe les sauvegardes automatiques sur le VPS (depuis le PC).
#   - copie backup-db.sh et restore-db.sh dans /opt/backups/bin
#   - cron : prod chaque nuit à 02:30, QA à 03:15 (heure du serveur)
#   - lance une première sauvegarde QA pour vérifier que tout fonctionne
# Relançable sans risque : les lignes cron sont remplacées, pas dupliquées.
#
# Usage : VPS_HOST=217.77.6.90 VPS_USER=benjivps ./scripts/install-backups.sh
# =============================================================================
set -euo pipefail

VPS_HOST="${VPS_HOST:-217.77.6.90}"
VPS_USER="${VPS_USER:-benjivps}"
DIR="$(cd "$(dirname "$0")" && pwd)"
TARGET="${VPS_USER}@${VPS_HOST}"

echo "==> Copie des scripts vers $TARGET:/opt/backups/bin"
ssh "$TARGET" '[ -w /opt/backups/bin ] || { sudo mkdir -p /opt/backups/bin && sudo chown -R "$USER:$USER" /opt/backups; }; chmod 700 /opt/backups'
scp -q "$DIR/backup-db.sh" "$DIR/restore-db.sh" "$TARGET:/opt/backups/bin/"
ssh "$TARGET" 'chmod 700 /opt/backups/bin/*.sh'

echo "==> Tâches cron"
ssh "$TARGET" 'bash -s' <<'EOF'
set -euo pipefail
tmp="$(mktemp)"
crontab -l 2>/dev/null | grep -v "/opt/backups/bin/backup-db.sh" > "$tmp" || true
cat >> "$tmp" <<'CRON'
30 2 * * * ENV=prod /opt/backups/bin/backup-db.sh >> /opt/backups/backup-prod.log 2>&1
15 3 * * * ENV=qa KEEP_DAYS=3 /opt/backups/bin/backup-db.sh >> /opt/backups/backup-qa.log 2>&1
CRON
crontab "$tmp" && rm -f "$tmp"
crontab -l | grep backup-db.sh
EOF

echo "==> Première sauvegarde (QA) pour vérifier"
ssh "$TARGET" 'ENV=qa KEEP_DAYS=3 /opt/backups/bin/backup-db.sh'

echo ""
echo "Installé. Copie sur le PC : ./scripts/pull-backups.sh"
echo "Test de restauration (QA) : ssh $TARGET 'ENV=qa /opt/backups/bin/restore-db.sh --list'"
