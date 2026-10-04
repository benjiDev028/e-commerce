#!/usr/bin/env sh
set -eu

# Privilèges : root uniquement pour réparer les droits des volumes (créés
# root par d'anciennes images), l'application tourne en utilisateur "app".
if [ "$(id -u)" = "0" ] && id app >/dev/null 2>&1; then
  # Le code peut être monté par-dessus /app (dev/CI) : on recrée les dossiers.
  mkdir -p /app/logs /app/uploads
  chown -R app:app /app/logs /app/uploads 2>/dev/null || true
  # HOME hors /root : asyncpg y cherche ~/.postgresql/* (Permission denied).
  export HOME=/tmp
  RUN_AS="setpriv --reuid=app --regid=app --init-groups"
else
  RUN_AS=""
fi

echo "✅ Starting Multi-User Service..."

# --- Required environment variables ---
: "${DATABASE_URL:?DATABASE_URL is not set}"
: "${JWT_SECRET:?JWT_SECRET is not set}"

# Optional RabbitMQ URL
RABBITMQ_URL="${RABBITMQ_URL:-}"

# Configuration
export RUN_MIGRATIONS="${RUN_MIGRATIONS:-1}"
export LOCK_KEY="${MIGRATION_LOCK_KEY:-987654321}"
export DB_WAIT_SECONDS="${DB_WAIT_SECONDS:-60}"
export RABBIT_WAIT_SECONDS="${RABBIT_WAIT_SECONDS:-60}"
export MAX_RETRIES="${MIGRATION_MAX_RETRIES:-30}"
export SLEEP_SECONDS="${MIGRATION_RETRY_SLEEP:-2}"
export API_PORT="${API_PORT:-9000}"

# Convert async DB URL to sync for Alembic
export SYNC_DB_URL="$(echo "$DATABASE_URL" | sed 's/postgresql+asyncpg/postgresql+psycopg/g')"

# ---------------------------
# 1) Wait for PostgreSQL
# ---------------------------
echo "⏳ Waiting for PostgreSQL..."
python - <<'PY'
import os, time, sys
import sqlalchemy as sa
from sqlalchemy import text

url = os.environ["SYNC_DB_URL"]
wait_s = int(os.environ.get("DB_WAIT_SECONDS", 60))
engine = sa.create_engine(url, pool_pre_ping=True)
deadline = time.time() + wait_s

while True:
    try:
        with engine.connect() as c:
            c.execute(text("SELECT 1"))
        print("✅ PostgreSQL is ready.")
        sys.exit(0)
    except Exception as e:
        if time.time() > deadline:
            print(f"❌ PostgreSQL not ready in time: {e}")
            sys.exit(1)
        time.sleep(2)
PY

# ---------------------------
# 2) Wait for RabbitMQ
# ---------------------------
if [ -n "$RABBITMQ_URL" ]; then
  echo "⏳ Waiting for RabbitMQ..."
  python - <<'PY'
import os, time, socket, sys
from urllib.parse import urlparse

url = os.environ.get("RABBITMQ_URL", "")
wait_s = int(os.environ.get("RABBIT_WAIT_SECONDS", 60))

host, port = "rabbitmq", 5672
if url:
    try:
        u = urlparse(url)
        host = u.hostname or host
        port = u.port or port
    except Exception:
        pass

deadline = time.time() + wait_s
while True:
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        s.settimeout(3)
        s.connect((host, port))
        s.close()
        print("✅ RabbitMQ is ready.")
        sys.exit(0)
    except Exception as e:
        if time.time() > deadline:
            print(f"❌ RabbitMQ not ready in time: {e}")
            sys.exit(1)
        time.sleep(2)
PY
else
  echo "⚠️ RABBITMQ_URL not set => skipping RabbitMQ wait."
fi
# ---------------------------
# 3) Run Migrations
# ---------------------------
if [ "$RUN_MIGRATIONS" = "1" ]; then
  echo "🔒 Starting migrations with advisory lock..."

  # Export LOCK_KEY si pas défini
  export LOCK_KEY="${MIGRATION_LOCK_KEY:-987654321}"

  # Vérification rapide des variables
  echo "🔹 SYNC_DB_URL=$SYNC_DB_URL"
  echo "🔹 LOCK_KEY=$LOCK_KEY"
  echo "🔹 MAX_RETRIES=${MAX_RETRIES:-30}"
  echo "🔹 SLEEP_SECONDS=${SLEEP_SECONDS:-2}"

  # Fonction Python pour lock / upgrade / unlock
  python - <<'PY'
import os
import sqlalchemy as sa
from sqlalchemy import text
import subprocess
import sys
import time

lock_key = int(os.environ["LOCK_KEY"])
db_url = os.environ["SYNC_DB_URL"]
max_retries = int(os.environ.get("MAX_RETRIES", "30"))
sleep_s = int(os.environ.get("SLEEP_SECONDS", "2"))

engine = sa.create_engine(db_url, pool_pre_ping=True)

with engine.begin() as conn:
    # Acquire advisory lock
    conn.execute(text("SELECT pg_advisory_lock(:k)"), {"k": lock_key})
    print("✅ Advisory lock acquired.")

    # Retry loop for Alembic upgrade
    for attempt in range(1, max_retries + 1):
        try:
            subprocess.run(["alembic", "upgrade", "head"], check=True)
            print("✅ Migrations applied successfully")
            break
        except subprocess.CalledProcessError as e:
            print(f"⚠️ Migration attempt {attempt}/{max_retries} failed: {e}")
            if attempt == max_retries:
                print("❌ Maximum retries reached. Exiting.")
                sys.exit(1)
            time.sleep(sleep_s)

    # Release advisory lock
    conn.execute(text("SELECT pg_advisory_unlock(:k)"), {"k": lock_key})
    print("✅ Advisory lock released.")
PY

else
  echo "⚠️ RUN_MIGRATIONS=$RUN_MIGRATIONS => skipping migrations."
fi


# ---------------------------
# 4) Seed data
# ---------------------------
export RUN_SEED="${RUN_SEED:-1}"
if [ "$RUN_SEED" = "1" ]; then
  echo "🌱 Running seed..."
  python seed.py
else
  echo "⚠️ RUN_SEED=$RUN_SEED => skipping seed."
fi

# ---------------------------
# 5) Start FastAPI
# ---------------------------
echo "🚀 Starting Multi-User API on port $API_PORT..."
if [ "${UVICORN_RELOAD:-0}" = "1" ]; then
  exec $RUN_AS uvicorn app.main:app --host 0.0.0.0 --port "$API_PORT" --reload
else
  exec $RUN_AS uvicorn app.main:app --host 0.0.0.0 --port "$API_PORT" --workers "${UVICORN_WORKERS:-4}"
fi