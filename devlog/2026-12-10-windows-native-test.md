# Devlog — 2026-12-10 — Windows native test + tích hợp dtk

> Đây là nhật ký kỹ thuật của phiên làm việc. Mục tiêu: agent lần sau (đặc biệt khi chuyển sang Linux) đọc file này là hiểu ngay bối cảnh, không làm lại từ đầu.

## 1. Mục tiêu phiên

1. Research repo GitHub để crawl dữ liệu TikTok (KOL/KOC: bài đăng, view, like, thời gian đăng...).
2. Viết bộ specs cho app quản lý KOL/KOC + booking.
3. Implement app React + Vite + Node.js (Clean Architecture).
4. Clone repo crawl `Evil0ctal/Douyin_TikTok_Download_API` (dtk), fix để chạy được, test thật.
5. Chuẩn bị để lần sau chuyển sang Linux, có proxy thì chạy 50 KOL.

## 2. Kết quả tóm tắt

- **Specs**: 10 file trong `docs/`.
- **App Kolapp**: backend NestJS + Fastify + Kysely + PostgreSQL; frontend React + Vite + TypeScript; chạy được, có UI dashboard/KOL/booking.
- **dtk**: clone tại `dtk/`, chạy native Windows test mode, đã fetch TikTok thật.
- **Tích hợp**: Kolapp thêm KOL `@tiktok`, dtk watchlist lấy 20 bài, app sync + tính metric thật.
- **Test**: unit test 7 pass; typecheck/build pass; UI login/dashboard/KOL list pass bằng Playwright + Chrome.
- **Proxy**: chưa có; sẽ bổ sung sau.

## 3. Timeline công việc

| Thời điểm | Việc đã làm |
|---|---|
| Đầu phiên | Research GitHub: dtk, TikTok-Api, TikTokLive, yt-dlp, TikTokDownloader...; phân tích rate limit 3 tầng |
| Tiếp | Viết specs: PRD, architecture, data model, API, collection plan, frontend, roadmap |
| Tiếp | Implement app API/web, migration, seed, demo data, Docker |
| Tiếp | Clone dtk; nhận ra không có Docker/WSL/admin |
| Tiếp | Cài uv + Python 3.12; `uv sync` dtk |
| Tiếp | Tải Redis portable; dựng PostgreSQL nhúng |
| Tiếp | Patch dtk để chạy không TimescaleDB (`DTK_PLAIN_POSTGRES=1`) |
| Tiếp | Chạy alembic; tạo admin dtk; build console |
| Tiếp | Cài browser-rpc + CloakBrowser; mint Douyin/TikTok guest identity |
| Tiếp | Fetch thật `@tiktok`; backfill 20 bài; watchlist snapshot |
| Tiếp | Nối Kolapp với dtk; thêm KOL thật; sync; tính metric; test UI |
| Cuối | Viết start/stop scripts + docs HANDOFF/devlog |

## 4. Môi trường & version

| Thành phần | Version / ghi chú |
|---|---|
| OS | Windows 11 Home, không Docker/WSL, không admin |
| Node | v26.14.0 |
| npm | 11.21.3 |
| uv | 0.13.13 |
| Python | 3.12.16 (uv-managed) |
| PostgreSQL | 19.0 (embedded, không TimescaleDB) |
| Redis | 5.0.14.1 (tporadowski portable) |
| dtk | 5.2.0 |
| CloakBrowser | 0.6.3, commit `fbf005bc199920b592df17ac4d489324e29d56d8` |
| Chromium | 146.0.7680.177.5 |
| NestJS | 11.2.12 |
| Fastify | 5.12.8 |
| Kysely | 0.27.6 (CJS-compatible) |
| React | 19.3.1 |
| Vite | 8.4.2 |

## 5. Cấu trúc project

```text
D:\01project\tiktok\
├── HANDOFF.md                  # đọc đầu tiên
├── README.md                   # hướng dẫn app
├── docs\                       # specs + trạng thái + test windows
├── devlog\                     # file này
├── apps\
│   ├── api\                    # NestJS
│   └── web\                    # React/Vite
├── dtk\                        # repo crawl đã clone + patch
│   ├── .env                    # secret/API key local (không commit)
│   ├── .runtime\redis\         # Redis portable (không commit)
│   ├── .venv\                  # Python dtk (không commit)
│   ├── .venv-browser\          # Python browser-rpc + CloakBrowser
│   ├── web\dist\               # console build
│   ├── run-serve.cmd
│   ├── run-worker.cmd
│   └── run-browser.cmd
├── scripts\
│   ├── start-local.ps1
│   ├── stop-local.ps1
│   ├── ensure-databases.mjs
│   └── dev-postgres.mjs
├── Dockerfile.api
├── Dockerfile.web
├── docker-compose.yml
└── .env                        # secret app local (không commit)
```

