# 09 — Trạng thái implementation

Cập nhật: 2026-12-11 (Linux).

## 1. Đã implement

### Backend (`apps/api`)

- [x] NestJS 11 + Fastify + Kysely + PostgreSQL.
- [x] Env validation bằng Zod.
- [x] Auth: login, refresh token cookie, logout, me, role admin/analyst/viewer.
- [x] JWT guard + roles guard toàn cục.
- [x] Response envelope + exception filter.
- [x] Migration `001-init`, `002-booking`.
- [x] Seed admin, tags, scoring mặc định.
- [x] Demo seed 5 KOL + video + snapshot + metrics + campaign + booking + alert.
- [x] Discovery:
  - `GET /api/discovery/search?q=` tìm trong DB (nickname/handle/bio/mô tả video)
  - gọi dtk `tiktok.search/users`, trả tối đa 10 tài khoản/keyword
  - đánh dấu tài khoản đã track + link hồ sơ
- [x] Shortlist:
  - cột `kol.shortlisted_at` + migration `003-shortlist`
  - `PATCH /api/kols/:id { shortlisted }`
  - filter `shortlisted=true`
- [x] KOL insights:
  - `GET /api/kols/:id/insights`: top view/ER, hashtag, heatmap 7×24
- [x] KOL analytics:
  - `GET /api/kols/:id/analytics`: growth 7/30/90, MA7/MA30, volatility,
    positive days, cadence/gap, view-durability proxy (half-life, day1/3/7),
    view/ER CV, trend.
  - `growth30d`, `consistency30`, `postingFreq28` trong KolSummary.
- [x] Dashboard thêm scatter **Growth 30d × độ đều**; ranking Growth 30d.
- [x] Analytics bổ sung:
  - benchmark median niche (ER/median/growth/consistency) + reference line.
  - breakout 3×/10× median, top view.
  - compare distribution P25/P50/P75.
  - Export CSV theo filter + In/PDF.
- [x] Data maturity label + filter nâng cao (minMedianViews, minScore).
- [x] KOL:
  - list/filter/sort/pagination
  - get detail
  - add (resolve dtk → upsert → watchlist → backfill)
  - **import CSV hàng loạt** (batch 10–25, báo imported/skipped/failed từng dòng)
  - update (niche/tier/status/contact/tags)
  - archive
  - refresh/backfill
  - metrics series
  - videos
  - compare
- [x] Sync:
  - archive (author + content)
  - snapshots (video + author)
  - compute metrics + score
  - evaluate alerts
  - scheduler 15 phút + 04:20 hằng ngày
  - status endpoint
- [x] Dashboard summary/top movers/new videos.
- [x] Campaign + booking + pipeline + audit.
- [x] Alert list/acknowledge/resolve + webhook optional.
- [x] Tags + scoring settings.
- [x] Export CSV KOL/video.
- [x] Health check.
- [x] Unit test metrics.
- [x] Migration test bằng PGlite.

### Frontend (`apps/web`)

- [x] React + Vite + TypeScript.
- [x] Auth provider + refresh cookie.
- [x] Layout/sidebar + sync status.
- [x] Login.
- [x] **Exploratory analytics UX**:
  - Dashboard thị trường: scatter ER × median views, phân bố follower/giá,
    xếp hạng theo metric, mô phỏng ngân sách.
  - KOL list: metrics, giá cast ước tính, views/1Mđ, chọn so sánh.
  - KOL detail: chart view 12 bài, cơ cấu tương tác, mô phỏng ngân sách.
  - Compare: card + metric bars + bảng số.
  - Campaigns: booking/completed/views summary.
- [x] Dashboard KPI + top movers + bài mới.
- [x] **Khám phá**: search-first page, kết quả local + TikTok, thêm & theo dõi.
- [x] KOL list + filter + add modal + import CSV modal + phân trang.
- [x] KOL detail + follower chart + view/ER chart + videos + booking tab.
- [x] Compare 2–5 KOL.
- [x] Booking kanban kéo thả + complete modal.
- [x] Campaign list + create.
- [x] Alert list + xử lý.
- [x] Settings scoring + sync status + chạy sync.

### Hạ tầng

- [x] Dockerfile API + Web.
- [x] docker-compose app (Postgres, migrate, seed, api, web).
- [x] `.env.example`.
- [x] README hướng dẫn chạy.
- [x] Linux: Postgres/TimescaleDB + Redis bằng Docker, dtk/browser-rpc/Kolapp native.
- [x] `scripts/start-local-linux.sh`, `scripts/stop-local-linux.sh`.
- [x] `scripts/init-dtk-databases.sh` (role `kolapp`, role read-only `dtk_reader`).
- [x] `scripts/backup.sh` (pg_dump custom format, retention).
- [x] Retry/backoff cho dtk GET (429/5xx), không retry POST để tránh duplicate.

## 2. Đã verify

