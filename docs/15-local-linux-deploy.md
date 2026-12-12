# 15 — Triển khai local trên Linux (TimescaleDB + native services)

Cập nhật: 2026-12-11. Đây là môi trường đang chạy sau khi chuyển từ Windows sang Linux.

## 1. Kiến trúc đang chạy

```text
Docker (production definitions from dtk/docker/compose.yml)
├── postgres  timescale/timescaledb:latest-pg17   127.0.0.1:55432
│   ├── database dtk        (dtk ghi, app đọc qua role dtk_reader)
│   └── database kolapp     (app ghi)
└── redis     redis:8-alpine                      127.0.0.1:6379

Native Linux
├── dtk API + console       127.0.0.1:8000
├── dtk worker
├── browser-rpc             127.0.0.1:9000   (CloakBrowser 0.6.0 + Chromium 146)
├── Kolapp API              127.0.0.1:3000/api
└── Kolapp web (Vite)       127.0.0.1:5173
```

Vì sao không build image dtk: ổ `/` chỉ còn ~3–5 GB sau khi prune build cache;
`timescale/timescaledb-ha:pg17` + image dtk không đủ chỗ. Data stores vẫn dùng
đúng compose production (chỉ override image TimescaleDB thường và publish port
loopback). Khi có ổ rộng hơn, quay lại `timescaledb-ha` và `--profile browser`.

Khác với Windows test mode:

| Điểm | Windows test | Linux hiện tại |
|---|---|---|
| TimescaleDB | Không (plain Postgres) | **Có** |
| `DTK_PLAIN_POSTGRES` | `1` | **Không đặt** |
| Retention/compression | Log lỗi policy | Chạy bình thường |
| Postgres | Embedded `%TEMP%` | Docker volume `dtk_postgres-data` |
| Redis | Portable, không password | Docker, có password |
| Process manager | PowerShell script | `scripts/start-local-linux.sh` |

## 2. Cổng và tài khoản

| Thành phần | URL / port | Ghi chú |
|---|---|---|
| dtk console + API | http://127.0.0.1:8000 | admin / `admin12345` (đổi trước khi dùng thật) |
| browser-rpc | http://127.0.0.1:9000/rpc/health | không public |
| Kolapp API | http://127.0.0.1:3000/api | |
| Kolapp web | http://127.0.0.1:5173 | admin@local.test / `admin12345` |
| PostgreSQL | 127.0.0.1:55432 | DB `dtk`, `kolapp` |
| Redis | 127.0.0.1:6379 | password trong `dtk/.env` |

Toàn bộ chỉ bind loopback; không expose ra LAN/internet.

## 3. Lần đầu / sau khi clone

```bash
npm install
cp .env.example .env
cp dtk/.env.example dtk/.env
# Sửa:
#   .env:       DATABASE_URL, DTK_DATABASE_URL, DTK_BASE_URL, JWT_SECRET
#   dtk/.env:   DTK_SECRET_KEY, POSTGRES_PASSWORD, REDIS_PASSWORD,
#               DTK_DATABASE_URL, DTK_REDIS_URL
#               KHÔNG đặt DTK_PLAIN_POSTGRES
```

Sinh secret gợi ý:

```bash
openssl rand -hex 24   # POSTGRES_PASSWORD / REDIS_PASSWORD
openssl rand -hex 24   # password role kolapp / dtk_reader
openssl rand -base64 48 # DTK_SECRET_KEY
```

Sau đó chạy:

```bash
scripts/start-local-linux.sh
```

Script tự: bật Postgres/Redis, chạy alembic dtk, tạo role/database, migrate +
seed Kolapp, build API, start browser-rpc + dtk API/worker + Kolapp API/web.

Dừng:

```bash
scripts/stop-local-linux.sh                 # dừng cả stores
scripts/stop-local-linux.sh --keep-stores   # giữ Postgres/Redis
```

## 4. Tạo admin dtk + API key (một lần)

```bash
cd dtk
echo "admin12345" | uv run --env-file .env dtk user create admin --role admin --stdin
```

Tạo API key bằng console http://127.0.0.1:8000 → API keys, scopes:
`tiktok:read`, `identity:manage`, `archive:read`, rate limit `600`. Dán key vào
`.env`:

```env
DTK_API_KEY=dtk_...
```

Hoặc dùng REST (session cookie):

```bash
curl -c /tmp/dtk.cookie -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"admin12345"}' \
  http://127.0.0.1:8000/api/v1/auth/login

curl -b /tmp/dtk.cookie -H 'Content-Type: application/json' \
  -d '{"name":"kolapp","scopes":["tiktok:read","identity:manage","archive:read"],"rate_limit":600}' \
  http://127.0.0.1:8000/api/v1/admin/api-keys
```

Key chỉ hiện một lần. Lưu vào `.env` ngay.

## 5. Mint identity

```bash
cd dtk
uv run --env-file .env dtk identity mint --platform tiktok --count 1
```

