# 18 — CreatorPulse Migration & dtk Data Capability Assessment

Cập nhật: **2026-12-16**

## 1. Tóm tắt

- **Webapp mới**: `CreatorPulse` (từ project `kol-koc-manager`) đã được migrate toàn bộ
  vào `apps/web` của repo này, giữ nguyên ngôn ngữ giao diện tiếng Việt, layout dark navbar,
  các trang Overview / Discover / Creator Detail (6 tab lazy) / Products / Stores / Analytics /
  Compare / Shortlists / Campaigns / Assistant / Data Management / Settings.
- **Không còn dùng web Glowbase cũ**: các page cũ đã được thay bằng CreatorPulse, nhưng
  các API legacy (`/api/kols`, `/api/discovery/search`, `/api/sync/*`, `/api/bookings`,
  `/api/export/kols.csv`...) vẫn giữ để vận hành dtk/import/booking.
- **Backend**: NestJS + Fastify + Postgres (Kysely) vẫn là backend duy nhất; bổ sung module
  `CreatorPulseModule` với đúng contract REST mà UI mới gọi (`/api/creators`,
  `/api/analytics/*`, `/api/shortlists`, `/api/campaigns`, `/api/data/*`, `/api/export/creators`,
  `/api/assistant/query`). Auth dùng lại JWT + refresh cookie hiện có.
- **Database**: migration mới `004-creatorpulse` thêm metadata cho `kol/video/campaign` và các
  bảng `creator_commerce`, `creator_audience`, `store`, `product`, `product_creator`,
  `product_video`, `shortlist`, `shortlist_entry`, `campaign_creator`.
- **Dữ liệu kết hợp (real + mock)**:
  - **144 KOC beauty mock** từ `data/beauty-200-kol-koc-vn-2026.csv` (6 tháng snapshot +
    metrics + 12 video/KOC) — nguồn `manual_import`.
  - **24 creator fixture CreatorPulse** (`data/creatorpulse-fixture.json`) kèm commerce /
    audience / sản phẩm / cửa hàng / shortlist / campaign mẫu — nguồn `manual_import`.
  - **73 KOL thực từ dtk crawl** (`data/dtk-real-export.json`, trích từ local dtk Postgres:
    98 author, 1.366 video, 1.674 video snapshot, 102 user snapshot) — nguồn `tiktok`.
    25 author trùng handle với danh sách beauty được enrich profile thật (bio/avatar/verified)
    nhưng giữ chuỗi thời gian mock để không trộn số liệu giả với thật.
  - Tổng sau seed local: **241 creator · 2.682 video · 26.127 snapshot · 13 sản phẩm · 8 store ·
    3 shortlist · 5 campaign · 35 campaign_creator**.
- **Kết luận crawl**: dtk **KHÔNG THỂ crawl đủ** toàn bộ field của web mới. dtk crawl tốt
  profile, video, interaction counters, hashtag/music/comment/live metadata và lịch sử snapshot.
  Các field thương mại TikTok Shop, nhân khẩu học khán giả, catalogue sản phẩm/cửa hàng,
  hoa hồng, giá booking, GMV video không có trong nguồn web công khai của TikTok và không có
  connector TikTok Shop trong repo dtk. Vì vậy các field này **không bị bịa**; với creator
  crawl thật chúng để `null` + `availability = not_collected`, UI hiển thị `Chưa thu thập`.
  Dữ liệu mock/fixture chỉ dùng cho 24 creator demo và ghi rõ nguồn `manual_import`.

## 2. Kiến trúc sau migration

```text
TikTok
  ↑ dtk worker + identity pool + proxy (local)
  ↓
dtk Postgres (archived_authors, archived_contents, content_snapshots, watchlist)
  │                         │
  │ read-only sync local   │ export-dtk-real.mjs → data/dtk-real-export.json
  ↓                         ↓
Kolapp API (NestJS + Fastify)
  ├── /api/kols, /api/sync, /api/discovery ...   (legacy/vận hành dtk)
  └── /api/creators, /api/analytics, /api/shortlists,
      /api/campaigns, /api/data, /api/export, /api/assistant  (CreatorPulse)
  ↓
Kolapp Postgres (Neon production / Postgres local)
  ↑
CreatorPulse Web (React 19 + Vite + Tailwind v4 + Recharts + Lucide)
```