- [x] `npm test` pass (metrics + migration PGlite + CSV parser) — 11 tests.
- [x] `npm run typecheck` pass.
- [x] `npm run build` pass (API + web).
- [x] Chạy migration + seed + demo seed trên PostgreSQL 19 (embedded) thành công.
- [x] Login, refresh cookie, KOL list/detail, metrics, videos, dashboard, booking pipeline, alerts, settings, CSV export trả 200.
- [x] Sync archive + snapshots + metrics chạy với bảng dtk giả lập; snapshot mới cập nhật vào daily rollup.
- [x] Kết nối dtk thật (native Windows test mode): mint TikTok + Douyin guest identity, fetch `@tiktok`, lưu 20 bài + snapshot, Kolapp sync và tính metric thật (followers ~97.7M, median views ~573K, ER ~4.13%).
- [x] UI đăng nhập, dashboard, KOL list render dữ liệu thật qua Playwright/Chrome.
- [x] Booking completed thiếu result bị chặn.
- [x] Frontend Vite dev server chạy, proxy `/api` hoạt động.
- [x] Linux/TimescaleDB: alembic 0001→0017, retention/compression chạy.
- [x] Mint TikTok identity qua browser-rpc/CloakBrowser; resolve `@tiktok` thật.
- [x] Add `@bethibang` + watchlist + backfill 3 pages (63 bài), refresh 23 video snapshot.
- [x] App sync all: archive/snapshots/metrics/alerts `ok`; metrics thật (885.5K followers, ER 2.40%).
- [x] CSV import thật: 1 imported, 1 skipped (trùng), 1 failed (thiếu handle).
- [x] Backup cả 2 DB, `pg_restore -l` đọc được.
- [x] `scripts/start-local-linux.sh` chạy lặp lại idempotent; stop/start giữ dữ liệu.
- [x] Discovery search thật: `q=beauty` → 4 KOL local + 10 KOL TikTok, UI 14 card; thêm `@diep.lez` từ UI thành công.
- [x] Shortlist thật: PATCH `bethibang` → `shortlisted=true`; filter `shortlisted=true` trả đúng 1.
- [x] Insights thật: `bethibang` 63 video, top view 38.5M, 7 hashtag, heatmap 168 ô.
- [x] UI Playwright: KOL list 15 dòng, star buttons, tab Nội dung, 168 heatmap cell.
- [x] Crawl top50: **50/50 imported, 0 skipped, 0 failed**; 10 batch; 50/50 KOL có video.
- [x] Mock data: 180 ngày × 50 KOL (9.000 metric + 9.000 snapshot), mock videos, 30 booking, 20 alert.
- [x] Exploratory UI Playwright: dashboard scatter + 2 distribution chart + ranking + budget simulator; KOL list price/views-per-1M/compare; detail signal strip + view/engagement chart + budget simulator; compare metric bars; campaign summary.
- [x] Analytics API thật: `a.ninhh_` growth30d 7.93%, volatility 0.4%, cadence 4.67 bài/tuần, durability 6 mẫu, half-life 4.08 ngày, day7 63.5%.
- [x] UI tab Phân tích Playwright: growth chart + cadence + durability + 27 metric box; 0 lỗi JS mới.
- [x] Breakout `a.ninhh_`: median 200.687, 3× 2 bài (7.69%), top view 1.9M.
- [x] Export CSV niche=beauty: 5 dòng + header đủ cột mới; Playwright tải file thành công.
- [x] In/PDF có ở KOL detail + Compare; benchmark card 5 ô; compare distribution chart.

## 3. Chưa implement / cần làm khi có môi trường thật

- [ ] Proxy residential sticky (mua ngoài) — hiện identity `direct`.
- [ ] Onboard 10–15 KOL beauty, soak 3 ngày; sau đó mở 50 KOL.
- [ ] Đo thời gian sync thực tế với 50 KOL.
- [ ] UI comment/sentiment.
- [ ] Phân quyền theo team/project.
- [ ] Materialized view nếu dashboard chậm.
- [ ] Caddy/Tailscale deployment script (chưa có account/host).
- [ ] Cron backup trên host production.
- [ ] E2E test với Playwright.
- [ ] API integration test tự động với PostgreSQL thật.

## 4. Known issues

| Vấn đề | Ảnh hưởng | Hướng xử lý |
|---|---|---|
| `syncSnapshots` bỏ qua snapshot nếu video chưa có | Mất snapshot lần đầu | Scheduler chạy archive trước; có thể thêm bảng pending_snapshot |
| Metrics chỉ có từ ngày bắt đầu tracking | Không có ER quá khứ | Chấp nhận; backfill chỉ lấy số hiện tại |
| `tsx` không emit decorator metadata | `npm run dev:api` cũ lỗi `getAllAndOverride` | Đã đổi dev script sang `ts-node-dev`; production build bằng `tsc` |
| Demo seed dùng ngày UTC | Lệch 1 ngày với timezone VN | Đã xử lý ở API bằng `dateString` theo `REPORT_TIMEZONE`; seed vẫn nên dùng localDay |
| CloakBrowser free 1 phiên | Không mint song song nhiều identity | Dùng 1 identity test; mua bản trả phí/proxy khi scale |
| `kysely@0.27.6` có advisory high (JSON path/MySQL) | App dùng typed Postgres, không nhận JSON path từ user | Lên kế hoạch nâng 0.29.x (breaking) và chạy lại test |

## 5. Bug đã sửa trong quá trình test

- `listVideosByKol` count query dùng `select *` + `count(*)` gây lỗi GROUP BY → dùng `clearSelect()`.
- `median_views_30`/`mean_views_30` là bigint nhưng nhận số thực → round trước khi insert.
- `date` từ Postgres trả JS Date, format UTC bị lệch 1 ngày → format theo `REPORT_TIMEZONE`.
- Bigint từ `pg` trả string → normalize về number ở repository.
- `ANY(ARRAY[])` khi chưa có KOL → guard empty.
- `POST /auth/logout` (và mọi POST không body) bị Fastify trả 400 vì client luôn gắn `Content-Type: application/json` → chỉ set header khi có body; logout clear local session trong `finally`.

## 6. Cách verify nhanh

```bash
npm test
npm run typecheck
npm run build
```

Khi có Postgres:

```bash
npm run migrate
npm run seed
npm run seed:demo
npm run dev:api
npm run dev:web
```

Mở http://localhost:5173, đăng nhập `admin@local.test / admin12345`, xem dashboard và KOL detail với dữ liệu demo.