- Chưa có proxy: identity `direct`, dùng IP thật. Chỉ nên crawl ít.
- CloakBrowser free giới hạn 1 phiên đồng thời.
- Muốn proxy: thêm proxy trong dtk console rồi mint với `--proxy`.
- Worker cũng tự mint Douyin identity khi watchlist cần; log có thể thấy
  `worker.mint.started platform=douyin`.

## 6. Verify end-to-end

```bash
curl http://127.0.0.1:8000/healthz
curl http://127.0.0.1:3000/api/health
```

Kỳ vọng:

```json
{"status":"ok","db":"ok","dtkDatabase":"ok","dtkApi":"ok"}
```

Thêm 1 KOL thật qua UI/API, chờ worker thu thập, rồi chạy sync:

```bash
# login lấy token
curl -s -H 'Content-Type: application/json' \
  -d '{"email":"admin@local.test","password":"admin12345"}' \
  http://127.0.0.1:3000/api/auth/login
```

Hoặc dùng nút **Cài đặt → Chạy sync**.

Kết quả đã verify ngày 2026-12-11:

| Bước | Kết quả |
|---|---|
| `@tiktok` resolve | 97,729,565 followers |
| `@bethibang` add + watchlist | OK, 63 bài archive |
| Refresh author posts | 23 video snapshot |
| App sync all | snapshot/archive/metrics/alerts đều `ok` |
| KOL detail | followers 885,500; median views 2,445; ER 2.40% |
| CSV import 3 dòng | 1 imported, 1 skipped (trùng), 1 failed (thiếu handle) |
| CSV import → worker → sync | `@chloedo198` (776.5K, tier macro, ER 7.50%) có metrics thật |
| UI Playwright | login, KOL list 2 dòng, mở/import CSV modal thành công |
| Backup | `kolapp.dump` 57 KB, `dtk.dump` 255 KB, `pg_restore -l` OK |

## 7. Import CSV hàng loạt

- UI: trang **KOL/KOC → Import CSV**.
- Cột tối thiểu: `handle` hoặc `tiktok_url`.
- Cột tuỳ chọn: `niche`, `tier`, `notes`.
- Import theo lô 10 profile; mặc định `backfillPages=0` để watchlist tự thu
  thập trong 24h. Bật backfill nếu cần lịch sử ngay.
- Dòng trùng (`CONFLICT`) được báo `skipped`, không làm hỏng lô.

File sẵn có:

- `data/beauty-200-kol-koc-vn-2026.csv`
- `data/top50-kol-koc-vn-2026.csv`

## 8. Backup

```bash
scripts/backup.sh
# mặc định: backups/YYYY-MM-DD_HHMMSS/{kolapp,dtk}.dump + manifest.txt
# giữ 14 ngày; đổi bằng BACKUP_KEEP_DAYS
```

Cron gợi ý (02:30 hằng ngày):

```cron
30 2 * * * cd /home/dataguy/Documents/projects/tiktok && BACKUP_DIR=/media/dataguy/backup/tiktok scripts/backup.sh >> logs/backup.log 2>&1
```

## 9. Troubleshooting

| Triệu chứng | Nguyên nhân / xử lý |
|---|---|
| `Connect call failed 127.0.0.1:55432` | Postgres chưa start hoặc port không publish. Chạy `docker compose ... up -d postgres redis`. |
| Port 55432 không publish dù có `ports:` | Network `dtk_data` là `internal: true`; Docker không publish port từ internal network. `infra/dtk-local.compose.yml` đã override `internal: false`. |
| `You installed esbuild for another platform` | `node_modules` copy từ Windows. Chạy `npm ci` trên Linux. |
| API Nest trả `getAllAndOverride` undefined | `tsx` không emit decorator metadata. `apps/api` dùng `ts-node-dev` cho dev; production dùng `npm run build && node dist/main.js`. |
| `syncSnapshots` bỏ qua video | Chạy archive trước (scheduler đã làm), rồi refresh author posts để có video snapshot. |
| dtk console 404 | Build console: `cd dtk/web && npm install && npm run build`, restart dtk API. |
| Hết dung lượng ổ | `docker builder prune -af`, hoặc chuyển `BACKUP_DIR`/uv cache sang ổ khác. Không xoá volume `dtk_postgres-data`. |

## 10. Chuyển sang production thật

Khi có server/ổ đủ:

1. Dùng `docker compose -p dtk -f dtk/docker/compose.yml up -d` đầy đủ (image
   `timescaledb-ha`, `--profile browser`), bỏ override local.
2. Thêm 2–3 proxy residential sticky; mint mỗi proxy 1 identity.
3. Onboard 10–15 creator beauty (`segment=beauty`, `live_fit=A`, 100K–1M) từ
   CSV, chạy 3 ngày, kiểm tra snapshot/metric.
4. Đặt Caddy/Tailscale trước web/API; không public internet. Mẫu:
   `deploy/Caddyfile.example` (serve `apps/web/dist`, proxy `/api` về 3000).
5. Bật cron backup + kiểm tra restore định kỳ.
6. `DTK_PLAIN_POSTGRES` không bao giờ bật trên production.