- 1 project Vercel duy nhất, `/api/*` → NestJS serverless (`api/index.js`), web tĩnh
  `apps/web/dist`.
- Auth: web mới dùng `AuthProvider` + `apps/web/src/api/client.ts` (JWT bearer, refresh cookie).
  `apps/web/src/lib/api.ts` tự unwrap envelope `{ data, meta }` của NestJS, tự refresh khi 401,
  không gửi `Content-Type: application/json` cho DELETE bodyless (Fastify yêu cầu vậy).
- Route `/api/campaigns` giờ thuộc CreatorPulse contract (`{ items: EnrichedCampaign[] }`);
  legacy campaign controller được bỏ khỏi `BookingModule`. `/api/bookings` vẫn giữ nguyên.

## 3. Database migration `004-creatorpulse`

| Bảng / cột mới | Mục đích |
|---|---|
| `kol.language`, `mcn_agency`, `contact_email`, `hashtags[]`, `secondary_categories[]`, `source_platform`, `source_id`, `data_status` | Metadata hồ sơ, provenance (`tiktok` vs `manual_import`) |
| `video.thumbnail_tone`, `is_shop_video`, `estimated_video_gmv_usd`, `collected_at` | Metadata hiển thị video; cờ shop/GMV chỉ có từ fixture/manual |
| `campaign.target_category` | Ngành hàng mục tiêu cho Campaign Workspace |
| `creator_commerce` | GMV 30d, items sold, GPM tổng/video/live, revenue source, channel split, category GMV breakdown, booking rate + verified |
| `creator_audience` | Phân bố tuổi / giới tính / geo + collected_at |
| `store`, `product`, `product_creator`, `product_video` | Catalogue sản phẩm/cửa hàng mẫu & liên kết creator/video |
| `shortlist`, `shortlist_entry` | Shortlist có tên + note từng creator (CRUD thật trên Postgres) |
| `campaign_creator` | Roster chiến dịch: status, deliverable type, notes, estimated fee |

## 4. Vai trò 2 nguồn dữ liệu

| Nguồn | File / script | Ghi chú |
|---|---|---|
| Mock beauty 6 tháng | `scripts/seed-beauty.mjs` + `data/beauty-200-kol-koc-vn-2026.csv` | 144 KOC, 180 ngày snapshot/metrics, 12 video/KOC, campaign/booking/alert |
| Fixture CreatorPulse | `data/creatorpulse-fixture.json` + `scripts/seed-creatorpulse.mjs` | 24 creator đa ngành, commerce/audience/product/store/shortlist/campaign |
| Real dtk crawl | `scripts/export-dtk-real.mjs` → `data/dtk-real-export.json`, nạp bởi `seed-creatorpulse.mjs` | 98 author dtk; 73 author mới + 25 overlap enrich profile |
| Runtime đồng bộ thật | `SyncService` + Data Management → nút “Đồng bộ dtk” (local, admin) | Khi dtk chạy local: archive → snapshots → metrics → alerts như cũ |

Chạy lại seed:

```bash
# Local (đọc .env) — reset dữ liệu workspace, giữ app_user
npm run migrate
npm run seed:beauty       # seed-beauty.mjs + seed-creatorpulse.mjs

# Làm mới export dữ liệu thật từ dtk local (khi dtk đang chạy)
npm run export:dtk-real   # ghi data/dtk-real-export.json
DATABASE_URL=... npm run seed:beauty
```

> Lưu ý: seed là deterministic cho mock; fixture CreatorPulse và real export dùng UUID sinh mới
> mỗi lần chạy nên shortlist/campaign fixture cũng được tạo lại tương ứng.

## 5. Phân tích khả năng crawl của dtk cho từng giá trị web mới dùng

Nguồn đối chiếu trong repo dtk: `dtk/src/dtk/platforms/tiktok/parser.py`,
`dtk/src/dtk/models/content.py`, `dtk/src/dtk/platforms/tiktok/endpoints.py`,
schema `archived_authors`, `archived_contents`, `content_snapshots`.

### 5.1. dtk CRAWL ĐƯỢC (AVAILABLE)

