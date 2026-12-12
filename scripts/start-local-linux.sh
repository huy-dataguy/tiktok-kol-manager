#!/usr/bin/env bash
# Start the full local stack on Linux:
#   Docker: Postgres/TimescaleDB + Redis (dtk production definitions)
#   native: dtk API/worker, browser-rpc, Kolapp API/web
#
# Usage: scripts/start-local-linux.sh
# Logs:  logs/<name>.log, PIDs: .runtime/<name>.pid
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

mkdir -p logs .runtime /tmp/opencode/dtk-browser-profiles

log() { printf '[%s] %s\n' "$(date +%H:%M:%S)" "$*"; }
die() { echo "ERROR: $*" >&2; exit 1; }

port_open() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }

wait_http() {
  local url="$1" name="$2" seconds="${3:-60}"
  local code=""
  for ((i = 0; i < seconds; i += 1)); do
    code="$(curl -s -o /dev/null -w '%{http_code}' "$url" 2>/dev/null || true)"
    if [[ "$code" =~ ^2 ]]; then
      log "OK  $name"
      return 0
    fi
    sleep 1
  done
  log "WARN $name chưa sẵn sàng (HTTP $code)"
  return 1
}

spawn() {
  local name="$1"
  shift
  local pidfile="$ROOT/.runtime/$name.pid"

  if [[ -f "$pidfile" ]]; then
    local oldpid
    oldpid="$(cat "$pidfile" 2>/dev/null || true)"
    if [[ -n "$oldpid" ]] && kill -0 "$oldpid" 2>/dev/null; then
      log "OK  $name đang chạy (pid $oldpid)"
      return 0
    fi
  fi
  rm -f "$pidfile"

  log "Starting $name ..."
  setsid bash -c 'echo $$ > "$1"; shift; exec "$@"' _ "$pidfile" "$@" \
    >"$ROOT/logs/$name.log" 2>&1 </dev/null &

  for _ in $(seq 1 40); do
    [[ -s "$pidfile" ]] && break
    sleep 0.1
  done
  [[ -s "$pidfile" ]] || die "$name không ghi được pid file"
}

command -v docker >/dev/null || die "thiếu docker"
command -v node >/dev/null || die "thiếu node"
command -v npm >/dev/null || die "thiếu npm"
command -v uv >/dev/null || die "thiếu uv (https://docs.astral.sh/uv/)"

[[ -f .env ]] || die "thiếu .env (copy từ .env.example)"
[[ -f dtk/.env ]] || die "thiếu dtk/.env"

log "== 1/6 Postgres + Redis (Docker) =="
docker compose -p dtk -f dtk/docker/compose.yml -f infra/dtk-local.compose.yml \
  up -d postgres redis

for _ in $(seq 1 60); do
  docker exec dtk-postgres-1 pg_isready -U dtk -d dtk >/dev/null 2>&1 && break
  sleep 1
done
docker exec dtk-postgres-1 pg_isready -U dtk -d dtk >/dev/null \
  || die "Postgres chưa sẵn sàng"

for _ in $(seq 1 30); do
  status="$(docker inspect -f '{{.State.Health.Status}}' dtk-redis-1 2>/dev/null || true)"
  [[ "$status" = "healthy" ]] && break
  sleep 1
done
log "OK  Postgres/Redis"

log "== 2/6 dtk migrations =="
(cd dtk && uv run --env-file .env alembic upgrade head >/tmp/opencode/dtk-migrate.log 2>&1) \
  || { tail -30 /tmp/opencode/dtk-migrate.log; die "dtk migration thất bại"; }

log "== 3/6 Roles + database =="
scripts/init-dtk-databases.sh

log "== 4/6 Kolapp migrations + seed =="
npm run migrate
npm run seed

log "== 5/6 Build API + start processes =="
if [[ ! -d node_modules ]] || ! node -e "require('esbuild')" >/dev/null 2>&1; then
  log "npm ci (node_modules thiếu hoặc sai platform)"
  npm ci
fi

if [[ ! -f apps/api/dist/main.js ]] \
  || find apps/api/src -newer apps/api/dist/main.js -print -quit | grep -q .; then
  npm run build -w @kol/api
fi

# A rebuild while the old process is still serving means the running API is
# stale. Restart only when dist is newer than the pid file, so an idempotent
# start does not interrupt a healthy process.
API_PIDFILE="$ROOT/.runtime/kolapp-api.pid"
if [[ -f "$API_PIDFILE" ]] && kill -0 "$(cat "$API_PIDFILE")" 2>/dev/null \
  && [[ apps/api/dist/main.js -nt "$API_PIDFILE" ]]; then
  log "Restart kolapp-api để load build mới ..."
  kill -TERM -- "-$(cat "$API_PIDFILE")" 2>/dev/null || true
  sleep 2
  rm -f "$API_PIDFILE"
fi

if ! (cd dtk && PYTHONPATH=docker .venv-browser/bin/python -c 'import browser_rpc, cloakbrowser' >/dev/null 2>&1); then
  log "Cài browser-rpc venv (một lần) ..."
  (
    cd dtk
    uv venv .venv-browser --python 3.12
    uv pip install --python .venv-browser/bin/python \
      -r docker/browser_rpc/requirements.txt cloakbrowser==0.6.0
  )
fi

spawn dtk-browser env -C "$ROOT/dtk" \
  PYTHONPATH=docker \
  DTK_BROWSER_BIND_HOST=127.0.0.1 \
  DTK_BROWSER_BIND_PORT=9000 \
  DTK_BROWSER_BACKEND=cloak \
  DTK_BROWSER_PROFILE_ROOT=/tmp/opencode/dtk-browser-profiles \
  DTK_BROWSER_HEADLESS=true \
  DTK_BROWSER_PREWARM=false \
  DTK_BROWSER_GEO_PROBE_URL= \
  .venv-browser/bin/python -m browser_rpc

wait_http "http://127.0.0.1:9000/rpc/health" "browser-rpc" 60

spawn dtk-api env -C "$ROOT/dtk" uv run --env-file .env dtk serve
wait_http "http://127.0.0.1:8000/healthz" "dtk API" 90

spawn dtk-worker env -C "$ROOT/dtk" uv run --env-file .env dtk worker

spawn kolapp-api env -C "$ROOT" node apps/api/dist/main.js
wait_http "http://127.0.0.1:3000/api/health" "Kolapp API" 60

spawn kolapp-web env -C "$ROOT" npm run dev:web
wait_http "http://127.0.0.1:5173/" "Kolapp web" 60

log ""
log "dtk console : http://127.0.0.1:8000"
log "Kolapp API  : http://127.0.0.1:3000/api"
log "Kolapp web  : http://127.0.0.1:5173"
log "Tài khoản   : admin@local.test / admin12345 (đổi trước khi dùng thật)"
