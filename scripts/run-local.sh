#!/usr/bin/env bash
# Runs the whole demo marketplace on your machine: PostgreSQL schemas, seven services and the web app.
#   scripts/run-local.sh up       create the database, make fresh run time tokens, start everything, seed the demo data
#   scripts/run-local.sh down     stop everything (the database stays)
#   scripts/run-local.sh reset    stop everything and drop the database and the service roles
# Needs: Node.js 24, Python 3.12 with `pip install -r trust/requirements.txt`, a running PostgreSQL 18 and the psql client, openssl.
# Set ADMIN_DATABASE_URL if your PostgreSQL admin login is not postgres:postgres@127.0.0.1:5432.
# Tokens and passwords are generated into .local/run.env (never committed). Nothing is sent anywhere.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$PWD"
STATE="$ROOT/.local"
ADMIN_DATABASE_URL="${ADMIN_DATABASE_URL:-postgresql://postgres:postgres@127.0.0.1:5432/postgres}"
SERVICES=(identity catalog orders community moderation)

stop_all() {
  if [ -d "$STATE/pids" ]; then
    for pidfile in "$STATE"/pids/*.pid; do
      [ -e "$pidfile" ] || continue
      kill -- "-$(cat "$pidfile")" 2>/dev/null || kill "$(cat "$pidfile")" 2>/dev/null || true
      rm -f "$pidfile"
    done
  fi
}

case "${1:-}" in
down) stop_all; echo "Stopped."; exit 0 ;;
reset)
  stop_all
  psql "$ADMIN_DATABASE_URL" -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS marketplace WITH (FORCE)" >/dev/null
  for name in "${SERVICES[@]}"; do psql "$ADMIN_DATABASE_URL" -c "DROP ROLE IF EXISTS ${name}_svc" >/dev/null 2>&1 || true; done
  rm -rf "$STATE"; echo "Database and roles dropped."; exit 0 ;;
up) ;;
*) echo "Usage: scripts/run-local.sh up|down|reset" >&2; exit 2 ;;
esac

for tool in node npm python3 psql openssl curl; do command -v "$tool" >/dev/null || { echo "Missing tool: $tool" >&2; exit 1; }; done
psql "$ADMIN_DATABASE_URL" -c "select 1" >/dev/null 2>&1 || { echo "Cannot reach PostgreSQL with ADMIN_DATABASE_URL." >&2; exit 1; }
if psql "$ADMIN_DATABASE_URL" -tAc "select 1 from pg_database where datname='marketplace'" | grep -q 1; then
  echo "A database named marketplace already exists. Run scripts/run-local.sh reset first (it drops that database)." >&2; exit 1
fi

mkdir -p "$STATE/pids" "$STATE/logs"
for dir in "${SERVICES[@]}" web; do
  [ -d "$dir/node_modules" ] || (cd "$dir" && npm ci --ignore-scripts)
  [ -d "$dir/dist" ] || [ -d "$dir/.next" ] || (cd "$dir" && npm run build)
done

secret() { openssl rand -hex 32; }
umask 077
{
  echo "HOST=127.0.0.1"; echo "WEB_ORIGIN=http://127.0.0.1:3000"
  echo "IDENTITY_URL=http://127.0.0.1:4001"; echo "CATALOG_URL=http://127.0.0.1:4002"; echo "COMMUNITY_URL=http://127.0.0.1:4003"
  echo "ORDERS_URL=http://127.0.0.1:4004"; echo "MODERATION_URL=http://127.0.0.1:4005"; echo "TRUST_URL=http://127.0.0.1:4006"
  echo "BETTER_AUTH_URL=http://127.0.0.1:4001"; echo "BETTER_AUTH_SECRET=$(secret)"; echo "SEED_PASSWORD=$(secret)"
  for link in WEB_TO_IDENTITY WEB_TO_CATALOG WEB_TO_COMMUNITY WEB_TO_ORDERS WEB_TO_MODERATION \
    CATALOG_TO_IDENTITY CATALOG_TO_TRUST CATALOG_TO_MODERATION \
    COMMUNITY_TO_IDENTITY COMMUNITY_TO_CATALOG COMMUNITY_TO_ORDERS COMMUNITY_TO_TRUST COMMUNITY_TO_MODERATION \
    ORDERS_TO_IDENTITY ORDERS_TO_CATALOG ORDERS_TO_TRUST ORDERS_TO_MODERATION \
    MODERATION_TO_IDENTITY MODERATION_TO_CATALOG MODERATION_TO_COMMUNITY MODERATION_TO_ORDERS; do
    echo "TOKEN_$link=$(secret)"
  done
  for name in "${SERVICES[@]}"; do
    password="$(secret)"
    echo "DB_PASSWORD_$name=$password"
    echo "DB_URL_$name=postgresql://${name}_svc:$password@127.0.0.1:5432/marketplace"
  done
} > "$STATE/run.env"
set -a; . "$STATE/run.env"; set +a

psql "$ADMIN_DATABASE_URL" -v ON_ERROR_STOP=1 -c "CREATE DATABASE marketplace" >/dev/null
psql "${ADMIN_DATABASE_URL%/*}/marketplace" -v ON_ERROR_STOP=1 \
  -v identity_password="$DB_PASSWORD_identity" -v catalog_password="$DB_PASSWORD_catalog" \
  -v community_password="$DB_PASSWORD_community" -v orders_password="$DB_PASSWORD_orders" \
  -v moderation_password="$DB_PASSWORD_moderation" -f db/setup.sql >/dev/null

start() { # name, directory, command, [database url variable]
  local name="$1" dir="$2" cmd="$3" db="${4:-}"
  ( cd "$dir"
    if [ -n "$db" ]; then export DATABASE_URL="${!db}"; fi
    setsid nohup bash -c "$cmd" > "$STATE/logs/$name.log" 2>&1 < /dev/null &
    echo $! > "$STATE/pids/$name.pid" )
}
start trust trust "PYTHONPATH='$ROOT/contracts/trust' MODEL_DIR='$ROOT/trust/models' exec python3 -m src.main"
for name in "${SERVICES[@]}"; do start "$name" "$name" "npm run start" "DB_URL_$name"; done
start web web "npm run start"

for port in 4001 4002 4003 4004 4005 4006; do
  ready=no
  for _ in $(seq 1 60); do curl -sf "http://127.0.0.1:$port/health" >/dev/null && { ready=yes; break; }; sleep 2; done
  [ "$ready" = yes ] || { echo "Port $port did not become ready. See $STATE/logs." >&2; stop_all; exit 1; }
done
for name in identity catalog orders community; do
  (cd "$name" && DATABASE_URL="$(printenv "DB_URL_$name")" npm run seed >"$STATE/logs/seed-$name.log" 2>&1) || { echo "Seeding $name failed. See $STATE/logs." >&2; stop_all; exit 1; }
done

echo "Ready: http://127.0.0.1:3000"
echo "Seeded accounts (demo data): buyer1@example.test, seller1@example.test, moderator1@example.test"
echo "The password is SEED_PASSWORD in .local/run.env. Stop with scripts/run-local.sh down."
