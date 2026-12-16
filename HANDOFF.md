# HANDOFF — TikTok KOL/KOC Intelligence + dtk

Cập nhật: **2026-12-11** (phiên đầu tiên trên Linux).

> Mục đích file này: agent hoặc người tiếp nhận mở project lên là biết **đã làm gì, đang ở đâu, tiếp theo làm gì**, không cần đọc lại toàn bộ lịch sử chat.

## 1. Đọc gì trước

| Thứ tự | File | Nội dung |
|---:|---|---|
| 1 | `docs/README.md` | Mục lục bộ specs |
| 2 | `docs/15-local-linux-deploy.md` | **Cách chạy stack Linux hiện tại** (TimescaleDB Docker + native) |
| 3 | `devlog/2026-12-11-linux-deploy.md` | Devlog chi tiết phiên chuyển Linux |
| 4 | `docs/09-implementation-status.md` | Đã implement gì, còn gì, known issues |
| 4b | `docs/16-product-blueprint.md` | Blueprint sản phẩm: discovery search-first, feature map dtk, roadmap |
| 5 | `docs/11-capacity-and-history-plan.md` | 100 KOL cần gì, giới hạn 400 bài, kế hoạch 6–12 tháng |
| 6 | `docs/12-engagement-timing-features.md` | Backlog: giờ đăng, growth, hot-post watch, comment timeline |
| 7 | `docs/13-top50-kol-koc-vn-2026.md` | Top 50 KOL/KOC TikTok Việt Nam curated 12/2026 + CSV |
| 8 | `docs/14-beauty-200-kol-koc-vn-2026.md` | Shortlist 200 KOL/KOC beauty cho Colorkey + CSV |
| 9 | `docs/10-local-windows-test.md` | Legacy: cách chạy Windows test mode |

## 2. Trạng thái hiện tại

**Cập nhật 2026-12-16 — CreatorPulse migration:**

- Web mới `CreatorPulse` (từ `kol-koc-manager`) đã thay thế web Glowbase trong `apps/web`
  (React 19 + Tailwind v4 + Recharts + Lucide); auth dùng lại JWT + refresh cookie.
- Backend bổ sung `CreatorPulseModule` + migration `004-creatorpulse`; API mới khớp UI:
  `/api/creators`, `/api/analytics/*`, `/api/shortlists`, `/api/campaigns` (CreatorPulse contract),
  `/api/data/*`, `/api/export/creators`, `/api/assistant/query`.
- Seed kết hợp: 144 KOC beauty mock + 24 fixture CreatorPulse (commerce/audience/product/store)
  + 73 KOL crawl thật dtk từ `data/dtk-real-export.json` (nguồn gốc local dtk).
- Phân tích crawl-field và quyết định xử lý field thiếu: xem
  [`docs/18-creatorpulse-migration-and-dtk-capability.md`](docs/18-creatorpulse-migration-and-dtk-capability.md).
- Trang Dữ liệu có thêm nút đồng bộ dtk local (admin) + bảng kiểm toán coverage thật.
- **Đơn giản hoá UI**: ẩn toàn bộ field thương mại/nhân khẩu học/sản phẩm/cửa hàng/booking (dtk không crawl được); web chỉ hiển thị dữ liệu công khai TikTok (hồ sơ, video, tương tác, ER, lịch sử follower, tăng trưởng, tier, hashtag) + shortlist/campaign workflow. Chi tiết: `docs/18` §9.
- **Merge feature web cũ (2026-12-17)**: thêm lại tìm KOL trên TikTok qua dtk + modal thêm KOL, Import CSV, scoring weights, tab Phân tích nâng cao + Nội dung & giờ đăng (heatmap/hashtag/top bài), trang Tín hiệu cảnh báo, Top movers ở Tổng quan, Pipeline booking kanban, Hồ sơ thương hiệu trong Cài đặt. Chi tiết: `docs/18` §10.
- **Tài liệu chờ implement**: [`docs/19-external-data-providers.md`](docs/19-external-data-providers.md) +
  [`specs/07-external-data-providers.md`](specs/07-external-data-providers.md) — thiết kế provider
  commerce/audience bên ngoài (official TikTok Shop API, TokConnect/Kalodata/FastMoss/EchoTik,
  HypeAuditor/Modash/CreatorDB), provenance estimated/verified, migration `005` dự kiến, pilot plan.