| Giá trị UI / field | Nguồn dtk | Trạng thái |
|---|---|---|
| `username`, `displayName`, `bio`, `avatarUrl`, `verified`, `profileUrl` | `Author` / `AUTHOR_PROFILE` / `author_from_web_node` → `archived_authors` | AVAILABLE |
| `tiktokCreatorId` (uid), `secUid` | `Author.uid`, `sec_uid` | AVAILABLE |
| `followers`, `following`, `totalLikes`, `videoCount` | `AuthorStats.follower_count/following_count/total_digg/content_count` | AVAILABLE |
| Video: `caption/description`, `publishedAt`, `durationSec`, `musicTitle`, `hashtags`, `webUrl`, `coverUrl` | `Content`, `parse_author_posts` → `archived_contents` | AVAILABLE |
| Video: `views`, `likes`, `comments`, `shares` (và `saves`) | `ContentStats` / `content_snapshots` (play/digg/comment/share/collect) | AVAILABLE |
| `videoCount` đã thu thập, video list, video ER, average/median ER, aggregate ER | Tính từ video + snapshot counters | AVAILABLE (calculated) |
| Lịch sử follower/likes theo ngày, `followerGrowth30d`, `followerGrowthRate30d`, growth timeline | `content_snapshots` / `kol_snapshot_daily` (từ lúc tracking; không backfill quá khứ) | AVAILABLE trong phạm vi tracking |
| Posting frequency / cadence | `video.created_at` hoặc metric `posting_freq_28` | AVAILABLE (calculated) |
| Tier (mega/macro/mid/micro/nano) | Suy ra từ follower (calculable) | AVAILABLE (calculated) |
| Email liên hệ (nếu công khai trong bio) | Parse regex từ `signature` public | PARTIAL (heuristic, chỉ khi có trong bio) |
| Chủ đề/hashtag thường dùng | `tags` từ video + bio | AVAILABLE |
| Ngoài phạm vi UI hiện tại nhưng dtk có sẵn | Comments/replies (`POST_COMMENT`), Live room status/viewer/like/started_at (`LIVE_ROOM`, `LIVE_STATUS`), followers/following list, search users/posts, collections, music, related posts | Có thể khai thác thêm |

### 5.2. dtk KHÔNG THỂ CRAWL (hoặc repo không có connector)

| Giá trị UI / field | Lý do không có | Cách xử lý trong migration |
|---|---|---|
| `commerce.gmv30dUsd`, `itemsSold30d`, `overallGpmUsd`, `videoGpmUsd`, `liveGpmUsd`, `primaryRevenueSource`, `salesChannelSplit`, `categoryGmvBreakdown` | TikTok Shop affiliate/partner analytics không nằm trong web public API; dtk parser không có các field này | Chỉ fixture nhập tay; creator dtk thật → `availability: not_collected`, tất cả `null`; UI hiện “Chưa thu thập” |
| `commerce.referenceBookingRateUsd` (giá booking, nguồn, verified) | Dữ liệu thương mại MCN/brand, không public | Nhập tay; creator dtk thật → `null` → UI “Chưa có” |
| `calculated estimatedCpmUsd`, `liveReady`, `collaborationFormat` phụ thuộc commerce | Cần báo giá/GMV/GPM | Vẫn tính nhưng trả `null` / `brand_seeding` / `liveReady=false` khi thiếu; không bịa |
| `audience.ageDistribution`, `genderDistribution`, `geoDistribution`, `collectedAt` | TikTok không trả demographics qua web public; cần Creator Marketplace/authorized analytics | Fixture nhập tay; dtk thật → `not_collected`, UI báo chưa thu thập |
| `product.*` (name, price, salesVolume30d, commissionRatePct, image...), `store.*` (rating, ...) | Không có endpoint Shop catalogue trong dtk; parser chỉ phát hiện shop video (`_shop_video`) để xử lý media, không parse product | Fixture mẫu; dtk thật không gắn sản phẩm/cửa hàng |
| `video.associatedProductIds`, `associatedProducts`, `isShopVideo`, `estimatedVideoGmvUsd` | Không có product anchor/GMV metadata trong contract dtk hiện tại | Mặc định `[]`, `false`, `null` cho video thật |
| `mainCategory`, `secondaryCategories`, `language`, `mcnAgency` | TikTok API không trả category/MCN; language chỉ suy đoán | Real seed suy ra category heuristic từ bio/tag/video (có thể sai), language mặc định `vi`, MCN `null`; beauty mock lấy từ CSV |
| `provenance.sourcePlatform = tiktok_shop_connector` | Không tồn tại connector này trong repo | Fixture/real đổi về `manual_import` / `tiktok` cho trung thực |
| `avgViews30d` trong snapshot | Có thể tính lại từ video nếu có đủ snapshot; snapshot quá khứ không có | Fixture có; snapshot dtk thật để `null` nếu không join được metrics |
| Audience/Commerce/Products tabs cho real creators | Không có dữ liệu | UI đã điều kiện hóa: hiển thị empty/“Chưa thu thập”, không vẽ chart giả |