## 6. dtk đã được sửa gì

### 6.1. Patch TimescaleDB

File duy nhất bị sửa:

`dtk/src/dtk/db/migrations/versions/0001_initial_schema.py`

Thêm chế độ test:

- Env `DTK_PLAIN_POSTGRES=1`.
- Bỏ `CREATE EXTENSION timescaledb`.
- Bỏ `create_hypertable`, retention/compression policy.
- Tạo `identity_health_5m`, `endpoint_identity_health_5m`, `endpoint_health_5m` bằng **view thường** thay vì continuous aggregate.
- Mặc định `DTK_PLAIN_POSTGRES` không bật → Docker/Linux với TimescaleDB vẫn dùng code gốc.

Lý do: Windows không có TimescaleDB binary chính thức; máy không có Docker/WSL/admin.

### 6.2. Không sửa gì khác trong dtk

- Không sửa API, scheduler, identity pool, signing.
- Không fork logic crawl.
- Console chỉ cần build `dtk/web` (`npm install && npm run build`).

## 7. Runtime native Windows

### 7.1. PostgreSQL

- Data dir: `%TEMP%\kolapp-pgdata` (thực tế `C:\Users\quochuy\AppData\Local\Temp\kolapp-pgdata`).
- Port `55432`.
- DB: `kolapp`, `dtk`.
- Khởi tạo với `--encoding=UTF8 --locale=C` để lưu tiếng Việt.
- Chạy bằng `pg_ctl` (detached), không dùng tiến trình Node giữ kết nối.
- Có một data dir cũ `%TEMP%\opencode\kolapp-pgdata` không dùng; nếu thấy thiếu DB `dtk`, kiểm tra đang start nhầm cluster.

### 7.2. Redis

- Portable tại `dtk/.runtime/redis`.
- Config `redis-test.conf`: port 6379, bind 127.0.0.1, `save ""`, `appendonly no`.
- Redis 5 fallback RESP2; dtk log warning `HELLO (RESP3)` nhưng chạy bình thường.

### 7.3. browser-rpc

- Venv riêng `dtk/.venv-browser`.
- Cài `docker/browser_rpc/requirements.txt` + CloakBrowser.
- `python -m browser_rpc` với:
  - `PYTHONPATH=docker`
  - `DTK_BROWSER_BIND_HOST=127.0.0.1`
  - `DTK_BROWSER_BIND_PORT=9000`
  - `DTK_BROWSER_BACKEND=cloak`
  - `DTK_BROWSER_PROFILE_ROOT=%TEMP%\opencode\dtk-browser-profiles`
  - `DTK_BROWSER_HEADLESS=true`
  - `DTK_BROWSER_PREWARM=false`
  - `DTK_BROWSER_GEO_PROBE_URL=` (rỗng)
- CloakBrowser free: 1 phiên đồng thời, đủ test.
- Mint guest identity chạy được trên IP trực tiếp.

### 7.4. dtk

- `.env` local (không commit):
  - `DTK_SECRET_KEY=<random>`
  - `DTK_DATABASE_URL=postgresql+asyncpg://postgres:postgres@127.0.0.1:55432/dtk`
  - `DTK_REDIS_URL=redis://127.0.0.1:6379/0`
  - `DTK_BIND_HOST=127.0.0.1`
  - `DTK_BIND_PORT=8000`
  - `DTK_PLAIN_POSTGRES=1`
  - `DTK_BROWSER_RPC_URL=http://127.0.0.1:9000`
- Alembic phải chạy bằng `uv run --env-file .env alembic upgrade head` (alembic không tự đọc `.env`).
- Admin tạo bằng:
  `echo "admin12345" | uv run --env-file .env dtk user create admin --role admin --stdin`
- API key tạo qua console/API với scopes `tiktok:read`, `identity:manage`, `archive:read`; rate limit 600/phút.

## 8. Tích hợp Kolapp ↔ dtk

### 8.1. App `.env`

```env
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:55432/kolapp
DTK_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:55432/dtk
DTK_BASE_URL=http://127.0.0.1:8000
DTK_API_KEY=dtk_...   # key local, không đưa lên chat/repo
JWT_SECRET=<random>
REPORT_TIMEZONE=Asia/Ho_Chi_Minh
```

### 8.2. Luồng đã test

