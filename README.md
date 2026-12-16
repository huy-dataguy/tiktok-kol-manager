# TikTok KOL/KOC Intelligence — CreatorPulse

Workspace cho team brand: **CreatorPulse** — khám phá KOL/KOC TikTok, phân tích hiệu suất video, sản phẩm/cửa hàng (dữ liệu mẫu nhập tay khi dtk không crawl được), shortlist, so sánh, quản lý chiến dịch, trợ lý phân tích và quản lý dữ liệu. Backend NestJS + PostgreSQL + tích hợp dtk local để crawl dữ liệu thật.

> **Migration CreatorPulse (2026-12-16)**: web mới đã thay thế web Glowbase cũ trong `apps/web`; dữ liệu kết hợp 144 KOC beauty mock + 24 fixture CreatorPulse + 73 KOL crawl thật từ dtk. Web đã được đơn giản hoá chỉ hiển thị dữ liệu công khai TikTok mà dtk crawl được (hồ sơ, video, tương tác, ER, lịch sử follower, tăng trưởng, tier, hashtag) và đã merge lại các feature hữu ích của web cũ: tìm KOL trên TikTok qua dtk/thêm KOL/import CSV, scoring, phân tích nâng cao + heatmap giờ đăng, tín hiệu cảnh báo, top movers, pipeline booking và hồ sơ thương hiệu. Phân tích field crawl được / không crawl được: [`docs/18-creatorpulse-migration-and-dtk-capability.md`](docs/18-creatorpulse-migration-and-dtk-capability.md).