### 5.3. Quyết định về field thiếu

Người dùng cho phép loại bỏ field nếu dtk không lấy được. Migration chọn cách **giữ schema
nullable + ẩn/ghi rõ trạng thái thiếu trên UI** thay vì xoá cứng, vì:

1. UI gốc đã thiết kế null-safe (`availability: not_collected`, “Chưa đủ lịch sử”,
   “Chưa thu thập”) — không hiển thị số giả.
2. Nếu sau này có nguồn thật (TikTok Shop Affiliate API, Creator Marketplace CSV, nhập tay
   từ MCN) có thể đổ vào cùng bảng `creator_commerce`, `creator_audience`, `product`, `store`
   mà không cần sửa UI.
3. Với creator chỉ crawl dtk, mọi field không crawl được đều là `null`/empty thực sự, nên
   hiệu ứng tương đương “đã loại bỏ field” nhưng vẫn minh bạch nguồn dữ liệu.
4. Trang **Dữ liệu** (`GET /api/data/capabilities`) công bố coverage thật (% có commerce,
   demographics, booking, real dtk, ...) để người dùng biết ngay mức độ đầy đủ.

Nếu muốn chế độ strict “chỉ real data”, có thể bỏ 24 fixture creators + 144 beauty mock và
chỉ chạy phần import `data/dtk-real-export.json` (hoặc sync trực tiếp dtk); khi đó các trang
Sản phẩm/Cửa hàng sẽ rỗng và commerce/demographics sẽ 100% “Chưa thu thập”.

> Kế hoạch lấy dữ liệu thật cho các field thiếu (provider bên ngoài, provenance
> `estimated`/`verified`, adapter, migration `005` dự kiến): xem
> [`19-external-data-providers.md`](19-external-data-providers.md).

## 6. Launcher AI Assistant

Web mới có trang **Trợ lý AI**. Trong môi trường không có `GEMINI_API_KEY`, backend
`POST /api/assistant/query` chạy **local grounded analyst** (`creatorpulse-local-analyst`):
trả lời dựa trực tiếp trên dữ liệu Postgres hiện tại (top ER, follower growth, GMV/LIVE,
sản phẩm, gợi ý đội hình seeding, so sánh @username), và luôn nêu rõ trạng thái thiếu dữ liệu.
Không gọi mạng ngoài, không bịa số.

## 7. Kiểm thử đã chạy

- `npm run typecheck` (API + web) pass.
- `npm run build` pass.
- Local Postgres (port 55432): migrate `004-creatorpulse`, seed beauty + CreatorPulse,
  test API thật qua HTTP: login, overview, discover/filter/sort/pagination, creator detail
  (videos/metrics/audience/products/similar), analytics (creators/videos/products/growth),
  compare, export CSV, shortlists CRUD, campaigns CRUD, data capabilities/snapshot/ingest,
  assistant query.
- Headless Chrome (CDP) render + đăng nhập thật + điều hướng qua tất cả page chính
  (Overview, Discover, Products, Stores, Analytics, Shortlists, Campaigns, Assistant, Data,
  Settings, Creator Detail) không có lỗi runtime; ảnh avatar TikTok CDN lỗi 403 được fallback initials.

## 8. Điểm cần lưu ý / giới hạn

- Dữ liệu real dtk trong `data/dtk-real-export.json` là snapshot ngày **2026-12-12** từ local
  dtk; muốn mới hơn phải chạy dtk local + `npm run export:dtk-real` rồi seed lại (hoặc sync
  trực tiếp local). Trên Vercel `dtkApi` luôn `down` theo thiết kế.
- Trang Data Management gọi `/api/sync/status` an toàn cả khi dtk down; nút chạy sync chỉ
  hoạt động ở local với quyền admin.
