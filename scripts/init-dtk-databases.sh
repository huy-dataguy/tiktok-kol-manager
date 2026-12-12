#!/usr/bin/env bash
# Create the Kolapp database/role and the read-only dtk role on the Dockerised
# Postgres. Idempotent: existing roles and databases are left untouched.
#
# Run after `alembic upgrade head` in dtk/ so the GRANTs have tables to attach
# to. Passwords are read from the two .env files, never printed.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

[[ -f .env ]] || { echo "missing .env" >&2; exit 1; }
[[ -f dtk/.env ]] || { echo "missing dtk/.env" >&2; exit 1; }

read_env() {
  local key="$1" file="$2"
  grep -E "^${key}=" "$file" | head -1 | cut -d= -f2-
}

PG_PASSWORD="$(read_env POSTGRES_PASSWORD dtk/.env)"
KOLAPP_URL="$(read_env DATABASE_URL .env)"
READER_URL="$(read_env DTK_DATABASE_URL .env)"

[[ -n "$PG_PASSWORD" && -n "$KOLAPP_URL" && -n "$READER_URL" ]] || {
  echo "missing POSTGRES_PASSWORD / DATABASE_URL / DTK_DATABASE_URL" >&2
  exit 1
}

parse_url() {
  python3 - "$1" <<'PY'
import sys
from urllib.parse import unquote, urlparse

url = urlparse(sys.argv[1])
print(url.username or '')
print(unquote(url.password or ''))
print((url.path or '/').lstrip('/'))
PY
}

mapfile -t KOLAPP < <(parse_url "$KOLAPP_URL")
mapfile -t READER < <(parse_url "$READER_URL")

KOLAPP_USER="${KOLAPP[0]}"
KOLAPP_PASS="${KOLAPP[1]}"
KOLAPP_DB="${KOLAPP[2]}"
READER_USER="${READER[0]}"
READER_PASS="${READER[1]}"

for pair in "$KOLAPP_USER:$KOLAPP_PASS" "$READER_USER:$READER_PASS"; do
  user="${pair%%:*}"
  pass="${pair#*:}"
  [[ "$user" =~ ^[a-z_][a-z0-9_]*$ ]] || { echo "invalid role name: $user" >&2; exit 1; }
  [[ "$pass" =~ ^[A-Za-z0-9._~-]+$ ]] || {
    echo "role $user has a password with shell/SQL metacharacters; set a hex password instead" >&2
    exit 1
  }
done
[[ "$KOLAPP_DB" =~ ^[a-z_][a-z0-9_]*$ ]] || { echo "invalid database name: $KOLAPP_DB" >&2; exit 1; }

echo "Ensuring roles ${KOLAPP_USER} and ${READER_USER} ..."
docker exec -i dtk-postgres-1 psql -v ON_ERROR_STOP=1 -U dtk -d postgres <<SQL
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '${KOLAPP_USER}') THEN
    CREATE ROLE "${KOLAPP_USER}" LOGIN PASSWORD '${KOLAPP_PASS}';
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '${READER_USER}') THEN
    CREATE ROLE "${READER_USER}" LOGIN PASSWORD '${READER_PASS}';
  END IF;
END
\$\$;
SQL

if ! docker exec -i dtk-postgres-1 psql -U dtk -d postgres -tAc \
  "SELECT 1 FROM pg_database WHERE datname = '${KOLAPP_DB}'" | grep -q 1; then
  echo "Creating database ${KOLAPP_DB} ..."
  docker exec -i dtk-postgres-1 createdb -U dtk -O "$KOLAPP_USER" "$KOLAPP_DB"
fi

echo "Granting read access on the dtk tables ..."
docker exec -i dtk-postgres-1 psql -v ON_ERROR_STOP=1 -U dtk -d dtk <<SQL
GRANT CONNECT ON DATABASE dtk TO "${READER_USER}";
GRANT USAGE ON SCHEMA public TO "${READER_USER}";
GRANT SELECT ON content_snapshots, archived_contents, archived_authors, watchlist
  TO "${READER_USER}";
SQL

echo "OK  databases and roles ready"
