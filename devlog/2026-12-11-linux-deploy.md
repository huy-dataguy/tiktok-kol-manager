# 2026-12-11 — Chuyển stack sang Linux + hoàn thiện phần còn lại

## Mục tiêu

- Chuyển từ Windows test mode sang Linux.
- Dựng dtk với TimescaleDB (không plain mode).
- Chạy Kolapp + dtk + browser-rpc end-to-end bằng dữ liệu thật.
- Làm nốt các phần còn thiếu: import CSV hàng loạt, phân trang, retry, script vận hành, backup.

## Môi trường

- Linux, Docker 29.5.3, Node 24.15, Python 3.12.3, uv 0.11.8.
- Ổ `/` còn ~3.1 GB → prune Docker build cache (2.72 GB) trước khi pull.
- CloakBrowser 0.6.0 + Chromium 146 đã có sẵn tại `~/.cloakbrowser`.

## Quyết định

1. **Không build image dtk**: ổ hẹp, image dtk + TimescaleDB HA quá lớn.
   Dùng đúng compose production cho Postgres/Redis, override image TimescaleDB
   thường và publish loopback; dtk chạy native bằng `uv`.
2. **Không dùng `timescaledb-ha`**: bản thường đủ extension cho migration
   (columnstore/compression chạy được). Khi có ổ rộng, quay lại HA.
3. **Tách DB app khỏi dtk**: cùng instance Postgres, database `kolapp` +
   role `kolapp`, role read-only `dtk_reader`.
4. **Import CSV theo lô** thay vì job nền: 10 profile/lô, mỗi dòng độc lập,
   dòng trùng trả `skipped`, không abort cả file.
5. **Retry chỉ cho GET**: POST watchlist/backfill retry có thể tạo duplicate,
   nên chỉ retry 429/5xx cho đến khi có idempotency key.
6. **Dev API dùng `ts-node-dev`**: `tsx`/esbuild không emit decorator metadata,
   Nest JS inject `Reflector` undefined.

## Đã làm

### Hạ tầng

- `infra/dtk-local.compose.yml`: publish Postgres 55432 + Redis 6379, override
  `data.internal=false` (Docker không publish port từ internal network).
- `scripts/init-dtk-databases.sh`: tạo role/database idempotent, grant SELECT
  4 bảng dtk.
- `scripts/start-local-linux.sh`, `scripts/stop-local-linux.sh`.
- `scripts/backup.sh`: pg_dump custom format 2 DB + retention.
- `dtk/.env` chuyển sang Docker host/port, bỏ `DTK_PLAIN_POSTGRES`.
- Mint 1 TikTok identity `direct`; worker tự mint Douyin identity.

### App

- `POST /api/kols/import` + parser CSV tự viết (BOM, quote, CRLF).
- `ImportKolModal` + nút Import CSV; progress theo lô, báo dòng lỗi/trùng.
- `apiGetPage` + phân trang KOL list 20/trang.
- Retry/backoff GET trong `HttpDtkAdminClient`.
- `AddKolInput.tier`; import map `tier` từ CSV.
- `npm run dev:api` → `ts-node-dev`.
- `npm ci` trên Linux để thay esbuild win32 bằng linux-x64.

## Verify (real-run)

| Bước | Kết quả |
|---|---|
| dtk alembic | 0001→0017 OK trên TimescaleDB 2.32/pg17 |
| dtk healthz | 200 |
| browser-rpc health | `status=ok backend=cloak 0.6.0` |
| resolve `@tiktok` | 97,729,565 followers |
| add `@bethibang` | watchlist OK, backfill 3 pages = 63 bài |
| refresh author posts | 23 video snapshot |
| app sync all | archive/snapshots/metrics/alerts đều `ok` |
| KOL detail | 885.5K followers, median views 2,445, ER 2.40%, score 50 |
| CSV import | 1 imported, 1 skipped (trùng), 1 failed (thiếu handle) |
| stop/start | dữ liệu còn nguyên, pid/log đúng |
| backup | `kolapp.dump` 57 KB, `dtk.dump` 255 KB, `pg_restore -l` OK |
| tests | 7/7 pass; typecheck + build pass |

## Gotcha

- **Docker internal network không publish port**: `HostConfig.PortBindings`
  có nhưng `NetworkSettings.Ports` null. Override `internal: false`.
- **esbuild win32**: `npm ci` bắt buộc khi chuyển Windows → Linux.
- **tsx + NestJS**: lỗi `Cannot read properties of undefined (reading
  'getAllAndOverride')`; đổi sang `ts-node-dev`/`tsc`.
- **Worker stop** cần KILL sau 10s; process group `uv run` không thoát ngay.
- **pg_dump warning** circular FK của TimescaleDB continuous aggregate; dump
  vẫn hợp lệ, `pg_restore -l` đọc được.
- **CloakBrowser free** 1 phiên; không mint song song.
- **Bodyless POST + JSON header**: `apiPost('/auth/logout')` gửi
  `Content-Type: application/json` nhưng không có body → Fastify trả
  `400 Body cannot be empty`. Fix: chỉ set header khi `init.body != null`;
  logout clear session local trong `finally`.

## Việc tiếp theo

1. Proxy residential sticky, mint identity qua proxy.
2. Import 10–15 beauty KOC, soak 3 ngày.
3. Cron backup + Caddy/Tailscale khi lên host thật.
4. Comment sentiment + hot-post watch.