- Avatar TikTok CDN có thể hết hạn/403 (URL signed); UI tự fallback chữ cái đầu.
- `GET /api/kols`, `/api/dashboard/*`, `/api/alerts/*`, `/api/bookings/*` legacy vẫn còn
  nhưng web mới không dùng; có thể dọn sau nếu không cần vận hành cũ.

## 9. Đơn giản hoá UI theo dữ liệu dtk crawl được (2026-12-16)

Theo yêu cầu chỉ hiển thị các value dtk crawl được, web CreatorPulse được tinh gọn:

- **Đã ẩn/loại khỏi UI**: nav Sản phẩm & Cửa hàng; tab Phân tích sản phẩm; Creator Detail
  các mục thương mại (GMV/GPM/items sold/channel split/category GMV/booking/MCN/email/CPM),
  Khán giả nhân khẩu học, Sản phẩm quảng bá, Cửa hàng hợp tác; cột/filter/sort GMV, booking,
  LIVE-ready, hình thức hợp tác trong Discover/Overview/Analytics/Compare/Shortlists/Campaigns;
  cost/GMV trong Campaign Workspace; prompt/trả lời thương mại trong Assistant và bảng
  capability/CSV export có field thương mại.
- **Giữ lại**: hồ sơ creator, follower/following/total likes/video count, hashtags, bio,
  avatar, verified; video + views/likes/comments/shares/saves; ER video/ER trung bình/trung vị/
  tổng hợp; view trung bình/trung vị; lịch sử follower + tăng trưởng 30 ngày; tần suất đăng;
  tier theo follower; khám phá/lọc/sắp xếp theo dữ liệu này; so sánh; shortlist ghi chú;
  chiến dịch (danh sách, trạng thái liên hệ, ghi chú); đồng bộ dtk local & nhập hồ sơ/snapshot.
- Backend `getCapabilities`, `exportCreatorsCsv`, `queryAssistant` đã bỏ các field thương mại/
  nhân khẩu học khỏi output; dữ liệu mock/fixture vẫn có trong DB nhưng không hiển thị.
- Thiết kế lấy lại các field này (khi cần) vẫn giữ ở
  [`19-external-data-providers.md`](19-external-data-providers.md).

## 10. Kết hợp lại các feature web bản cũ (2026-12-17)

Đã merge các tính năng của web Glowbase cũ vào CreatorPulse (giữ UI mới, chỉ dùng dữ liệu
công khai dtk crawl được):

- **Khám phá trên TikTok (dtk) + thêm KOL**: panel “Tìm trên TikTok” trong trang Khám phá gọi
  `/api/discovery/search`, hiển thị kết quả ngoài hệ thống và nút Theo dõi (`POST /api/kols`,
  watchlist 24h); nút “+ Thêm KOL” mở modal nhập handle/link/secUid, niche, tags, backfill.
- **Import CSV hàng loạt**: modal Import CSV trong trang Dữ liệu gọi `/api/kols/import` theo lô
  10, báo tiến độ imported/skipped/failed (chạy local khi dtk bật).
- **Cấu hình scoring**: khối scoring weights trong trang Dữ liệu (`GET/PUT /api/settings/scoring`).
- **Creator Detail nâng cao**: thêm tab “Phân tích nâng cao” (growth MA7/MA30, nhịp đăng 12
  tuần, độ bền view proxy, breakout 3×/10×, xu hướng hiệu suất — `/api/kols/:id/analytics`)
  và tab “Nội dung & giờ đăng” (top bài theo view/ER, hashtag, heatmap 7×24 —
  `/api/kols/:id/insights`).
- **Tín hiệu & cảnh báo**: trang `/signals` (`/api/alerts`, PATCH đã xem/xử lý) cho follower
  giảm, ER giảm, không đăng bài, video breakout, tăng trưởng.
- **Top movers**: widget trong Tổng quan (`/api/dashboard/top-movers`) theo follower/ER/median
  views, cửa sổ 7d/30d.
- **Pipeline booking**: trang `/bookings` kanban 6 trạng thái, tạo booking, kéo thả/đổi trạng
  thái, nhập kết quả views/engagement khi hoàn thành (`/api/bookings/*`). Không hiển thị giá
  quote (field không crawl được) để giữ UI dữ liệu công khai.
- **Cài đặt**: khôi phục hồ sơ thương hiệu (`GET/PUT /api/settings/brand`) + thông tin tài khoản
  bên cạnh bảng công thức chỉ số và tùy chọn trang.