**Đã xong:**

- Bộ specs 15 file trong `docs/`.
- App Kolapp: NestJS + Fastify + Kysely + PostgreSQL; React + Vite + TypeScript.
- Auth, KOL CRUD, sync dtk, metrics, dashboard, booking, campaign, alert, settings, CSV export.
- **Khám phá KOC**: search-first (local DB + dtk `search/users`), thêm & theo dõi từ kết quả.
- **Exploratory analytics UI**: dashboard scatter ER × median views, scatter Growth 30d × độ đều, phân bố follower/giá, ranking theo metric, mô phỏng ngân sách; KOL list price/views-per-1M/compare; KOL detail view/engagement chart + budget simulator.
- **KOL analytics**: `GET /kols/:id/analytics` — growth 7/30/90 + MA, volatility, cadence/gap, view durability proxy (half-life/day1/3/7), consistency CV, trend, breakout 3×/10×.
- **Benchmark & export**: median niche + reference line; compare distribution P25/P50/P75; Export CSV theo filter; In/PDF.
- **Shortlist** flag + filter nâng cao (followers/ER/median views/score).
- **Data maturity** label (insufficient/provisional/reliable/strong/annual).
- **KOL insights**: top bài theo view/ER, hashtag, heatmap 7×24.
- **Import CSV hàng loạt** (API + UI, theo lô 10, báo imported/skipped/failed).
- **Crawl top50**: `scripts/crawl-top50.mjs`, batch 5, state resume.
  - Kết quả: **50/50 imported, 0 failed**; 50/50 KOL có video.
  - Batch 1–2 từng bị risk-control; sau cooldown resume batch 3–10 với 15 phút/batch, 0 lỗi mới.
  - Không proxy vẫn chạy được nếu chia nhỏ + chờ cooldown, nhưng không đảm bảo 1 ngày.
- **Mock 6 tháng**: `node --env-file=.env scripts/mock-6m.mjs`
  - 180 ngày × 50 KOL; 9.000 snapshot + 9.000 metric; mock video; 30 booking; 20 alert.
  - Xoá: `node --env-file=.env scripts/mock-6m.mjs --cleanup`.
- **Phân trang KOL list** (API đã có page/limit; UI dùng `apiGetPage`).
- **Retry/backoff** cho dtk GET (429/5xx); không retry POST để tránh duplicate.
- dtk v5.2.0 clone tại `dtk/`; patch `DTK_PLAIN_POSTGRES` chỉ dùng cho Windows legacy.
- **Linux deployment chạy thật**: Postgres/TimescaleDB + Redis bằng Docker; dtk API/worker + browser-rpc + Kolapp native.
- Migration dtk 0001→0017 trên TimescaleDB; retention/compression policy chạy.
- Mint TikTok identity bằng browser-rpc + CloakBrowser 0.6.0/Chromium 146.
- Crawl thật: `@tiktok` (97.7M followers), `@bethibang` (63 bài archive, 23 video snapshot).
- App sync all `ok`; metrics thật: 885.5K followers, median views 2,445, ER 2.40%.
- CSV import thật: 1 imported, 1 skipped (trùng), 1 failed (thiếu handle).
- `scripts/start-local-linux.sh`, `scripts/stop-local-linux.sh`, `scripts/init-dtk-databases.sh`, `scripts/backup.sh`.
- Backup 2 DB bằng `pg_dump -Fc`, kiểm tra `pg_restore -l`.
- `npm run dev:api` đổi sang `ts-node-dev` (tsx không emit decorator metadata).

**Chưa xong:**