1. `POST /api/kols` với `https://www.tiktok.com/@tiktok`.
2. Kolapp gọi dtk resolve profile → lưu `sec_uid`, `author_uid`, `unique_id`.
3. Kolapp gọi dtk thêm watchlist 24h + backfill 1 page.
4. dtk worker fetch 20 bài, ghi `archived_contents` + `content_snapshots`.
5. Kolapp `POST /sync/run {job:"all"}` đọc dtk DB, ghi `video`, `video_snapshot_daily`, `kol_snapshot_daily`, `kol_metrics_daily`.
6. UI hiển thị KOL thật.

### 8.3. Kết quả thật

- `@tiktok`:
  - author uid `107955`
  - followers ~97.700.000
  - content_count 1525
  - 20 bài backfill
  - median views 30 bài ~573.450
  - ER median ~0.041303 (4.13%)
  - consistency 0.9
  - posting frequency 2 bài/tuần
  - score 50 (chỉ 1 KOL trong niche `tech`, percentile trung tính)
- App dashboard lúc test: 6 KOL (5 demo + 1 thật), tổng follower 98.261.400.

## 9. Test evidence / commands

```bash
# dtk health
curl http://127.0.0.1:8000/readyz
# => {"status":"ok","components":{"postgres":{"ok":true},"redis":{"ok":true}}}

# dtk fetch thật
cd dtk
uv run --env-file .env dtk fetch "https://www.tiktok.com/@tiktok" --json --timeout 45

# mint TikTok identity
uv run --env-file .env dtk identity mint --platform tiktok --count 1

# DB kiểm tra
# archived_contents: 20
# content_snapshots (video): 20
# archived_authors: follower_count ~97.7M

# app health
curl http://127.0.0.1:3000/api/health

# app tests
npm test
npm run typecheck
npm run build
```

Kết quả cuối phiên:

- `7 tests passed`.
- typecheck API + web pass.
- build API + web pass.
- dtk `readyz` OK.
- Kolapp health OK.
- UI login/dashboard/KOL list pass (Playwright + Chrome).

## 10. Bug đã gặp và cách sửa

### 10.1. dtk / môi trường

| Bug | Nguyên nhân | Cách sửa |
|---|---|---|
| Alembic báo thiếu `DTK_DATABASE_URL` | Alembic không tự load `.env` | Chạy `uv run --env-file .env alembic upgrade head` |
| Demo seed lỗi `WIN1252` | PostgreSQL initdb mặc định locale Windows | Initdb `--encoding=UTF8 --locale=C` |
| Thiếu DB `dtk` | Start nhầm cluster `%TEMP%\opencode\kolapp-pgdata` | Dùng đúng `%TEMP%\kolapp-pgdata` |
| Browser RPC không mint | Chưa cài CloakBrowser/Chromium | `python -m cloakbrowser install` + chạy browser-rpc |
| dtk console 404 | Chưa build `dtk/web/dist` | `cd dtk/web && npm install && npm run build`, restart API |
| Background process bị kill sau timeout | Tool shell timeout | Dùng `pg_ctl` + `Start-Process` detached; script start-local |
| Redis warning RESP3 | Redis 5 không hỗ trợ HELLO | Chấp nhận fallback RESP2 |
| Retention policy log lỗi | Plain Postgres không có Timescale | Chấp nhận ở test mode; production dùng Timescale |

### 10.2. App

| Bug | Cách sửa |
|---|---|
| `listVideosByKol` lỗi GROUP BY do `select *` + `count(*)` | Dùng `.clearSelect()` cho count query |
| `median_views_30`/`mean_views_30` là bigint nhưng nhận số thực | `Math.round` trước khi insert |
| `date` trả JS Date, format UTC lệch 1 ngày | `dateString()` format theo `REPORT_TIMEZONE` |
| bigint từ `pg` trả string | Normalize bằng `n()` ở repository |
| `ANY(ARRAY[])` khi chưa có KOL | Guard empty |
| Sync archive bỏ sót khi authors/contents batch lệch watermark | Dùng watermark riêng trong loop |
| KOL mới không có follower vì metrics lấy đến hôm qua | Follower series lấy đến hôm nay |
| Snapshot user ghi null đè following/video_count | Giữ giá trị cũ nếu input null |
| `/sync/status` lỗi nếu dtk DB thiếu bảng | Catch watchlist query, trả rỗng |
| Vite chỉ listen IPv6, script check 127 fail | Set `server.host='127.0.0.1'` |

## 11. Known issues / giới hạn

