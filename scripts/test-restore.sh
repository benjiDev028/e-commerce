#!/bin/bash
# =============================================================================
# test-restore.sh — Prouve que la dernière sauvegarde prod est restaurable,
# SANS toucher à la prod : chaque base est restaurée dans un Postgres jetable
# (sans réseau), puis le nombre de lignes de chaque table est comparé à la prod.
#
# Usage (depuis le PC) : ssh root@217.77.6.90 'bash -s' < scripts/test-restore.sh
# À relancer de temps en temps (une sauvegarde jamais restaurée n'est pas vérifiée).
# Note : des écarts sont possibles si la prod a reçu des commandes depuis la sauvegarde.
# =============================================================================
set -u
D=$(ls -1d /opt/backups/prod/20*/ | tail -1); D=${D%/}
docker rm -f restore-test >/dev/null 2>&1
docker run -d --name restore-test --network none -e POSTGRES_PASSWORD=t -e POSTGRES_USER=multi postgres:16-alpine >/dev/null
for i in $(seq 1 30); do docker exec restore-test pg_isready -U multi -q && break; sleep 1; done; sleep 2
counts() { # $1 conteneur $2 base
  for t in $(docker exec "$1" psql -U multi -d "$2" -Atc "select tablename from pg_tables where schemaname='public' order by 1"); do
    echo "$t=$(docker exec "$1" psql -U multi -d "$2" -Atc "select count(*) from \"$t\"")"
  done
}
ok=0; ko=0
for db in user catalog tenant cart order payment notification; do
  docker exec restore-test createdb -U multi "multi_$db"
  err=$(docker exec -i restore-test pg_restore -U multi -d "multi_$db" --no-owner < "$D/multi_$db.dump" 2>&1)
  a=$(counts "multi_postgres_$db" "multi_$db"); b=$(counts restore-test "multi_$db")
  n=$(echo "$a" | wc -l); rows=$(echo "$a" | awk -F= '{s+=$2} END{print s}')
  if [ "$a" = "$b" ]; then echo "OK   multi_$db : $n tables, $rows lignes identiques"; ok=$((ok+1))
  else echo "DIFF multi_$db"; diff <(echo "$a") <(echo "$b") | head -5; ko=$((ko+1)); fi
  [ -n "$err" ] && echo "     pg_restore : $(echo "$err" | head -2)"
done
docker rm -f restore-test >/dev/null
echo "Bilan : $ok OK, $ko différence(s) — sauvegarde $(basename $D)"