- Chưa có proxy residential — identity đang `direct`.
- Chưa onboard/soak 10–15 KOL thật; chưa test 50 KOL.
- Chưa có comment sentiment, audience demographics.
- Chưa dựng Caddy/Tailscale; chưa có cron backup trên host production.
- Chưa có E2E Playwright và integration test tự động với PostgreSQL thật.

## 3. Đang chạy ở đâu (Linux)

| Thành phần | URL / port | Ghi chú |
|---|---|---|
| dtk console + API | http://127.0.0.1:8000 | admin / `admin12345` |
| browser-rpc | http://127.0.0.1:9000/rpc/health | CloakBrowser free, 1 phiên |
| Kolapp API | http://127.0.0.1:3000/api | |
| Kolapp web | http://127.0.0.1:5173 | admin@local.test / `admin12345` |
| PostgreSQL | 127.0.0.1:55432 | DB `dtk`, `kolapp` |
| Redis | 127.0.0.1:6379 | password trong `dtk/.env` |

Tất cả bind loopback. Đổi mật khẩu/secret trước khi dùng thật.

### Production (Vercel + Neon, từ 2026-12-12)

- Web + API: https://tiktok-kol-intel.vercel.app — **Glowbase**, workspace cho brand team (SPA + `/api` function).
- Postgres: Neon `tiktok-kol-intel` (ap-southeast-1, DB `kolapp`): 144 KOC beauty, 6 tháng metrics, 3 campaign, 30 booking.
- Seed lại: `DATABASE_URL=... npm run seed:beauty`.
- Trang admin (sync/import/scoring) tách riêng ở `/admin`, brand team không thấy trong nav chính.
- Repo: https://github.com/huy-dataguy/tiktok-kol-intel (private).
- dtk/Redis/browser **không** có trên production → `health.dtkApi = down`, sync/crawl phải chạy local.
- Chi tiết: [`docs/17-vercel-deploy.md`](docs/17-vercel-deploy.md).

## 4. Chạy / dừng trên Linux

```bash
cd /home/dataguy/Documents/projects/tiktok

scripts/start-local-linux.sh              # bật toàn bộ + migrate/seed
scripts/stop-local-linux.sh               # dừng tất cả
scripts/stop-local-linux.sh --keep-stores # chỉ dừng app, giữ Postgres/Redis
scripts/backup.sh                         # backup 2 DB
```

Script tự:

1. `docker compose ... up -d postgres redis` (TimescaleDB + Redis).
2. Chạy alembic dtk.
3. Tạo role `kolapp`, role read-only `dtk_reader`, database `kolapp`.
4. Chạy migration/seed Kolapp.
5. Build API, start browser-rpc, dtk API/worker, Kolapp API/web.
6. Ghi log `logs/*.log`, PID `.runtime/*.pid`.

Chi tiết + troubleshooting: `docs/15-local-linux-deploy.md`.

### Windows legacy

```powershell
cd D:\01project\tiktok
powershell -ExecutionPolicy Bypass -File scripts/start-local.ps1
powershell -ExecutionPolicy Bypass -File scripts/stop-local.ps1
```

## 5. Capacity đã chốt

- 100 KOL: 100 request/ngày, ~14 phút trên 1 identity; 3 identity ~5 phút.
- Backfill mặc định: tối đa **400 bài/profile** (20 pages × 20 bài).
- 400 bài đủ ~13 tháng nếu đăng 1 bài/ngày; ~6.6 tháng nếu 2 bài/ngày; ~4.4 tháng nếu 3 bài/ngày.
- Muốn >400 bài: **deep backfill bằng cursor**, chưa implement; thiết kế ở `docs/11-capacity-and-history-plan.md`.
- Không thể backfill chuỗi view/like quá khứ; muốn báo cáo 6–12 tháng phải tracking liên tục từ bây giờ.
- Data maturity: <30 ngày insufficient; 30–90 provisional; 90–180 reliable; 180–365 strong; >365 annual.

## 6. Tính năng nâng cấp đã chốt

