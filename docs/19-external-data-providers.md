# 19 — External Data Providers: Thiết kế lấy dữ liệu thương mại & nhân khẩu học

Cập nhật: **2026-12-16**
Trạng thái: **DESIGN / chưa implement** — tài liệu nền để sau này cắm provider lấy dữ liệu thật
cho các field mà dtk không crawl được (xem [`18-creatorpulse-migration-and-dtk-capability.md`](18-creatorpulse-migration-and-dtk-capability.md)).

## 1. Mục tiêu

Bổ sung lớp **external data providers** vào CreatorPulse để lấy dữ liệu thật cho:

1. **Commerce TikTok Shop**: GMV 30d, units sold, GPM tổng/video/LIVE, primary revenue source,
   sales channel split, category GMV breakdown, commission rate, sales volume, catalogue
   sản phẩm/cửa hàng, rating, liên kết sản phẩm–video–creator, video GMV ước tính.
2. **Audience demographics**: phân bố tuổi, giới tính, quốc gia/khu vực.
3. **Booking / MCN / contact**: giá booking tham khảo, estimated post price, email công việc,
   MCN agency.
4. **Creator category/language** chính xác hơn heuristic hiện tại (nếu provider có).

### Không nằm trong phạm vi MVP của feature này

- Không thay thế dtk cho profile/video/ER/snapshot (dtk vẫn là nguồn chính).
- Không tự động ký hợp đồng/thanh toán booking.
- Không scrape bằng cookie tài khoản seller trên production/serverless; crawl có xác thực nếu
  dùng thì chạy local worker riêng (xem §4.1b) hoặc nhập tay/CSV.
- Không trộn số liệu ước tính với số liệu verified mà không gắn nhãn.

## 2. Hiện trạng & khoảng trống

Sau migration `004-creatorpulse`:

| Nhóm dữ liệu | Nguồn hiện tại | Trạng thái |
|---|---|---|
| Profile, video, views/likes/comments/shares/saves, snapshot, growth, ER | dtk local + mock beauty | **Có thật** (dtk) hoặc mock có nhãn |
| Commerce / demographics / products / stores / booking | Fixture `manual_import` (24 creator) hoặc `not_collected` | **Thiếu nguồn thật** |
| Nguồn crawl thật | 73 creator dtk (`source_platform = tiktok`) | Commerce/audience/product = null, UI hiện “Chưa thu thập” |

Các bảng đã sẵn sàng để nhận dữ liệu ngoài:
`creator_commerce`, `creator_audience`, `product`, `store`, `product_creator`,
`product_video`; metadata nguồn trên `kol` (`source_platform`, `source_id`, `data_status`).

Hạn chế của schema hiện tại cho external provider:
- Chưa có cột phân biệt **estimated vs verified**, **provider**, **raw payload**, **fetched_at**,
  **confidence**, **external id** ở cấp từng record.
- Chưa có bảng **provider sync state** và **raw ingestion snapshot** để audit/tái xử lý.
- Chưa có adapter interface/queue/rate limiter cho provider bên ngoài.
- UI chưa hiển thị badge nguồn/độ tin cậy ngoài `DataStatusText`.

## 3. Nguyên tắc dữ liệu & provenance (bắt buộc)

1. **Ba loại độ tin cậy**:
   - `verified` — first-party: official TikTok Shop Partner API (order/affiliate settlement
     của shop đã authorize), manual quote MCN có nguồn, hoặc dữ liệu nhập tay đã xác thực.
   - `estimated` — third-party analytics (Kalodata/FastMoss/TokConnect/EchoTik/Shoplus,
     HypeAuditor/Modash/CreatorDB): GMV, units, revenue, audience %, price estimate.
   - `not_collected` — chưa có nguồn; giữ null, không suy diễn từ views/likes.
2. **Không ghi đè verified bằng estimated**: nếu cùng field có cả official lẫn third-party,
   ưu tiên verified; lưu estimated riêng hoặc đánh dấu `superseded_by` (xem §5).
3. **Mọi record external phải truy vết được**: `provider`, `provider_record_id`,
   `fetched_at`, `raw` (JSONB hoặc con trỏ tới bảng raw), `is_estimated`, `is_verified`,
   `confidence` (nếu provider có score).
4. **Idempotent**: sync lại cùng provider/kỳ không tạo duplicate; upsert theo
   `(provider, external_id)` / khóa nghiệp vụ.
5. **Tiền tệ & đơn vị chuẩn**: lưu USD (như schema hiện tại) hoặc VND có cột currency rõ ràng;
   quy đổi tỷ giá ghi vào `fx_rate` + `fx_at` khi cần, không trộn lẫn.
6. **Dữ liệu cá nhân**: email/điện thoại chỉ lấy từ nguồn công khai/hợp lệ, hạn chế hiển thị;
   tuân thủ ToS provider và quy định bảo vệ dữ liệu cá nhân VN.
7. **Chi phí có kiểm soát**: quota theo provider, cache TTL, ưu tiên on-demand cho shortlist
   thay vì sync toàn bộ kho creator.

