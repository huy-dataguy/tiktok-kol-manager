#!/usr/bin/env bash
# Nightly-ready backup for both databases on the local Docker Postgres.
#
#   scripts/backup.sh
#   BACKUP_DIR=/media/.../backups BACKUP_KEEP_DAYS=30 scripts/backup.sh
#
# The dump is pg_dump custom format (-Fc): already compressed, restorable with
# `docker exec -i dtk-postgres-1 pg_restore -U dtk -d <db> < file`.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

BACKUP_DIR="${BACKUP_DIR:-$ROOT/backups}"
BACKUP_KEEP_DAYS="${BACKUP_KEEP_DAYS:-14}"
STAMP="$(date +%Y-%m-%d_%H%M%S)"
OUT="$BACKUP_DIR/$STAMP"

log() { printf '[%s] %s\n' "$(date +%H:%M:%S)" "$*"; }
die() { echo "ERROR: $*" >&2; exit 1; }

docker inspect dtk-postgres-1 >/dev/null 2>&1 || die "container dtk-postgres-1 không chạy"
mkdir -p "$OUT"

backup_db() {
  local db="$1" file="$OUT/$1.dump"
  log "pg_dump $db -> $file"
  docker exec dtk-postgres-1 pg_dump -U dtk -d "$db" -Fc >"$file"
  [[ -s "$file" ]] || die "dump $db rỗng"
  docker exec -i dtk-postgres-1 pg_restore -l <"$file" >/dev/null \
    || die "dump $db không đọc được bằng pg_restore"
  log "OK  $db ($(du -h "$file" | cut -f1))"
}

backup_db kolapp
backup_db dtk

{
  echo "created_at=$(date -Iseconds)"
  echo "host=$(hostname)"
  echo "kolapp=$(du -h "$OUT/kolapp.dump" | cut -f1)"
  echo "dtk=$(du -h "$OUT/dtk.dump" | cut -f1)"
} >"$OUT/manifest.txt"

if [[ "$BACKUP_KEEP_DAYS" =~ ^[0-9]+$ ]] && [[ "$BACKUP_KEEP_DAYS" -gt 0 ]]; then
  find "$BACKUP_DIR" -mindepth 1 -maxdepth 1 -type d -mtime +"$BACKUP_KEEP_DAYS" \
    -exec rm -rf {} +
fi

log "Backup xong: $OUT"
