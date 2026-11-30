#!/bin/bash
# =============================================================================
# pull-backups.sh — Copie les sauvegardes du VPS vers ce PC (copie hors serveur).
# Lancé depuis le PC, à la main ou par une tâche planifiée.
#
# Usage : ./scripts/pull-backups.sh
#         VPS_HOST=… VPS_USER=… LOCAL_DIR=… ./scripts/pull-backups.sh
# Rotation locale : LOCAL_KEEP_DAYS jours (30 par défaut).
# =============================================================================
set -euo pipefail

VPS_HOST="${VPS_HOST:-217.77.6.90}"
VPS_USER="${VPS_USER:-benjivps}"
LOCAL_DIR="${LOCAL_DIR:-$HOME/zariha-backups}"
LOCAL_KEEP_DAYS="${LOCAL_KEEP_DAYS:-30}"

mkdir -p "$LOCAL_DIR"
chmod 700 "$LOCAL_DIR"

# Sauvegardes complètes de prod seulement (les dossiers .partial sont en cours d'écriture)
rsync -az --exclude '*.partial' "${VPS_USER}@${VPS_HOST}:/opt/backups/prod/" "$LOCAL_DIR/prod/"

find "$LOCAL_DIR/prod" -mindepth 1 -maxdepth 1 -type d -mtime +"$LOCAL_KEEP_DAYS" -exec rm -rf {} +

# Intégrité : empreintes identiques à celles calculées sur le VPS, 7 bases non vides
LOG="$LOCAL_DIR/pull.log"
errors=0
for d in "$LOCAL_DIR"/prod/20*/; do
  [ -f "$d/SHA256SUMS" ] || continue   # sauvegardes antérieures aux empreintes
  if ! (cd "$d" && sha256sum --quiet -c SHA256SUMS >/dev/null 2>&1); then
    echo "ÉCHEC $(basename "$d") : copie corrompue" | tee -a "$LOG"; errors=$((errors + 1))
  elif [ "$(find "$d" -name 'multi_*.dump' -size +1k | wc -l)" -lt 7 ]; then
    echo "ÉCHEC $(basename "$d") : moins de 7 bases" | tee -a "$LOG"; errors=$((errors + 1))
  fi
done

latest="$(ls -1 "$LOCAL_DIR/prod" | sort | tail -1)"
echo "[$(date '+%F %T')] Copie à jour — dernière sauvegarde : ${latest:-aucune}, $errors erreur(s)" | tee -a "$LOG"
[ "$errors" -eq 0 ]