- **P1**: posting-time heatmap (giờ × thứ), cadence, sample size.
- **P1**: chart follower + total_likes 30/90/365 ngày; data maturity label.
- **P2**: hot-post watch 48h (1–3h/lần) + `video_snapshot` + engagement curve 1h/3h/6h/24h/48h.
- **P2**: comment timeline (`created_at`) cho bài quan trọng.
- Chi tiết + schema/API/acceptance: `docs/12-engagement-timing-features.md`.

## 7. Việc tiếp theo

### Bước 1 — Proxy residential

- Mua 2–3 proxy residential **sticky** (1 proxy = 1 identity).
- Thêm trong dtk console → Proxies.
- Mint identity qua proxy:
  ```bash
  cd dtk
  uv run --env-file .env dtk identity mint --platform tiktok \
    --proxy "http://user:pass@host:port" --count 1
  ```
- Không dùng rotating proxy mỗi request.

### Bước 2 — Onboard 10–15 creator beauty

1. Lọc `data/beauty-200-kol-koc-vn-2026.csv`: `segment=beauty`, `live_fit=A`, 100K–1M.
2. UI **KOL/KOC → Import CSV**, giữ `backfillPages=0` cho lần đầu.
3. Chạy 3 ngày, kiểm tra `content_snapshots`, `archived_contents`, app sync.
4. Nếu ổn, import tiếp lên 50 KOL theo `docs/06-collection-plan.md`.
5. Chỉ tăng comment/detail khi thật cần.

### Bước 3 — Production hardening

- Dựng Caddy/Tailscale trước web/API; không public internet.
- Cron backup hằng ngày (`scripts/backup.sh`), kiểm tra restore định kỳ.
- Pin version dtk; đọc `docs/03-architecture.md` phần deployment.
- Có thể chuyển dtk sang full Docker compose trên server có ổ rộng hơn
  (`timescaledb-ha`, `--profile browser`).

### Bước 4 — Feature backlog

- Comment sentiment.
- Hot-post watch 48h.
- Posting-time heatmap + data maturity label.

## 8. Không làm lại

- Không research lại repo crawl từ đầu; kết quả ở `docs/01-data-source-analysis.md`.
- Không viết lại bộ specs; đã có trong `docs/`.
- Không dựng lại app từ đầu; code đã chạy và test.
- Không copy `node_modules` từ Windows sang Linux — chạy `npm ci`.
- Không bật `DTK_PLAIN_POSTGRES=1` trên Linux production.
- Không dùng PostgreSQL nhúng/Redis portable cho production.

## 9. Cảnh báo quan trọng

- **Secrets**: `.env` của app và `dtk/.env` chứa secret/API key thật; không commit, không gửi chat.
- **Direct IP**: chưa proxy; chỉ nên crawl ít, tránh flood TikTok.
- **CloakBrowser free** giới hạn 1 phiên đồng thời.
- **Port 55432**: Docker không publish port từ network `internal: true`; override local đã set `internal: false`.
- **Ổ đĩa**: `/` chỉ còn vài GB; không build image dtk full. Backup để ngoài ổ nếu có thể.
- **`tsx` + NestJS**: không emit decorator metadata; dùng `ts-node-dev` hoặc build `tsc`.
- **Postgres test** trong Docker volume `dtk_postgres-data`; không phải dữ liệu production.
- Nếu dtk console 404: build `dtk/web` (`npm install && npm run build`) rồi restart API.

## 10. Kiểm tra nhanh

```bash
# dtk
curl http://127.0.0.1:8000/healthz

# Kolapp
curl http://127.0.0.1:3000/api/health

# App tests
npm test
npm run typecheck
npm run build

# Backup
scripts/backup.sh
```

Kết quả cuối phiên 2026-12-11: 7 tests passed, typecheck + build pass,
dtk health ok, Kolapp health `{db: ok, dtkDatabase: ok, dtkApi: ok}`, crawl +
sync + CSV import thật thành công, backup đọc được bằng `pg_restore -l`.
