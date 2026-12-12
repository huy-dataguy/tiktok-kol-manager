#!/usr/bin/env bash
# Stop the native processes started by start-local-linux.sh and, by default,
# the Docker data stores too. Pass --keep-stores to leave Postgres/Redis up.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

KEEP_STORES=false
for arg in "$@"; do
  case "$arg" in
    --keep-stores) KEEP_STORES=true ;;
    *) echo "unknown option: $arg" >&2; exit 2 ;;
  esac
done

log() { printf '[%s] %s\n' "$(date +%H:%M:%S)" "$*"; }

stop_one() {
  local name="$1"
  local pidfile="$ROOT/.runtime/$name.pid"
  [[ -f "$pidfile" ]] || return 0

  local pid
  pid="$(cat "$pidfile" 2>/dev/null || true)"
  rm -f "$pidfile"

  if [[ -z "$pid" ]] || ! kill -0 "$pid" 2>/dev/null; then
    log "—   $name không chạy"
    return 0
  fi

  log "Stopping $name (pid $pid) ..."
  # The process was started with setsid, so its PID is also the process-group
  # id; kill the group to take `uv run`/`tsx` children with it.
  kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null || true

  for _ in $(seq 1 20); do
    kill -0 "$pid" 2>/dev/null || { log "OK  $name stopped"; return 0; }
    sleep 0.5
  done

  log "KILL $name"
  kill -KILL -- "-$pid" 2>/dev/null || kill -KILL "$pid" 2>/dev/null || true
}

for name in kolapp-web kolapp-api dtk-worker dtk-api dtk-browser; do
  stop_one "$name"
done

if [[ "$KEEP_STORES" = false ]]; then
  log "Stopping Docker data stores ..."
  docker compose -p dtk -f dtk/docker/compose.yml -f infra/dtk-local.compose.yml \
    stop postgres redis >/dev/null 2>&1 || true
fi

log "Đã dừng."
