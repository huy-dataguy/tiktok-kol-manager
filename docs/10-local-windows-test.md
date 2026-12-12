# 10 — Chạy dtk native trên Windows (test mode, legacy)

> **Đã chuyển sang Linux (2026-12-11).** Tài liệu này giữ lại để tham khảo lịch sử.
> Môi trường hiện tại xem [15-local-linux-deploy.md](15-local-linux-deploy.md).

Máy test hiện **không có Docker/WSL** và không có quyền admin, nên dtk được chạy native trên Windows để kiểm thử. Đây **không phải** cấu hình production.

## 0. Chạy nhanh

```powershell
cd D:\01project\tiktok
powershell -ExecutionPolicy Bypass -File scripts/start-local.ps1
```

Script tự bật PostgreSQL nhúng, Redis, browser-rpc, dtk API/worker, Kolapp API/web và mở http://localhost:5173. Dừng bằng:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/stop-local.ps1
```

## 1. Thành phần đang chạy

| Thành phần | Đường dẫn / cổng | Ghi chú |
|---|---|---|
| PostgreSQL nhúng | `127.0.0.1:55432` | DB `dtk` + `kolapp`; không có TimescaleDB |
| Redis portable | `127.0.0.1:6379` | Redis 5.0.14.1, không password |
| dtk API + console | `http://127.0.0.1:8000` | FastAPI + web console |
| dtk worker | background | watchlist, mint, maintenance |
| browser-rpc | `http://127.0.0.1:9000` | CloakBrowser 0.6.3 + Chromium 146 |
| Kolapp API | `http://127.0.0.1:3000/api` | NestJS |
| Kolapp web | `http://localhost:5173` | Vite dev (khi chạy) |

Tài khoản:

- dtk console: `admin` / `admin12345`
- Kolapp: `admin@local.test` / `admin12345`

## 2. Vì sao phải patch dtk

dtk gốc yêu cầu TimescaleDB (hypertable + continuous aggregate). Windows không có TimescaleDB binary chính thức. Đã thêm chế độ test `DTK_PLAIN_POSTGRES=1` trong:

`dtk/src/dtk/db/migrations/versions/0001_initial_schema.py`

Chế độ này:

- Bỏ `CREATE EXTENSION timescaledb`.
- Bỏ `create_hypertable`, retention/compression policy.
- Tạo `identity_health_5m`, `endpoint_identity_health_5m`, `endpoint_health_5m` là **view thường** thay vì continuous aggregate.

Mặc định `DTK_PLAIN_POSTGRES` không bật, nên khi chạy Docker/Linux với TimescaleDB, code gốc vẫn hoạt động như cũ.

## 3. Cài đặt lần đầu (đã chạy)

```bash
# Python + dtk
cd D:\01project\tiktok\dtk
uv sync --python 3.12
uv run --env-file .env alembic upgrade head
echo "admin12345" | uv run --env-file .env dtk user create admin --role admin --stdin

# Console
cd web
npm install
npm run build
```

Browser RPC:

```bash
cd D:\01project\tiktok\dtk
uv venv .venv-browser --python 3.12
uv pip install --python .venv-browser/Scripts/python.exe -r docker/browser_rpc/requirements.txt
uv pip install --python .venv-browser/Scripts/python.exe C:\path\to\cloakbrowser
.venv-browser/Scripts/python.exe -m cloakbrowser install
```

CloakBrowser pin: `0.6.3` (commit `fbf005bc199920b592df17ac4d489324e29d56d8`), Chromium 146. Bản free giới hạn 1 phiên đồng thời — đủ để test.

## 4. Chạy lại sau khi reboot

### 4.1. Postgres

```bash
cd D:\01project\tiktok
node scripts/dev-postgres.mjs
```

Giữ terminal này mở. Script tạo DB `kolapp` + `dtk` nếu chưa có.

### 4.2. Redis

