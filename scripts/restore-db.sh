#!/bin/bash
# =============================================================================
# restore-db.sh — Restaure une sauvegarde faite par backup-db.sh. S'exécute SUR le VPS.
#
# Usage : ENV=qa ./restore-db.sh 2026-10-16_0230              (tout)
#         ENV=qa ./restore-db.sh 2026-10-16_0230 order payment (bases choisies)
#         ENV=qa ./restore-db.sh --list                        (sauvegardes disponibles)
#
# ⚠️ Remplace les données actuelles. Les API concernées sont arrêtées pendant
#    la restauration puis redémarrées. Confirmation demandée avant d'agir.
# =============================================================================
set -euo pipefail

ENV="${ENV:-qa}"
BACKUP_ROOT="${BACKUP_ROOT:-/opt/backups}"
DB_USER="${DB_USER:-multi}"

case "$ENV" in
  prod) PREFIX="multi_" ;;
  qa)   PREFIX="multi_qa_" ;;
  *)    echo "ENV doit valoir prod ou qa" >&2; exit 1 ;;
esac

if [ "${1:-}" = "--list" ] || [ -z "${1:-}" ]; then
  echo "Sauvegardes $ENV disponibles :"
  ls -1 "$BACKUP_ROOT/$ENV" | grep -v '\.partial$' || echo "  (aucune)"
  [ -n "${1:-}" ] && exit 0
  echo; echo "Usage : ENV=$ENV $0 <sauvegarde> [bases…]"; exit 1
fi

SRC="$BACKUP_ROOT/$ENV/$1"; shift
[ -d "$SRC" ] || { echo "Sauvegarde introuvable : $SRC" >&2; exit 1; }
DATABASES="${*:-user catalog tenant cart order payment notification}"

# Service API de chaque base (notification : conteneur sans suffixe _api)
api_of() { [ "$1" = notification ] && echo "${PREFIX}notification" || echo "${PREFIX}$1_api"; }

echo "Restauration de $SRC sur l'environnement « $ENV »"
echo "Bases : $DATABASES"
[ "$ENV" = prod ] && echo "⚠️  PRODUCTION : les données actuelles seront remplacées."
read -r -p "Tapez RESTAURER pour confirmer : " answer
[ "$answer" = "RESTAURER" ] || { echo "Annulé."; exit 1; }

for db in $DATABASES; do
  dump="$SRC/multi_${db}.dump"
  [ -s "$dump" ] || { echo "--   multi_${db} : pas de dump, ignoré"; continue; }
  api="$(api_of "$db")"
  docker stop "$api" >/dev/null 2>&1 || true
  # --clean --if-exists : supprime puis recrée les objets ; --no-owner : rôle « multi » partout
  docker exec -i "${PREFIX}postgres_${db}" \
    pg_restore -U "$DB_USER" -d "multi_${db}" --clean --if-exists --no-owner --single-transaction < "$dump"
  docker start "$api" >/dev/null 2>&1 || true
  echo "OK   multi_${db}"
done

read -r -p "Restaurer aussi les fichiers envoyés (photos, pièces d'identité) ? [o/N] " files
if [ "$files" = "o" ]; then
  for entry in catalog_api:/app/uploads tenant_api:/app/uploads tenant_api:/app/private_uploads; do
    archive="$SRC/uploads_${entry%%_api:*}_$(basename "${entry#*:}").tar.gz"
    [ -s "$archive" ] || continue
    docker exec -i "${PREFIX}${entry%%:*}" tar -C "${entry#*:}" -xzf - < "$archive"
    echo "OK   ${entry}"
  done
fi
echo "Restauration terminée."