- **Không TimescaleDB** ở test mode: snapshot là bảng thường, health views tính lại khi đọc; retention policy log lỗi.
- **`system.storage`** trên dtk có thể trả rỗng vì thiếu `approximate_row_count`; không ảnh hưởng crawl.
- **CloakBrowser free** 1 phiên đồng thời.
- **Chưa proxy**: IP trực tiếp, dễ bị TikTok siết nếu crawl nhiều.
- **50 KOL chưa test**; mới test 1 KOL thật + 5 demo.
- **`syncSnapshots`** bỏ qua snapshot nếu video chưa có trong archive; scheduler chạy archive trước.
- **`GET /kols`** giới hạn 100; chưa có cursor UI.
- **`apiGet`** bỏ meta phân trang; UI chưa hiện total.
- **Chưa có** comment sentiment, audience demographics, fake follower detection.
- **Demo seed** đang bật trong DB test; production không chạy `seed:demo`.
- **Secrets test** nằm trong `.env` local; phải rotate khi production.

## 12. Kế hoạch chuyển Linux

### 12.1. Chuẩn bị

- Cài Ubuntu/Debian, Docker Engine + Compose v2.
- Clone/copy project.
- Không copy `node_modules`, `.venv`, `.runtime`, `%TEMP%` Postgres data.
- Copy source + `docs` + `devlog` + `.env.example`; tạo `.env` mới.

### 12.2. dtk production

```bash
cd dtk
cp ../.env.example .env   # hoặc tạo .env theo docs dtk
# Bỏ DTK_PLAIN_POSTGRES
# DTK_DATABASE_URL trỏ postgres:5432/dtk
# DTK_REDIS_URL trỏ redis:6379/0
docker compose -p dtk -f docker/compose.yml up -d --build
```

- Dùng TimescaleDB image gốc.
- Tạo admin:
  ```bash
  docker compose -p dtk -f docker/compose.yml exec api \
    dtk user create admin --role admin --stdin
  ```
- Tạo API key + role `dtk_reader`.
- Build console nếu image chưa có (compose image thường đã build web).

### 12.3. Kolapp

```bash
npm ci
npm run migrate
npm run seed
npm run build
```

`.env` production:

```env
DATABASE_URL=postgres://kolapp:...@postgres:5432/kolapp
DTK_DATABASE_URL=postgres://dtk_reader:...@postgres:5432/dtk
DTK_BASE_URL=http://api:8000
DTK_API_KEY=dtk_...
JWT_SECRET=<random>
CORS_ORIGIN=https://kolapp.internal
REPORT_TIMEZONE=Asia/Ho_Chi_Minh
```

- App join network `dtk_data` + `dtk_edge` hoặc dùng host publish.
- Chạy sau Caddy/Tailscale; không public.

### 12.4. Proxy + 50 KOL

1. Thêm 2–3 proxy residential sticky vào dtk.
2. Mint identity qua proxy.
3. Thêm 5 KOL, chạy 3 ngày.
4. Kiểm tra snapshot + sync + metric.
5. Import 50 KOL theo `docs/06-collection-plan.md`.
6. Theo dõi Data Health: watchlist fail, sync lag, empty response, 429.

## 13. Bảo mật / secret

- `.env` app và dtk chứa secret thật; đã nằm trong `.gitignore`.
- API key dtk chỉ hiện một lần; không đưa vào chat/repo.
- Proxy credential do dtk mã hóa bằng `DTK_SECRET_KEY`; backup key này.
- Test credentials `admin12345` phải đổi trước production.
- Không dùng `.env` test cho Linux production; tạo mới.

## 14. Checklist cho agent lần sau

- [ ] Đọc `HANDOFF.md` + file này.
- [ ] Kiểm tra `docs/09-implementation-status.md`.
- [ ] Không research lại repo crawl.
- [ ] Không dựng lại app từ đầu.
- [ ] Trên Linux: bỏ `DTK_PLAIN_POSTGRES`, dùng TimescaleDB.
- [ ] Tạo API key/reader role mới.
- [ ] Cấu hình proxy trước khi crawl 50 KOL.
- [ ] Test 5 KOL trong 3 ngày trước khi scale.
- [ ] Backup `kolapp` + `dtk` nightly.
- [ ] Cập nhật devlog mới sau mỗi mốc lớn.

## 15. Ghi chú cho agent

- Đừng tin số liệu demo là thật; KOL `bepnhameo`, `linhbeauty`... là demo seed.
- KOL thật duy nhất trong DB test là `@tiktok`.
- Postgres test nằm trong `%TEMP%`, có thể mất; không phải nguồn dữ liệu production.
- Nếu dtk API trả `IDENTITY_POOL_EXHAUSTED`: kiểm tra browser-rpc port 9000, mint identity, proxy.
- Nếu app sync lag: kiểm tra `DTK_DATABASE_URL` đúng DB `dtk`, không phải `kolapp`.
- Nếu UI trắng: kiểm tra Vite port 5173, API 3000, CORS.
- Nếu dtk console 404: build `dtk/web/dist`.
- Nếu alembic lỗi: dùng `uv run --env-file .env`.