## 4. Bản đồ provider khả dụng (research 12/2026)

### 4.1. Official (verified, first-party)

| Provider / repo | Lấy được gì | Điều kiện | Ghi chú |
|---|---|---|---|
| **TikTok Shop Partner API** — [Affiliate Seller API overview](https://partner.tiktokshop.com/docv2/page/affiliate-seller-api-overview), [Creator performance](https://partner.tiktokshop.com/docv2/page/get-marketplace-creator-performance-202608), SDKs [`isaackogan/TikTok-Shop-Api-SDKs`](https://github.com/isaackogan/TikTok-Shop-Api-SDKs), sample [`tiktok/ttspc-server-sample`](https://github.com/tiktok/ttspc-server-sample) | Creator marketplace search/filter (GMV, keyword, followers), creator performance (units sold, GMV, GPM distributions, price range, collaboration), affiliate orders (attributed GMV/commission theo creator/video/LIVE), products/orders/finance của shop được authorize | Partner Center account, tạo app, seller/creator/partner OAuth; seller custom app chỉ shop mình; public app cần company certification + compliance review (có thể 3+ tuần). Local seller VN thuộc diện onboarding | Chuẩn xác nhất cho shop/campaign của brand; không phải market-wide cho mọi shop nếu chưa authorize. SDK unofficial MIT hỗ trợ TS/Python/Go/Java/... signing/OAuth/webhooks |
| **TikTok One Creator Marketplace API** — [`Get TTO Public Account Insights`](https://business-api.tiktok.com/portal/docs/get-tto-public-account-insights/v1.3), `Get Authorized TTO Creator Insights`, `Get TTO Public Media Insights` | Profile insights, median views, media insights; với creator đã authorize có first-party audience data | Approved TikTok One partners | Không mở cho brand/agency thường; không thay thế API thị trường. Display API chỉ đọc user login, không demographics; Research API chỉ academic phi thương mại |

### 4.1b. Crawl có xác thực (authenticated browser crawl) — KHẢ THI

**Đính chính quan trọng**: dữ liệu thương mại/nhân khẩu học **không crawl được ẩn danh từ web
public**, nhưng **hoàn toàn crawl được nếu có phiên đăng nhập hợp lệ** (seller/affiliate account
hoặc creator account được cấp quyền). Repo `1Milkdeliver/tiktok-shop-creator-scraper` là bằng
chứng: nó dùng cookie Affiliate Seller Center để đọc Creator Marketplace và lấy GMV, video/live
GMV, units sold, e-comm GPM, follower age/gender, bio/email/MCN.

Các nguồn crawl được khi có session:

| Nguồn authenticated | Field crawl được | Ghi chú |
|---|---|---|
| **TikTok Shop Affiliate Seller Center / Creator Marketplace** | Creator GMV (total/video/LIVE), GMV range, units sold, e-comm GPM/live GPM, avg/median views, engagement, follower age/gender/PPS, category, bio/email/MCN (tùy quyền/region) | Cần tài khoản seller/affiliate VN; region + permission quyết định field nào có; có thể bắt XHR JSON bằng Playwright/Chrome CDP hoặc export UI |
| **Seller Center shop của brand** | Products, orders, affiliate orders, commission, attribution creator/video/LIVE, doanh thu shop | Chính xác cho shop mình; nên ưu tiên Official API nếu đã có app |
| **TikTok Studio của creator đã authorize** | Audience demographics (age/gender/country), follower/viewer analytics | Chỉ với creator cấp quyền/tài khoản agency-MCN; có thể export CSV |
| **TikTok Shop public product pages** (có browser + proxy/captcha handling) | Giá, SKU/stock, rating, review, `sold_count` lifetime, shop rating/followers | Không có GMV/commission/demographics; dễ bị Security Check nếu không có profile/browser phù hợp |
| **Affiliate product link (VN)** | Giá, shop, hoa hồng, commission rate, affiliate info của sản phẩm VN | Qua API unofficial hoặc session affiliate; không có GMV/audience |

**Cách triển khai nếu chọn hướng crawl có xác thực**:

- Chạy **worker local** (Playwright/Chromium hoặc browser-rpc giống dtk), **không deploy lên
  Vercel**; cookie/session lưu mã hoá ngoài repo, không commit/log.
- Import cookie session của tài khoản seller/affiliate (hoặc creator account được phép) vào
  browser profile; ưu tiên **1 account + 1 profile**, rate limit chậm, không chạy song song ồ ạt.
- Bắt request XHR/JSON của các trang Creator Marketplace / Affiliate / Studio thay vì parse HTML;
  hoặc dùng export CSV từ UI rồi import.
- Chuẩn hoá kết quả về `NormalizedCommerceSnapshot` / `NormalizedAudienceSnapshot`; ghi
  `provider='affiliate_crawl'`, `is_estimated` theo ngữ cảnh (dữ liệu seller center thường là
  first-party/estimated tuỳ field), `is_verified=false` cho đến khi đối chiếu official API;
  lưu raw payload + `fetched_at`.
- Map creator theo `username`/handle; nếu chưa có trong `kol` thì tạo `manual_import`/chờ resolve.
- **Rủi ro**: vi phạm ToS TikTok nếu tự động hoá tài khoản seller; có thể bị captcha/khóa account;
  field thay đổi theo region/permission; dữ liệu GMV trên marketplace có thể là số ước tính của
  TikTok. Dùng tài khoản phụ/phạm vi nội bộ, có thể dừng ngay, không dùng làm settlement.
- Repo tham khảo endpoint/flow: `1Milkdeliver/tiktok-shop-creator-scraper` (GPL-3.0) — chỉ đọc
  tham khảo hoặc chạy desktop xuất CSV, không nhúng code GPL vào backend production.

> Vì vậy có 2 hướng hợp lệ: **crawl có xác thực (local worker + cookie)** để lấy dữ liệu thật
> nhanh/tiết kiệm, hoặc **API trả phí/official** để ổn định, có điều khoản thương mại và ít rủi ro
> khóa tài khoản. Docs này ưu tiên API cho production, nhưng hướng crawl authenticated là phương
> án fallback/pilot hoàn toàn khả thi.

### 4.2. Open-source / tham khảo (không khuyến nghị production tự động)

| Repo | Lấy được gì | Hạn chế / rủi ro |
|---|---|---|
| [`1Milkdeliver/tiktok-shop-creator-scraper`](https://github.com/1Milkdeliver/tiktok-shop-creator-scraper) | Gần đủ nhất: total GMV, GMV range, video GMV, live GMV, units sold, e-comm GPM, live GPM, avg/median views, tuổi/giới tính follower, PPS, bio/email/MCN, multi-region (US/UK/SEA/LATAM), export CSV/Excel | GPL-3.0 desktop Windows; cần cookie tài khoản TikTok Shop Affiliate seller; field coverage phụ thuộc permission/region (repo mới test chi tiết Malaysia); rủi ro ToS/khoá account. **Chỉ dùng tham khảo/nghiên cứu nội bộ, không nhúng production** |
| [`bcat95/shopee-aff` — tiktok-product-api.md](https://github.com/bcat95/shopee-aff/blob/main/docs/tiktok-product-api.md) | Sản phẩm VN qua link `shop.tiktok.com/vn/pdp/...`/`vt.tiktok.com`: tên, shop, giá VNĐ, tồn kho, hoa hồng, commission rate, affiliate info | Gọi API unofficial `data.addlivetag.com` (API key từ 01/10/2026), server bên thứ 3 giữ session, chỉ product/commission; không GMV/audience; tuyên bố học tập/nội bộ phi thương mại |
| [`omkarcloud/tiktok-shop-scraper`](https://github.com/omkarcloud/tiktok-shop-scraper) (MIT) | Product/SKU/stock/rating/review/sold_count/shop best sellers | **Chỉ US**; không GMV/commission/audience |
| [`2scraper/tiktok-shop-scraper`](https://github.com/2scraper/tiktok-shop-scraper), [`PRO100CHOK/...`](https://github.com/PRO100CHOK/tiktok-shop-product-scraper-python), [`HasData/tiktok-shop-mcp`](https://github.com/HasData/tiktok-shop-mcp), [`get-scrapier/TikTok-Shop-Scraper`](https://github.com/get-scrapier/TikTok-Shop-Scraper) | Price/sold/rating/shop stats | Captcha/Security Check (2scraper cần 2Captcha Scraping Browser + warmed profile); không có GMV/audience |
| [`scrape-badger/tiktok-scraper`](https://github.com/scrape-badger/tiktok-scraper) | API (không phải dataset mở) sản phẩm shop ở nhiều market có VN/SEA | Dịch vụ trả phí/API wrapper; chỉ product/shop |

### 4.3. Paid market intelligence APIs (estimated, toàn thị trường)

| Provider | Markets / phạm vi | Field chính | Giá tham khảo 12/2026 |
|---|---|---|---|
| **Kalodata API** — [OpenAPI docs](https://kalodata.com/openapi/v1/api-docs), [guide](https://kalodata.com/blog/kalodata/how-to-access-tiktok-shop-api-in-2026) | 15 markets có **Việt Nam** (theo tài liệu); 6 module Category/Shop/Creator/Product/Video/Livestream; ranking + detail; API key | GMV, units, product/category/shop/creator/video/LIVE analytics, growth | API key qua Open Center; credit theo call (detail/rank), Enterprise báo giá riêng |
| **TokConnect** — [TikTok Shop API](https://tokconnect.com/guides/tiktok-shop-api), [API docs](https://tokconnect.com/docs/api/products) | 17 markets có **VN**; REST + MCP + OpenAPI; 141 endpoints; no TikTok approval | Top/detail products, shops, creators, videos, LIVE; revenue/units, split video/LIVE/shop, growth 7–365d, commission, creator_count, price/rating | API key; rate limit 120–300 req/min tùy plan; báo giá trên trang pricing/API key |
| **FastMoss Developer API** — [overview](https://developers.fastmoss.com/api/overview), [pricing](https://developers.fastmoss.com/api/pricing) | 20 markets, 620M+ products / 380M+ creators, 1.500+ days history; 45+ REST endpoints | Products, creators, shops, videos & LIVE, category GMV, sales trend | Từ ~$0.01/call; plan thấp từ ~$16/tháng (500 credits) theo snippet pricing; pagesize>10 tốn quota tuyến tính; không charge kết quả rỗng |
| **EchoTik API** — [API service](https://echotik.live/api-service), [docs](https://opendocs.echotik.live/en/9652155m0) | Products/creators/videos/live/market; 100 free test requests | Sales, pricing, reviews, shop ranking, market trend | Entry ~$139/tháng cho 100.000 requests; có plan nhỏ hơn qua RapidAPI; monthly only |
| **Shoplus OpenAPI** — [openapi.shoplus.net/doc](https://openapi.shoplus.net/doc) | Products/shops/influencers/videos; hourly data | Product/shop/creator sales analytics | Liên hệ/trang bán hàng |

### 4.4. Paid demographics / contact / price APIs

| Provider | Field chính | Giá / ràng buộc |
|---|---|---|
| **HypeAuditor TikTok API** — [TikTok API](https://hypeauditor.com/api-integration/tiktok-api) | Audience age/gender/country/language, AQS & fraud score, 40+ metrics, est. post price & EMV, business emails nơi có; 102M+ public accounts; 100 req/min; report refresh ~weekly/12 tháng | API credits tách khỏi plan; plan Basic từ ~$299/tháng billed annually, API access từ ~$200/tháng (một số nguồn; cần báo giá sales). Có test key sandbox |
| **Modash API** — [coverage](https://modash.io/influencer-marketing-api/coverage) | 291M TikTok profiles; audience age/gender/location/language, credibility/fake followers, contacts, brand collab history; Discovery API + Raw API | Discovery API từ ~$16.200/năm, Raw API từ ~$10.000/năm; platform $299/tháng tách biệt |
| **CreatorDB API** — [docs](https://docs.creatordb.app/api-reference/tiktok/get-tiktok-audience-demographics) | Audience demographics endpoint: country, gender ratio, age breakdown, avg age (theo docs search) | Cần kiểm tra coverage VN & báo giá trực tiếp |
| **Influencers.Club** — [official vs third-party](https://influencers.club/blog/tiktok-api-for-creator-data/) | 363M+ TikTok profiles, audience data, contact info (theo blog) | Cần sales quote/trial |
| **Social Fetch** — [demographics guide](https://socialfetch.dev/guides/how-to-get-tiktok-audience-demographics) | Chỉ country rows (30 credits), **không age/gender**, methodology/uncertainty không rõ | Rẻ nhưng **không đủ** cho schema demographics hiện tại |

## 5. Kiến trúc đề xuất

```text
apps/api/src/
├── application/
│   ├── ports/
│   │   ├── commerce-provider.ts      # interface adapter commerce (official + paid)
│   │   ├── audience-provider.ts      # interface adapter audience/contact/price
│   │   └── raw-data-store.ts         # lưu raw payload + sync state
│   └── services/
│       └── provider-sync.service.ts  # orchestrate sync, quota, upsert, provenance
├── infrastructure/
│   └── providers/
│       ├── http/                     # fetch client có retry/timeout/rate-limit
│       ├── official-tiktok-shop/     # Partner API adapter (HMAC/OAuth)
│       ├── tokconnect/               # hoặc kalodata/fastmoss adapter
│       ├── hypeauditor/              # hoặc modash adapter
│       └── registry.ts               # chọn provider theo env + capability
└── interface/http/
    └── data-providers.controller.ts  # admin endpoints
```

### 5.1. Ports (TypeScript draft)

```ts
export type ProviderKind = 'official_tiktok_shop' | 'tokconnect' | 'kalodata'
  | 'fastmoss' | 'echotik' | 'hypeauditor' | 'modash' | 'creatordb';

export interface ProviderContext {
  region: string;             // 'VN'
  windowDays: number;         // default 30
  requestedBy: string;        // actor id
}

export interface NormalizedCommerceSnapshot {
  provider: ProviderKind;
  externalCreatorId: string;
  username?: string;
  gmv30dUsd: number | null;
  itemsSold30d: number | null;
  overallGpmUsd: number | null;
  videoGpmUsd: number | null;
  liveGpmUsd: number | null;
  primaryRevenueSource: 'video' | 'live' | 'showcase' | 'mixed' | null;
  salesChannelSplit: { videoPct: number; livePct: number; showcasePct: number } | null;
  categoryGmvBreakdown: Array<{ category: string; gmvUsd: number; sharePct: number }> | null;
  averageViews?: number | null;
  engagementRate?: number | null;
  raw: unknown;
  fetchedAt: string;
}

export interface NormalizedAudienceSnapshot {
  provider: ProviderKind;
  externalCreatorId: string;
  username?: string;
  ageDistribution: Array<{ bracket: string; pct: number }> | null;
  genderDistribution: Array<{ label: string; pct: number }> | null;
  geoDistribution: Array<{ country: string; code: string; pct: number }> | null;
  estimatedPostPriceUsd?: number | null;
  contactEmail?: string | null;
  mcnAgency?: string | null;
  raw: unknown;
  fetchedAt: string;
}

export interface NormalizedProductSnapshot {
  provider: ProviderKind;
  externalProductId: string;
  name: string;
  imageUrl: string | null;
  category: string;
  priceUsd: number;
  salesVolume30d: number | null;
  commissionRatePct: number | null;
  storeExternalId: string;
  brandName: string;
  storeName: string;
  storeRating?: number | null;
  associatedCreatorUsernames?: string[];
  associatedVideoExternalIds?: string[];
  raw: unknown;
  fetchedAt: string;
}

export interface CommerceProvider {
  readonly kind: ProviderKind;
  readonly mode: 'verified' | 'estimated';
  health(): Promise<{ ok: boolean; detail?: string }>;
  searchCreators?(query: { keyword?: string; region: string; limit: number }): Promise<NormalizedCommerceSnapshot[]>;
  fetchCreatorPerformance(externalCreatorId: string, ctx: ProviderContext): Promise<NormalizedCommerceSnapshot | null>;
  fetchCreatorProducts?(externalCreatorId: string, ctx: ProviderContext): Promise<NormalizedProductSnapshot[]>;
  fetchTopProducts?(ctx: ProviderContext & { category?: string; limit: number }): Promise<NormalizedProductSnapshot[]>;
}

export interface AudienceProvider {
  readonly kind: ProviderKind;
  fetchDemographics(input: { username: string; region?: string }): Promise<NormalizedAudienceSnapshot | null>;
  health(): Promise<{ ok: boolean; detail?: string }>;
}
```

### 5.2. Migration dự kiến `005-external-providers`

Chưa tạo migration ngay; khi implement cần:

```sql
-- Provenance từng record thay vì chỉ 1 dòng kol
ALTER TABLE creator_commerce ADD COLUMN IF NOT EXISTS provider text;
ALTER TABLE creator_commerce ADD COLUMN IF NOT EXISTS provider_record_id text;
ALTER TABLE creator_commerce ADD COLUMN IF NOT EXISTS is_estimated boolean NOT NULL DEFAULT false;
ALTER TABLE creator_commerce ADD COLUMN IF NOT EXISTS is_verified boolean NOT NULL DEFAULT false;
ALTER TABLE creator_commerce ADD COLUMN IF NOT EXISTS confidence numeric(5,2);
ALTER TABLE creator_commerce ADD COLUMN IF NOT EXISTS fx_rate numeric(14,4);
ALTER TABLE creator_commerce ADD COLUMN IF NOT EXISTS fx_at timestamptz;
ALTER TABLE creator_commerce ADD COLUMN IF NOT EXISTS raw jsonb;
ALTER TABLE creator_commerce ADD COLUMN IF NOT EXISTS fetched_at timestamptz;

ALTER TABLE creator_audience ADD COLUMN IF NOT EXISTS provider text;
ALTER TABLE creator_audience ADD COLUMN IF NOT EXISTS is_estimated boolean NOT NULL DEFAULT false;
ALTER TABLE creator_audience ADD COLUMN IF NOT EXISTS is_verified boolean NOT NULL DEFAULT false;
ALTER TABLE creator_audience ADD COLUMN IF NOT EXISTS raw jsonb;
ALTER TABLE creator_audience ADD COLUMN IF NOT EXISTS fetched_at timestamptz;

ALTER TABLE product ADD COLUMN IF NOT EXISTS provider text;
ALTER TABLE product ADD COLUMN IF NOT EXISTS external_product_id text;
ALTER TABLE product ADD COLUMN IF NOT EXISTS is_estimated boolean NOT NULL DEFAULT false;
ALTER TABLE product ADD COLUMN IF NOT EXISTS raw jsonb;
ALTER TABLE product ADD COLUMN IF NOT EXISTS fetched_at timestamptz;

ALTER TABLE store ADD COLUMN IF NOT EXISTS provider text;
ALTER TABLE store ADD COLUMN IF NOT EXISTS external_store_id text;
ALTER TABLE store ADD COLUMN IF NOT EXISTS is_estimated boolean NOT NULL DEFAULT false;
ALTER TABLE store ADD COLUMN IF NOT EXISTS raw jsonb;
ALTER TABLE store ADD COLUMN IF NOT EXISTS fetched_at timestamptz;

CREATE TABLE IF NOT EXISTS provider_connection (
  provider text PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('commerce','audience')),
  mode text NOT NULL CHECK (mode IN ('verified','estimated')),
  enabled boolean NOT NULL DEFAULT false,
  config jsonb NOT NULL DEFAULT '{}',
  last_ok_at timestamptz,
  last_error text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS provider_sync_run (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL,
  job text NOT NULL,
  status text NOT NULL DEFAULT 'running' CHECK (status IN ('running','ok','failed','partial')),
  params jsonb NOT NULL DEFAULT '{}',
  records_processed integer NOT NULL DEFAULT 0,
  records_upserted integer NOT NULL DEFAULT 0,
  credits_used numeric(12,2),
  error text,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);

CREATE TABLE IF NOT EXISTS provider_raw_payload (
  id bigserial PRIMARY KEY,
  provider text NOT NULL,
  entity text NOT NULL,
  provider_record_id text NOT NULL,
  payload jsonb NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, entity, provider_record_id, fetched_at)
);

-- Nếu cần lưu nhiều nguồn cho cùng kol (official + estimated song song):
-- tạo bảng snapshot lịch sử thay vì PK kol_id; hoặc giữ bảng hiện tại là "best source"
-- và lưu lịch sử đầy đủ ở provider_raw_payload.
```

> Khuyến nghị khi implement: giữ `creator_commerce`/`creator_audience` là bản **hiện hành tốt
> nhất** (verified > estimated), còn lịch sử/đa nguồn nằm ở `provider_raw_payload` + bảng
> snapshot lịch sử nếu cần so sánh độ chính xác provider.

## 6. Luồng đồng bộ & API dự kiến

### 6.1. Jobs

| Job | Nguồn | Tần suất đề xuất | Ghi chú |
|---|---|---|---|
| `commerce.market-sync` | TokConnect/Kalodata/FastMoss/EchoTik | 1–7 ngày/lần tùy gói | Sync creator/product/store đang shortlist hoặc top thị trường; cache TTL |
| `commerce.official-orders` | TikTok Shop Affiliate Seller API | 15–60 phút (webhook/order) | Chỉ shop đã authorize; verified GMV/commission/attribution |
| `audience.on-demand` | HypeAuditor/Modash/CreatorDB | Khi thêm creator vào shortlist / bấm “Làm giàu dữ liệu” | Tiết kiệm credit; TTL 7–30 ngày; không sync toàn bộ |
| `catalog.sync` | Provider commerce | 1 ngày/lần | Product/store/product_creator/product_video |
| `providers.health` | tất cả | mỗi giờ | Cập nhật `provider_connection` |

### 6.2. Admin API (draft)

```text
GET  /api/data/providers                  # trạng thái connection, mode, quota, last run
POST /api/data/providers/:provider/sync   # { job, region, creatorIds?, limit? } (admin/analyst)
POST /api/creators/:id/enrich             # on-demand audience/commerce cho 1 creator
GET  /api/data/provider-runs?limit=20     # lịch sử provider_sync_run
GET  /api/creators/:id/provenance         # nguồn từng cụm field: dtk | official | estimated | manual
```

- Endpoint nội bộ mới phải qua auth JWT hiện có; mutation cần `@Roles('admin','analyst')`.
- Nên chạy sync qua queue/cron local (như dtk) hoặc Vercel Cron; trên serverless không chạy
  cron dài trong request.
- UI Data Management thêm panel provider: trạng thái, mode verified/estimated, last sync,
  nút sync, cảnh báo thiếu API key.
- Creator Detail / Discover thêm badge nguồn dữ liệu cho commerce/audience (ví dụ
  `Verified · TikTok Shop API`, `Estimated · TokConnect`, `Manual import`).

## 7. Chiến lược chọn provider theo giai đoạn

### Giai đoạn 0 — Research/pilot (chi phí thấp)
- Liên hệ/đăng ký trial: EchoTik 100 requests free, FastMoss/TokConnect/Kalodata trial,
  HypeAuditor test key, Modash trial credits.
- Chọn 10–20 creator beauty VN + 10–20 sản phẩm beauty VN đã có trong CSV/fixture.
- Đối chiếu:
  - Commerce: GMV/units/GPM với dữ liệu shop affiliate/manual (nếu có) và kiểm tra tính nhất
    quán giữa 2 provider.
  - Audience: so sánh age/gender/geo với creator consent/TikTok Studio (nếu có) hoặc kiểm tra
    độ ổn định giữa 2 lần fetch.
  - Coverage: % creator tìm thấy, % field non-null, độ trễ cập nhật, lỗi rate-limit.
- Tiêu chí chọn: coverage VN > 80% danh sách beauty, field non-null đủ 4 nhóm,
  chi phí/creator hợp lý, API ổn định, điều khoản cho phép dùng thương mại.

### Giai đoạn 1 — Commerce market provider (ưu tiên)
- Đề xuất shortlist: **TokConnect** (VN rõ ràng, REST+MCP, commission/creator count, pricing
  API key dễ) hoặc **Kalodata/FastMoss** (coverage/history lớn, cần xác nhận plan VN).
- **Phương án thay thế/tiết kiệm**: authenticated crawl Affiliate Seller Center/Creator
  Marketplace bằng worker local + cookie seller (Playwright/browser-rpc), bắt XHR JSON;
  map vào cùng bảng với `provider='affiliate_crawl'`, `is_verified=false` cho tới khi đối chiếu
  official; tuân thủ rate limit và không đưa cookie lên serverless/Vercel.
- Adapter `TokConnectCommerceProvider`/`KalodataCommerceProvider` chuẩn hóa về
  `NormalizedCommerceSnapshot` + `NormalizedProductSnapshot`.
- Sync vào `creator_commerce` (`is_estimated=true`, `is_verified=false`, `provider=...`),
  `product`, `store`, `product_creator`, `product_video`.
- UI hiển thị badge Estimated; không ghi đè dữ liệu verified/manual.

### Giai đoạn 2 — Official shop verification
- Nếu brand có TikTok Shop seller VN: đăng ký Partner Center, tạo custom app (own shop) hoặc
  public app nếu làm agency/TSP; dùng SDK `isaackogan/TikTok-Shop-Api-SDKs` hoặc official SDK.
- Sync `affiliate orders` + `marketplace creator performance` + products/orders/finance:
  ghi `is_verified=true`, `mode=verified`, `provider=official_tiktok_shop`.
- Đây là nguồn chính xác cho báo cáo campaign/commission/attribution; third-party estimate
  chỉ dùng cho phần thị trường ngoài shop.

### Giai đoạn 3 — Audience demographics on-demand
- Tích hợp **HypeAuditor** (khuyến nghị nếu cần fraud/AQS + price/contact) hoặc **Modash**
  (nếu cần database rộng/lookalike) hoặc **CreatorDB/Influencers.Club** (nếu ngân sách thấp).
- Chỉ fetch khi creator vào shortlist / bấm enrich / thuộc top campaign; TTL cache 7–30 ngày.
- Lưu `creator_audience` (`is_estimated=true`, `is_verified=false`), contact email/MCN vào
  `kol.contact_email`/`kol.mcn_agency` chỉ khi có nguồn hợp lệ; ghi raw.

### Giai đoạn 4 — Booking price & MCN
- Giữ `referenceBookingRateUsd` là manual/verified; thêm trường estimate riêng
  (ví dụ `estimated_post_price_usd`, `price_source='hypeauditor'`, `price_verified=false`).
- MCN/email: ưu tiên nhập tay/verified; bổ sung từ affiliate marketplace/partner provider nếu
  có quyền; không tự coi là verified nếu lấy từ scrape.

## 8. Cấu hình env dự kiến (chưa bật)

```env
# Commerce
COMMERCE_PROVIDER=tokconnect            # none | tokconnect | kalodata | fastmoss | echotik | official_tiktok_shop
TOKCONNECT_API_KEY=
KALODATA_API_KEY=
FASTMOSS_API_KEY=
ECHOTIK_API_KEY=
COMMERCE_SYNC_INTERVAL_MINUTES=1440
COMMERCE_DEFAULT_REGION=VN

# Official TikTok Shop (khi có shop authorize)
TIKTOK_SHOP_APP_KEY=
TIKTOK_SHOP_APP_SECRET=
TIKTOK_SHOP_ACCESS_TOKEN=
TIKTOK_SHOP_SHOP_CIPHER=
TIKTOK_SHOP_REGION=VN

# Audience
AUDIENCE_PROVIDER=hypeauditor           # none | hypeauditor | modash | creatordb
HYPEAUDITOR_CLIENT_ID=
HYPEAUDITOR_API_TOKEN=
MODASH_API_KEY=
AUDIENCE_CACHE_DAYS=14
AUDIENCE_MAX_CREDITS_PER_DAY=100
```

- Không commit key; thêm biến rỗng vào `.env.example`.
- Trong code mới dùng optional env (Zod `.optional()`), thiếu key → provider `disabled`,
  `/api/data/providers` báo rõ, không làm lỗi app hiện tại.

## 9. Map field provider → UI hiện tại

| Field UI | Nguồn giai đoạn 1/2/3 | Cờ hiển thị |
|---|---|---|
| `commerce.gmv30dUsd`, `itemsSold30d`, `overallGpmUsd`, `videoGpmUsd`, `liveGpmUsd`, `primaryRevenueSource`, `salesChannelSplit`, `categoryGmvBreakdown` | Commerce provider (official hoặc third-party) | `Verified` hoặc `Estimated · <provider>` |
| `commerce.referenceBookingRateUsd` | Manual/MCN verified; HypeAuditor/Modash estimate lưu field riêng | `Verified` / `Estimated` |
| `audience.ageDistribution`, `genderDistribution`, `geoDistribution` | Audience provider | `Estimated · <provider>` (hoặc verified nếu creator authorize first-party) |
| `product.*`, `store.*`, `product_creator`, `product_video` | Commerce/catalog provider | `Estimated · <provider>` |
| `video.isShopVideo`, `estimatedVideoGmvUsd`, `associatedProductIds` | Official/creator marketplace hoặc third-party product-video mapping | `Estimated`/`Verified` tùy nguồn |
| `computed.estimatedCpmUsd`, `liveReady`, `collaborationFormat` | Tính từ commerce/booking hiện có (null nếu thiếu) | Giữ nguyên logic |
| `provenance.status` / coverage | Tổng hợp từ nhiều nguồn; Data Capabilities hiển thị tỷ lệ verified/estimated | Cập nhật audit |

## 10. Acceptance criteria (khi implement)

- [ ] Migration `005-external-providers` + schema Kysely + rollback/backup; chạy local + Neon.
- [ ] `CommerceProvider` & `AudienceProvider` interfaces + registry chọn theo env; provider
      `none` mặc định không làm thay đổi dữ liệu hiện tại.
- [ ] Adapter đầu tiên (chọn 1 commerce + 1 audience sau pilot) có unit test với fixture JSON
      (không gọi mạng thật trong test), retry/timeout/rate-limit, mapping tiền tệ/đơn vị.
- [ ] Sync idempotent: chạy lại không duplicate product/store/product_creator/product_video;
      upsert `creator_commerce`/`creator_audience`; lưu raw payload + provider_sync_run.
- [ ] Không ghi đè manual/verified bằng estimated; `DataStatusText`/UI hiển thị nguồn và cờ
      estimated/verified ở Creator Detail, Discover, Products/Stores, Data Management.
- [ ] Admin API + nút sync trong Data Management; lỗi provider hiển thị rõ, không crash page.
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass; test API local với key thật hoặc
      mock transport; cập nhật `docs/18`/README/HANDOFF khi bật provider.
- [ ] Có hướng dẫn vận hành: xoay key, quota/cost alert, tắt provider, xoá dữ liệu estimated
      khi hết hạn phép dùng.

## 11. Rủi ro & lưu ý pháp lý

| Rủi ro | Giảm thiểu |
|---|---|
| Third-party estimate sai lệch (GMV/units/audience) | Luôn gắn `estimated=true`, hiển thị nguồn; đối chiếu official/manual; không dùng cho settlement |
| Vi phạm ToS khi scrape cookie | Không dùng cookie scraper trong production; ưu tiên API trả phí/official; nếu dùng repo 1Milkdeliver chỉ coi là công cụ nghiên cứu nội bộ, xuất CSV nhập tay |
| Lộ API key/credential | Env secret, không log raw header, rotate định kỳ |
| Vượt ngân sách credit | Quota ngày/tháng, on-demand cho shortlist, cache TTL, dashboard provider_sync_run |
| Dữ liệu cá nhân (email/điện thoại) | Chỉ lưu khi cần liên hệ công việc, hạn chế hiển thị, có chính sách xoá theo yêu cầu |
| Provider đổi API/ngừng dịch vụ | Adapter tách biệt; giữ raw payload; dễ thay provider; feature flag tắt nhanh |
| Không có shop TikTok Shop để authorize official API | Vẫn dùng third-party commerce API (estimated) + manual verified quote; official bổ sung sau |

## 12. Tài liệu tham khảo

- Official TikTok Shop Partner: [Affiliate Seller API overview](https://partner.tiktokshop.com/docv2/page/affiliate-seller-api-overview) · [Creator performance](https://partner.tiktokshop.com/docv2/page/get-marketplace-creator-performance-202608) · [Seller developer onboarding](https://partner.tiktokshop.com/docv2/page/seller-developer-onboarding-onepager)
- Official SDK/sample: [isaackogan/TikTok-Shop-Api-SDKs](https://github.com/isaackogan/TikTok-Shop-Api-SDKs) · [tiktok/ttspc-server-sample](https://github.com/tiktok/ttspc-server-sample) · [carlitose/tiktok-shop](https://github.com/carlitose/tiktok-shop)
- TikTok One Creator Marketplace: [TTO Public Account Insights](https://business-api.tiktok.com/portal/docs/get-tto-public-account-insights/v1.3) · [Authorized TTO Creator Insights](https://business-api.tiktok.com/portal/docs/get-authorized-tto-creator-insights/v1.3)
- Open-source tham khảo: [1Milkdeliver/tiktok-shop-creator-scraper](https://github.com/1Milkdeliver/tiktok-shop-creator-scraper) · [bcat95/shopee-aff TikTok product API](https://github.com/bcat95/shopee-aff/blob/main/docs/tiktok-product-api.md) · [omkarcloud/tiktok-shop-scraper](https://github.com/omkarcloud/tiktok-shop-scraper) · [2scraper/tiktok-shop-scraper](https://github.com/2scraper/tiktok-shop-scraper)
- Commerce APIs: [TokConnect](https://tokconnect.com/guides/tiktok-shop-api) · [Kalodata](https://kalodata.com/blog/kalodata/how-to-access-tiktok-shop-api-in-2026) · [FastMoss](https://developers.fastmoss.com/api/overview) · [EchoTik](https://opendocs.echotik.live/en/9652155m0) · [Shoplus](https://openapi.shoplus.net/doc)
- Audience APIs: [HypeAuditor TikTok API](https://hypeauditor.com/api-integration/tiktok-api) · [Modash coverage](https://modash.io/influencer-marketing-api/coverage) · [CreatorDB demographics](https://docs.creatordb.app/api-reference/tiktok/get-tiktok-audience-demographics) · [Social Fetch caveat](https://socialfetch.dev/guides/how-to-get-tiktok-audience-demographics)
