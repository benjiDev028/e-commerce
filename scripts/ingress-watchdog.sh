#!/bin/sh
# Chien de garde de ingress_nginx (reverse proxy HTTPS partagé du VPS).
#
# - Si un autre programme prend le port 80/443 (ex. nginx système redémarré
#   par unattended-upgrades le 2026-11-05), on le note et on relance ingress.
# Le rechargement des certificats est géré par ingress_nginx lui-même (toutes les 6 h).
#
# Installation sur le VPS (root) :
#   install -m 755 ingress-watchdog.sh /usr/local/bin/ingress-watchdog.sh
#   echo '*/5 * * * * root /usr/local/bin/ingress-watchdog.sh' > /etc/cron.d/ingress-watchdog
# Journal : /var/log/ingress-watchdog.log

LOG=/var/log/ingress-watchdog.log
DIR=/home/benjivps/ingress
log() { echo "$(date '+%F %T') $*" >> "$LOG"; }

for p in 80 443; do
  owner=$(ss -ltnpH "sport = :$p" | grep -oE '\(\("[^"]+"' | head -1 | tr -d '("')
  if [ -n "$owner" ] && [ "$owner" != "docker-proxy" ]; then
    log "ALERTE port $p pris par $owner"
  fi
done

if ! docker port ingress_nginx 443 >/dev/null 2>&1 || [ -z "$(ss -ltnH 'sport = :443')" ]; then
  log "ingress_nginx sans port 443 -> recréation"
  (cd "$DIR" && docker compose up -d --force-recreate nginx) >> "$LOG" 2>&1
fi
