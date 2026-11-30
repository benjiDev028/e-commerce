#!/bin/bash
# =============================================================================
# backup-db.sh — Sauvegarde des 7 bases Postgres + fichiers envoyés (photos
# produits, pièces d'identité vendeurs). S'exécute SUR le VPS (cron chaque nuit).
#
# Usage : ENV=prod ./backup-db.sh      (ou ENV=qa)
# Résultat : $BACKUP_ROOT/<env>/<AAAA-MM-JJ_HHMM>/{multi_user.dump, …, uploads_*.tar.gz}
# Rotation : les sauvegardes de plus de KEEP_DAYS jours sont supprimées.
# Copie hors VPS : scripts/pull-backups.sh, lancé depuis le PC.
# =============================================================================
set -euo pipefail

ENV="${ENV:-prod}"
BACKUP_ROOT="${BACKUP_ROOT:-/opt/backups}"
KEEP_DAYS="${KEEP_DAYS:-14}"
DB_USER="${DB_USER:-multi}"

case "$ENV" in
  prod) PREFIX="multi_" ;;
  qa)   PREFIX="multi_qa_" ;;
  *)    echo "ENV doit valoir prod ou qa" >&2; exit 1 ;;
esac

DATABASES="user catalog tenant cart order payment notification"
# conteneur:dossier — fichiers envoyés par les utilisateurs
UPLOADS="catalog_api:/app/uploads tenant_api:/app/uploads tenant_api:/app/private_uploads order_api:/app/private_uploads"

STAMP="$(date +%Y-%m-%d_%H%M)"
DEST="$BACKUP_ROOT/$ENV/$STAMP"
TMP="$DEST.partial"
mkdir -p "$TMP"
chmod 700 "$BACKUP_ROOT" "$BACKUP_ROOT/$ENV" 2>/dev/null || true   # pièces d'identité : accès restreint

log() { echo "[$(date '+%F %T')] $*"; }
errors=0

for db in $DATABASES; do
  container="${PREFIX}postgres_${db}"
  out="$TMP/multi_${db}.dump"
  # Format custom (-Fc) : compressé, restauration sélective avec pg_restore
  if docker exec "$container" pg_dump -U "$DB_USER" -d "multi_${db}" -Fc > "$out" && [ -s "$out" ]; then
    log "OK   multi_${db} ($(du -h "$out" | cut -f1))"
  else
    log "ÉCHEC multi_${db} (conteneur $container)"
    rm -f "$out"
    errors=$((errors + 1))
  fi
done

for entry in $UPLOADS; do
  container="${PREFIX}${entry%%:*}"
  dir="${entry#*:}"
  out="$TMP/uploads_${entry%%_api:*}_$(basename "$dir").tar.gz"
  if docker exec "$container" test -d "$dir"; then
    if docker exec "$container" tar -C "$dir" -czf - . > "$out"; then
      log "OK   $container:$dir ($(du -h "$out" | cut -f1))"
    else
      log "ÉCHEC $container:$dir"
      rm -f "$out"
      errors=$((errors + 1))
    fi
  else
    log "--   $container:$dir absent, ignoré"
  fi
done

# Empreintes : le PC vérifie que sa copie est intacte (pull-backups.sh)
(cd "$TMP" && sha256sum -- * > SHA256SUMS)

# Dossier renommé seulement à la fin : un dossier sans « .partial » est complet
mv "$TMP" "$DEST"
chmod -R go-rwx "$DEST"

# Rotation (dossiers complets et restes de sauvegardes interrompues)
find "$BACKUP_ROOT/$ENV" -mindepth 1 -maxdepth 1 -type d -mtime +"$KEEP_DAYS" -exec rm -rf {} +

log "Terminé : $DEST ($(du -sh "$DEST" | cut -f1)), $errors erreur(s)"
[ "$errors" -eq 0 ]