```bash
cd D:\01project\tiktok\dtk
.runtime\redis\redis-server.exe --port 6379 --save "" --appendonly no
```

### 4.3. browser-rpc

```bash
cd D:\01project\tiktok\dtk
set PYTHONPATH=docker
set DTK_BROWSER_BIND_HOST=127.0.0.1
set DTK_BROWSER_BIND_PORT=9000
set DTK_BROWSER_BACKEND=cloak
set DTK_BROWSER_PROFILE_ROOT=C:\Users\quochuy\AppData\Local\Temp\opencode\dtk-browser-profiles
set DTK_BROWSER_HEADLESS=true
set DTK_BROWSER_PREWARM=false
set DTK_BROWSER_GEO_PROBE_URL=
.venv-browser\Scripts\python.exe -m browser_rpc
```

Nếu dùng PowerShell, thay `set` bằng `$env:NAME="value"`.

### 4.4. dtk API + worker

```bash
cd D:\01project\tiktok\dtk
uv run --env-file .env dtk serve
# terminal khác
uv run --env-file .env dtk worker
```

### 4.5. Kolapp

```bash
cd D:\01project\tiktok
npm run dev:api
# terminal khác
npm run dev:web
```

Mở:

- dtk console: http://127.0.0.1:8000
- Kolapp: http://localhost:5173

## 5. Kết quả test ngày 2026-12-10

- dtk API health: OK, Postgres + Redis OK.
- Browser RPC mint thành công:
  - Douyin guest identity.
  - TikTok guest identity.
- `dtk fetch https://www.tiktok.com/@tiktok` trả profile thật:
  - followers ~97.7M
  - 1.525 videos
- `GET /api/v1/tiktok/user/posts?url=...&count=3` trả 3 bài thật.
- Backfill 1 page lưu 20 bài vào `archived_contents`.
- Watchlist chạy, tạo 20 snapshot video.
- Kolapp thêm KOL `@tiktok`, sync archive + snapshots + metrics:
  - followers 97.7M
  - median views 30 bài ~573K
  - ER ~4.13%
  - 20 bài trong DB app.

## 6. Khi có proxy

1. Vào dtk console → **Proxies** → thêm proxy dạng:
   - `http://user:pass@host:port`
   - hoặc `socks5://user:pass@host:port`
2. Mint identity qua proxy:
   ```bash
   uv run --env-file .env dtk identity mint --platform tiktok --proxy "http://user:pass@host:port" --count 1
   ```
3. Nên có 2–3 proxy residential sticky; mỗi proxy = 1 identity.
4. Với Kolapp, không cần đổi gì: watchlist/fetch tự dùng identity pool.

Lưu ý: proxy phải **sticky** theo phiên; đổi IP liên tục sẽ làm identity bất thường.

## 7. Chuyển sang production (Linux + Docker)

1. Cài Linux + Docker + Compose.
2. Clone dtk sạch (hoặc dùng repo hiện tại; patch chỉ kích hoạt khi có `DTK_PLAIN_POSTGRES=1`).
3. Bỏ `DTK_PLAIN_POSTGRES` khỏi `.env`.
4. Dùng `docker/compose.yml` với image `timescale/timescaledb-ha:pg17`.
5. Chạy:
   ```bash
   docker compose -p dtk -f docker/compose.yml up -d --build
   ```
6. Trỏ Kolapp `DTK_BASE_URL=http://api:8000`, `DTK_DATABASE_URL` vào Postgres của dtk.

## 8. Hạn chế của test mode

- Không có TimescaleDB: snapshot là bảng thường, view health tính lại khi đọc.
- Retention policy log lỗi (không ảnh hưởng crawl).
- Redis 5 fallback RESP2 (chỉ là warning).
- CloakBrowser free 1 phiên đồng thời.
- Chưa có proxy: IP trực tiếp, dễ bị TikTok siết nếu crawl nhiều.
- Không dùng cấu hình này cho production.