- **Data engine**: [Evil0ctal/Douyin_TikTok_Download_API](https://github.com/Evil0ctal/Douyin_TikTok_Download_API) v5 (self-host).
- **Backend**: NestJS + Fastify + Kysely + PostgreSQL.
- **Frontend**: React + Vite + TypeScript + TanStack Query + Recharts.
- **Specs**: xem thư mục [`docs/`](docs/README.md) và [`specs/`](specs/README.md).

**Production demo**: https://tiktok-kol-intel.vercel.app — web + API trên Vercel,
Postgres trên Neon. Chi tiết env, migrate, giới hạn: [`docs/17-vercel-deploy.md`](docs/17-vercel-deploy.md).
(dtk không deploy trên Vercel, nên sync/crawl thật chỉ chạy ở môi trường local.)

## 1. Kiến trúc ngắn

```text
TikTok
  ↑ fetch
dtk worker + identity pool + proxy
  ↓
dtk Postgres (content_snapshots, archived_contents, archived_authors, watchlist)
  ↓ đọc read-only
Kolapp API (NestJS) ──→ Kolapp Postgres (kol, video, metrics, booking, alert)
  ↑ REST
Kolapp Web (React + Vite)
```

- `dtk` chịu trách nhiệm gọi TikTok, ký request, watchlist, ghi snapshot.
- `kolapp` đọc dữ liệu dtk, chuẩn hóa, tính metric, quản lý booking/campaign/alert.
- App **không** gọi TikTok trực tiếp.

## 2. Yêu cầu

- Node.js >= 22 (khuyến nghị 22/24 LTS; máy dev hiện tại Node 26 vẫn chạy).
- PostgreSQL >= 14 (khuyến nghị 17).
- dtk v5 đang chạy (Docker) + proxy residential nếu dùng dữ liệu thật.
- 2 database:
  - `kolapp`: app ghi.
  - `dtk`: dtk ghi; app chỉ đọc.

## 3. Cài đặt local

```bash
npm install
cp .env.example .env
# sửa DATABASE_URL, DTK_DATABASE_URL, DTK_BASE_URL, DTK_API_KEY, JWT_SECRET
```

Tạo database:

```sql
CREATE DATABASE kolapp;
CREATE DATABASE dtk; -- nếu chưa có từ dtk
```

Chạy migration + seed:

```bash
npm run migrate
npm run seed
# dữ liệu cho CreatorPulse (144 KOC beauty mock + fixture + real dtk export)
npm run seed:beauty
# optional: dữ liệu demo cũ để xem UI legacy
npm run seed:demo
```

Seed `seed:beauty` chạy `scripts/seed-beauty.mjs` rồi `scripts/seed-creatorpulse.mjs`
(đọc `data/creatorpulse-fixture.json` + `data/dtk-real-export.json`). Làm mới export dtk thật:
`npm run export:dtk-real` (khi dtk local đang chạy) rồi `npm run seed:beauty`.

Chạy dev:

```bash
# terminal 1 (tuỳ chọn: Postgres nhúng nếu chưa có Postgres)
npm run db:local

# terminal 1
npm run dev:api

# terminal 2
npm run dev:web
```

Mở http://localhost:5173. Tài khoản seed mặc định:

```text
admin@local.test / admin12345
```

Đổi mật khẩu/email trong `.env` trước khi dùng thật.

### 3.1. Linux (môi trường hiện tại)

Postgres/TimescaleDB + Redis chạy Docker; dtk, browser-rpc, Kolapp chạy native.
Chỉ bind loopback.

```bash
scripts/start-local-linux.sh   # bật toàn bộ + migrate/seed
scripts/stop-local-linux.sh    # dừng toàn bộ (--keep-stores để giữ DB)
scripts/backup.sh              # pg_dump 2 database
node --env-file=.env scripts/mock-6m.mjs   # mock 6 tháng cho 50 KOL
node --env-file=.env scripts/mock-6m.mjs --cleanup  # xoá mock
```

Chi tiết, tài khoản, verify và troubleshooting xem
[docs/15-local-linux-deploy.md](docs/15-local-linux-deploy.md).

### 3.2. Windows test mode (legacy)

Máy Windows cũ chạy native (không Docker/WSL): PostgreSQL nhúng + Redis portable + browser-rpc + dtk + Kolapp.

```powershell
powershell -ExecutionPolicy Bypass -File scripts/start-local.ps1
# dừng toàn bộ
powershell -ExecutionPolicy Bypass -File scripts/stop-local.ps1
```

Chi tiết và lưu ý xem [docs/10-local-windows-test.md](docs/10-local-windows-test.md).

## 4. Kết nối dtk

Repo dtk đã được clone tại `dtk/` và đang chạy native trên Linux với Postgres/TimescaleDB + Redis trong Docker, browser-rpc + CloakBrowser native. Xem [docs/15-local-linux-deploy.md](docs/15-local-linux-deploy.md).

Không đặt `DTK_PLAIN_POSTGRES` trên Linux. Khi có server/ổ rộng hơn, chuyển sang full Docker compose của dtk (`timescaledb-ha`, `--profile browser`).

### 4.1. Tạo API key

Trong dtk console → API keys, tạo key với scope:

| Scope | Dùng cho |
|---|---|
| `tiktok:read` | Resolve profile, backfill, refresh |
| `identity:manage` | Add/pause/resume watchlist |
| `archive:read` | (Optional) đọc archive qua API |

User sở hữu key cần role `operator` để quản lý watchlist.

Đặt `DTK_BASE_URL` và `DTK_API_KEY` trong `.env`.

### 4.2. Tạo role đọc DB dtk

App đọc trực tiếp snapshot history (dtk không có API đọc bảng này):

```sql
CREATE ROLE dtk_reader LOGIN PASSWORD 'change-me';
GRANT CONNECT ON DATABASE dtk TO dtk_reader;
GRANT USAGE ON SCHEMA public TO dtk_reader;
GRANT SELECT ON
  content_snapshots,
  archived_contents,
  archived_authors,
  watchlist
TO dtk_reader;
```

`DTK_DATABASE_URL=postgres://dtk_reader:change-me@host:5432/dtk`

Nếu chạy app bằng Docker và dtk cũng bằng Docker, join chung network `dtk_data` và dùng host `postgres`.

## 5. Docker

```bash
docker compose up --build
```

- Web: http://localhost:8080
- API: http://localhost:3000/api
- Postgres: localhost:5432 (user/pass `kolapp`)

Compose mặc định trỏ `DTK_BASE_URL` về `host.docker.internal:8000`. Nếu dtk chạy trong Docker, đổi thành `http://api:8000` và join network của dtk.

Seed admin chạy tự động qua service `seed`. Để có dữ liệu demo:

```bash
docker compose run --rm api node dist/infrastructure/database/demo-seed.js
```

## 6. Cấu trúc code

```text
apps/api/src/
├── domain/                 # metrics thuần, không phụ thuộc framework
├── application/
│   ├── dto/
│   ├── ports/              # interface/abstract class cho repository, dtk
│   └── services/           # auth, kol, sync, metrics, alert, booking
├── infrastructure/
│   ├── database/           # Kysely, migrations, seed
│   ├── dtk/                # HTTP client + read repository
│   └── repositories/       # app repository
├── interface/
│   ├── http/               # controllers
│   └── modules/            # Nest modules
├── common/                 # auth guard, envelope, filter, zod pipe
└── config/                 # env validation

apps/web/src/
├── api/                    # fetch client
├── auth/                   # AuthProvider
├── components/             # Layout, UI
├── pages/                  # Dashboard, KOLs, Detail, Booking, ...
└── utils/                  # format số/ngày
```

## 7. API chính

| Method | Path | Mô tả |
|---|---|---|
| POST | `/api/auth/login` | Đăng nhập |
| POST | `/api/auth/refresh` | Refresh token (cookie) |
| GET | `/api/kols` | Danh sách + filter/sort/phân trang |
| POST | `/api/kols` | Resolve + thêm KOL + watchlist |
| POST | `/api/kols/import` | Import CSV hàng loạt (theo lô) |
| GET | `/api/discovery/search?q=` | Tìm KOC trong DB + trên TikTok qua dtk |
| GET | `/api/kols/:id` | Chi tiết |
| PATCH | `/api/kols/:id` | Sửa niche/tier/status/contact/shortlist |
| POST | `/api/kols/:id/refresh` | Refresh bài mới |
| POST | `/api/kols/:id/backfill` | Backfill lịch sử |
| GET | `/api/kols/:id/metrics` | Chuỗi metric |
| GET | `/api/kols/:id/analytics` | Growth, cadence, volatility, view durability proxy |
| GET | `/api/kols/:id/insights` | Top bài, hashtag, heatmap giờ đăng |
| GET | `/api/kols/:id/videos` | Bài đăng |
| GET | `/api/kols/compare?ids=` | So sánh 2–5 KOL |
| GET | `/api/dashboard/summary` | KPI |
| GET | `/api/dashboard/top-movers` | Top tăng/giảm |
| GET | `/api/dashboard/new-videos` | Bài mới |
| GET/POST | `/api/campaigns` | Campaign |
| GET | `/api/bookings/pipeline` | Kanban |
| POST/PATCH | `/api/bookings` | Booking |
| GET | `/api/alerts` | Cảnh báo |
| GET | `/api/sync/status` | Trạng thái sync |
| POST | `/api/sync/run` | Chạy sync thủ công |
| GET | `/api/export/kols.csv` | Export CSV |
| GET | `/api/health` | Health check |

Envelope:

```json
{ "data": {}, "meta": { "requestId": "..." } }
```

## 8. Sync hoạt động thế nào

1. `syncArchive` đọc `archived_authors` + `archived_contents` từ dtk, upsert `kol`/`video`.
2. `syncSnapshots` đọc `content_snapshots`, ghi `kol_snapshot_daily`/`video_snapshot_daily`.
3. `computeMetrics` tính ER, median views, growth, consistency, outlier, cadence, score.
4. `evaluateAlerts` tạo cảnh báo nếu follower/ER giảm hoặc không có bài mới.

Lịch tự động:

- Archive + snapshots: mỗi 15 phút.
- Metrics + alerts: 04:20 hằng ngày (timezone `Asia/Ho_Chi_Minh`).

Có thể chạy tay ở trang **Cài đặt** hoặc:

```bash
curl -X POST http://localhost:3000/api/sync/run \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"job":"all"}'
```

## 9. Test & build

```bash
npm test          # unit test metrics
npm run typecheck # API + web
npm run build     # API + web
```

## 10. Giới hạn hiện tại / việc tiếp theo

- **Chưa có proxy residential** — identity đang `direct` (IP thật), chỉ nên crawl ít.
- Chưa onboard/soak 10–15 KOL thật rồi mở lên 50; mới test 2 KOL.
- Chưa có UI crawl comment/sentiment (API dtk có, app chưa expose).
- Chưa có audience demographics (TikTok không trả qua public API).
- `syncSnapshots` bỏ qua snapshot nếu video chưa có trong archive; nên chạy `archive` trước (scheduler đã làm vậy).
- Metrics chỉ có từ ngày bắt đầu tracking; không backfill được ER quá khứ.
- Chưa có phân quyền chi tiết theo team; role admin/analyst/viewer đã có.
- Chưa có lịch sử campaign attribution doanh số.
- Chưa dựng Caddy/Tailscale cho production; hiện chỉ loopback.

## 11. Bảo mật & pháp lý

- Không expose app/dtK console ra internet; dùng LAN/Tailscale.
- Không commit `.env`, API key, proxy credential.
- Chỉ thu thập dữ liệu công khai; tuân thủ TikTok ToS và quy định địa phương.
- Không dùng dữ liệu để spam/harassment; có chính sách lưu trữ và xóa khi được yêu cầu.

## 12. Tài liệu

- [`HANDOFF.md`](HANDOFF.md) — trạng thái bàn giao, việc tiếp theo khi sang Linux.
- [`devlog/`](devlog/README.md) — nhật ký kỹ thuật từng phiên.
- [`docs/README.md`](docs/README.md) — mục lục specs.
- [`docs/11-capacity-and-history-plan.md`](docs/11-capacity-and-history-plan.md) — 100 KOL cần gì, giới hạn backfill, kế hoạch 6–12 tháng.
- [`docs/12-engagement-timing-features.md`](docs/12-engagement-timing-features.md) — backlog: giờ đăng, growth, hot-post watch, comment timeline.
- [`docs/13-top50-kol-koc-vn-2026.md`](docs/13-top50-kol-koc-vn-2026.md) — top 50 KOL/KOC TikTok Việt Nam curated 12/2026.
- [`docs/14-beauty-200-kol-koc-vn-2026.md`](docs/14-beauty-200-kol-koc-vn-2026.md) — shortlist 200 KOL/KOC beauty cho Colorkey (son, mặt nạ, sữa rửa mặt, live).
- [`docs/15-local-linux-deploy.md`](docs/15-local-linux-deploy.md) — triển khai Linux: TimescaleDB Docker, start/stop/backup, verify.
- [`docs/16-product-blueprint.md`](docs/16-product-blueprint.md) — blueprint sản phẩm: discovery search-first, feature map dtk, roadmap.
- [`docs/17-vercel-deploy.md`](docs/17-vercel-deploy.md) — deploy web + API lên Vercel, Neon, env vars, giới hạn.
- [`docs/18-creatorpulse-migration-and-dtk-capability.md`](docs/18-creatorpulse-migration-and-dtk-capability.md) — migration CreatorPulse + phân tích field dtk crawl được/không.
- [`docs/19-external-data-providers.md`](docs/19-external-data-providers.md) — thiết kế lấy dữ liệu thương mại/nhân khẩu học từ provider ngoài (chờ implement).
- [`docs/01-data-source-analysis.md`](docs/01-data-source-analysis.md) — phân tích dtk + rate limit.
- [`docs/02-prd.md`](docs/02-prd.md) — yêu cầu sản phẩm.
- [`docs/03-architecture.md`](docs/03-architecture.md) — kiến trúc.
- [`docs/04-data-model.md`](docs/04-data-model.md) — schema/metrics.
- [`docs/05-api-spec.md`](docs/05-api-spec.md) — API contract.
- [`docs/06-collection-plan.md`](docs/06-collection-plan.md) — kế hoạch 50 KOL.
- [`docs/07-frontend-spec.md`](docs/07-frontend-spec.md) — UI.
- [`docs/08-roadmap.md`](docs/08-roadmap.md) — roadmap.
