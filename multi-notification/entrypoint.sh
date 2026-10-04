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

MODE="${1:-${SERVICE_MODE:-api}}"

echo "Starting Multi-notification Service in $MODE mode..."

: "${DATABASE_URL:?DATABASE_URL is not set}"
: "${RABBITMQ_URL:?RABBITMQ_URL is not set}"

export RUN_MIGRATIONS="${RUN_MIGRATIONS:-1}"
export LOCK_KEY="${MIGRATION_LOCK_KEY:-555666777}"
export DB_WAIT_SECONDS="${DB_WAIT_SECONDS:-60}"
export RABBIT_WAIT_SECONDS="${RABBIT_WAIT_SECONDS:-60}"
export MAX_RETRIES="${MIGRATION_MAX_RETRIES:-30}"
export SLEEP_SECONDS="${MIGRATION_RETRY_SLEEP:-2}"
export API_PORT="${API_PORT:-9005}"
export SYNC_DB_URL="$(echo "$DATABASE_URL" | sed 's/postgresql+asyncpg/postgresql+psycopg/g')"

echo "Waiting for PostgreSQL..."
python - <<'PY'
import os, sys, time
import sqlalchemy as sa
from sqlalchemy import text

url = os.environ["SYNC_DB_URL"]
deadline = time.time() + int(os.environ.get("DB_WAIT_SECONDS", "60"))
engine = sa.create_engine(url, pool_pre_ping=True)

while True:
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        print("PostgreSQL is ready.")
        sys.exit(0)
    except Exception as exc:
        if time.time() > deadline:
            print(f"PostgreSQL not ready in time: {exc}")
            sys.exit(1)
        time.sleep(2)
PY

echo "Waiting for RabbitMQ..."
python - <<'PY'
import os, socket, sys, time
from urllib.parse import urlparse

url = urlparse(os.environ["RABBITMQ_URL"])
host = url.hostname or "rabbitmq"
port = url.port or 5672
deadline = time.time() + int(os.environ.get("RABBIT_WAIT_SECONDS", "60"))

while True:
    try:
        sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        sock.settimeout(3)
        sock.connect((host, port))
        sock.close()
        print("RabbitMQ is ready.")
        sys.exit(0)
    except Exception as exc:
        if time.time() > deadline:
            print(f"RabbitMQ not ready in time: {exc}")
            sys.exit(1)
        time.sleep(2)
PY

if [ "$RUN_MIGRATIONS" = "1" ]; then
  echo "Running migrations with advisory lock..."
  python - <<'PY'
import os, subprocess, sys, time
import sqlalchemy as sa
from sqlalchemy import text

lock_key = int(os.environ["LOCK_KEY"])
engine = sa.create_engine(os.environ["SYNC_DB_URL"], pool_pre_ping=True)
max_retries = int(os.environ.get("MAX_RETRIES", "30"))
sleep_s = int(os.environ.get("SLEEP_SECONDS", "2"))

with engine.begin() as conn:
    conn.execute(text("SELECT pg_advisory_lock(:key)"), {"key": lock_key})
    print("Advisory lock acquired.")
    try:
        for attempt in range(1, max_retries + 1):
            try:
                subprocess.run(["alembic", "upgrade", "head"], check=True)
                print("Migrations applied successfully.")
                break
            except subprocess.CalledProcessError as exc:
                print(f"Migration attempt {attempt}/{max_retries} failed: {exc}")
                if attempt == max_retries:
                    sys.exit(1)
                time.sleep(sleep_s)
    finally:
        conn.execute(text("SELECT pg_advisory_unlock(:key)"), {"key": lock_key})
        print("Advisory lock released.")
PY
fi

case "$MODE" in
  api)
    echo "Starting notification API on port $API_PORT..."
    if [ "${UVICORN_RELOAD:-0}" = "1" ]; then
      exec $RUN_AS uvicorn app.main:app --host 0.0.0.0 --port "$API_PORT" --reload
    fi
    exec $RUN_AS uvicorn app.main:app --host 0.0.0.0 --port "$API_PORT"
    ;;
  worker)
    echo "Starting notification worker..."
    exec $RUN_AS python -m app.queues.consumer
    ;;
  all)
    echo "Starting API and worker in one container..."
    $RUN_AS python -m app.queues.consumer &
    exec $RUN_AS uvicorn app.main:app --host 0.0.0.0 --port "$API_PORT"
    ;;
  *)
    echo "Unknown mode: $MODE"
    exit 1
    ;;
esac
