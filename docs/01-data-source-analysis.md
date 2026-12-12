# 01 — Phân tích data source: Evil0ctal/Douyin_TikTok_Download_API v5

Ngày phân tích: 2026-12-10. Nguồn: mã nguồn + tài liệu trong repo (nhánh `main`), không chỉ README.

## 1. Kết luận ngắn

**Repo đáp ứng được yêu cầu thu thập dữ liệu cho ~50 KOL/KOC**, với 3 điều kiện:

1. Chấp nhận chạy self-host trên Linux + Docker + proxy residential.
2. App tự đọc bảng `content_snapshots` trong Postgres (repo không có API đọc snapshot history).
3. Chấp nhận không có nhân khẩu học audience và không lấy lại được view/like quá khứ.

Repo **không phải** một sản phẩm quản lý KOL hoàn chỉnh. Nó là data engine. Phần CRM, scoring, dashboard, booking phải tự build.

## 2. Repo lấy được gì

### 2.1. Hồ sơ KOL

| Trường | Có | Ghi chú |
|---|:---:|---|
| `secUid` | ✅ | Khóa ổn định để watchlist |
| `uid` (numeric) | ✅ | Khóa archive/snapshot của author |
| `unique_id` (handle) | ✅ | User có thể đổi |
| Nickname, bio, avatar | ✅ | |
| Verified | ✅ | |
| Followers, following | ✅ | Snapshot theo thời gian |
| Tổng like, số video | ✅ | Snapshot theo thời gian |
| Region | ⚠️ | Có trong raw; không phải lúc nào cũng có |

### 2.2. Bài đăng

| Trường | Có | Ghi chú |
|---|:---:|---|
| `content_id` / `aweme_id` | ✅ | 19 chữ số, lưu dạng text |
| Description, title | ✅ | |
| `created_at` | ✅ | Thời gian đăng |
| Duration | ✅ | |
| Cover, web URL | ✅ | Cover URL có thể hết hạn |
| Music | ✅ | |
| Hashtags | ✅ | |
| Pinned | ⚠️ | Có trong raw/list; archive không có cột riêng |
| Availability | ✅ | live/deleted/private/unknown |

### 2.3. Metrics

`ContentStats` chuẩn hóa sẵn:

```text
play_count      -> view
digg_count      -> like
comment_count   -> comment
share_count     -> share
collect_count   -> save
```

Tất cả đều có thể NULL. Repo cố ý không ghi 0 khi platform không trả về, để tránh "phantom cliff" trong growth curve.

### 2.4. Lịch sử theo thời gian

Bảng `content_snapshots` (TimescaleDB hypertable):

```sql
ts, platform, content_type, content_id,
play_count, digg_count, comment_count, share_count, collect_count,
follower_count, raw
```

- `content_type = 'video'`: metrics của bài.
- `content_type = 'user'`: `follower_count` + `total_digg` của KOL.
- Mỗi lần parse thành công ghi 1 dòng, dedup 300 giây.
- **Không có retention policy**: dữ liệu giữ mãi; nén sau 7 ngày.
- **Không có API/console reader**: phải query Postgres trực tiếp.

### 2.5. Watchlist

- Thêm author bằng `secUid` hoặc dán link profile (console tự đọc `secUid`).
- Mỗi run lấy **20 bài mới nhất** (`count=20`). Field `pages` (1–10) được lưu nhưng **run định kỳ bỏ qua**, luôn chỉ 1 request 20 bài; muốn sâu hơn phải backfill hoặc watch từng post.
- Mỗi run một request `author_posts`; response chứa author record (followers) + stats của 20 bài.
- Interval: 15 phút / 1h / 6h / 12h / 24h; mặc định 6h; floor 900s.
- Watchlist cũng có thể watch từng post để theo dõi counter của post đó.

### 2.6. Archive + backfill

- Archive lưu trạng thái hiện tại của post/author (`archived_contents`, `archived_authors`).
- Backfill lịch sử author: tối đa **20 pages × 20 bài = 400 bài** (default 5 pages).
- Export NDJSON tối đa 50.000 dòng; API archive page tối đa 200 dòng.
- Không lấy lại được chuỗi view/like quá khứ; backfill chỉ chụp số hiện tại.

### 2.7. Comment

- Top-level comment + reply, phân trang.
- Mỗi page comment là một request riêng; không tự động theo watchlist.
- Chỉ nên lấy cho post quan trọng, không lấy toàn bộ.

## 3. Rate limit — 3 tầng

### 3.1. Tầng 1: API key (client → dtk)

| Thuộc tính | Giá trị |
|---|---|
| Default | `api.default_rate_limit_per_min = 120` |
| Per key | 1 – 100.000 req/phút |
| Tắt | Set default ≤ 0 (không khuyến nghị) |
| Khi vượt | HTTP 429 `RATE_LIMITED`, có `Retry-After` |
| Phạm vi | Theo API key, theo user session, hoặc theo IP với anonymous |

**Lý do:** bảo vệ chống abuse, để một script lỗi không rút cạn identity pool. Đây không phải giới hạn của TikTok.

**Cách tăng:** tạo key riêng cho app với `rate_limit` 600–1200/phút. Chỉ cần vậy; 50 KOL không bao giờ chạm 120/phút.

### 3.2. Tầng 2: Queue và batch

| Thuộc tính | Giá trị |
|---|---|
| Queue tối đa | `sched.queue_max = 500` |
| Batch tối đa | 50 item / request `POST /api/v1/tasks/batch` |
| Async | Data endpoint trả `202` + `task_id`; `?wait=` tối đa 30s |
| Task result | Giữ 24h (`retention.task_result_hours`) |
| Worker concurrency | 4 task/worker (code constant) |

**Lý do:** data endpoint là async vì mỗi request tiêu tốn một identity thật và có thể mất vài giây. Queue bảo vệ worker và pool.

**Cách tăng:** thêm worker replica nếu cần, nhưng throughput thực vẫn bị giới hạn bởi số identity.

### 3.3. Tầng 3: Per-identity / per-endpoint scheduler (dtk → TikTok)

Đây là tầng quan trọng nhất. Mỗi identity có token bucket riêng cho từng endpoint:

| Endpoint | Capacity (burst) | Refill | Tốc độ ổn định | Concurrency |
|---|---:|---:|---:|---:|
| `tiktok.author_posts` | 3 | 0.12 req/s | 1 req / 8.33s | 1 |
| `tiktok.content_detail` | 5 | 0.30 req/s | 1 req / 3.33s | 1 |
| `tiktok.comments` | 3 | 0.15 req/s | 1 req / 6.67s | 1 |
| `tiktok.comment_replies` | 3 | 0.15 req/s | 1 req / 6.67s | 1 |
| `tiktok.author_profile` | 4 | 0.20 req/s | 1 req / 5s | 1 |
| `tiktok.author_followers` | 3 | 0.12 req/s | 1 req / 8.33s | 1 |
| `tiktok.author_following` | 3 | 0.12 req/s | 1 req / 8.33s | 1 |

**Concurrency = 1 là thiết kế cố ý.** Một session thật không gọi song song nhiều API call. Muốn tăng throughput thì thêm identity, không tăng concurrency.

**Lý do:** tránh bị TikTok risk-control; mỗi identity phải trông giống một người dùng thật, rải request trên nhiều endpoint thay vì dồn vào một endpoint nhạy cảm.

### 3.4. Cooldown và circuit breaker

| Thuộc tính | Giá trị |
|---|---|
| Cooldown đầu tiên sau risk hit | 60s |
| Cooldown tối đa | 21.600s (6h) |
| Circuit risk threshold | 0.6 |
| Min samples để trip | 20 |
| Min identities cùng fail | 3 |
| Backoff watchlist | ×2 sau 2 lần fail, cap 8h |

**Lý do:** một identity bị chặn không nên bị hammer liên tục; một endpoint chết không nên kéo cả pool chết theo.

### 3.5. Watchlist và snapshot

| Thuộc tính | Giá trị |
|---|---|
| Watchlist interval floor | 900s (15 phút) |
| Default interval | 6h |
| Batch mỗi tick | 10 entry/phút |
| Posts mỗi run | 20 (field `pages` chỉ lưu metadata, run định kỳ luôn 1 request 20 bài) |
| Snapshot dedup | 300s |
| Backfill | tối đa 20 pages, default 5 |

**Lý do:** watchlist là "standing instruction" tiêu tốn pool mãi mãi. Floor 15 phút ngăn một author bị collect mỗi vài giây; batch 10/phút để không dồn hàng trăm entry vào cùng một phút.

### 3.6. Upstream TikTok

TikTok **không công bố quota** cho web API. Risk control dựa trên:

- IP reputation và consistency (identity phải đi cùng proxy).
- Tuổi/cookie/session của identity.
- Tần suất và pattern theo endpoint.
- Signature (`X-Bogus`, `X-Gnarly`, `X-Dynosaur`) và TLS fingerprint.
- `device_id`, User-Agent, ngôn ngữ, timezone, GeoIP.
- Hành vi bất thường: chỉ gọi một endpoint, gọi song song, đổi proxy liên tục.

Phản hồi có thể là 429, 200 rỗng, captcha, hoặc business error. dtk phân loại và cho identity cooldown.

**Không có cách "tăng rate limit của TikTok".** Chỉ có cách giảm rủi ro và tăng số identity.

## 4. Capacity math cho 50 KOL

Giả định: 1 identity, không tính cooldown; thực tế dùng 50% công suất.

| Công việc | Requests | Thời gian 1 identity | Thời gian 3 identities |
|---|---:|---:|---:|
| 50 KOL × watchlist 24h (1 request/KOL) | 50 | ~7 phút | ~2.3 phút |
| 50 KOL × 20 bài detail (nếu refresh) | 1.000 | ~56 phút | ~18.5 phút |
| 100 comment page/ngày | 100 | ~11 phút | ~3.7 phút |
| Backfill 5 pages × 50 KOL (một lần) | 250 | ~35 phút | ~11.6 phút |
| Backfill 20 pages × 50 KOL (tối đa) | 1.000 | ~2.3 giờ | ~46 phút |

**Kết luận:** 50 KOL chỉ cần **1 identity là đủ**, nhưng nên có **2–3 identity** để chịu lỗi và giảm rủi ro. Rate limit không phải bottleneck; bottleneck là anti-bot và chất lượng dữ liệu.

### 4.1. Proxy sizing

- 1 proxy residential sticky = 1 identity.
- 2 proxy + direct egress = 3 identity.
- Không dùng rotating proxy mỗi request: identity được bind với một exit; đổi exit liên tục là pattern bất thường.
- Traffic metadata: 50 request/ngày ≈ 5–15 MB/ngày ≈ 150–450 MB/tháng.
- Nếu refresh 1.000 request/ngày: có thể 2–5 GB/tháng.
- **Không tải media** để tránh tốn proxy và ổ đĩa.

### 4.2. Guest vs login

Đo trong code (2026):

| Endpoint | Guest | Login |
|---|:---:|---|
| `author_profile` | ✅ | không cần |
| `author_posts` | ✅ | không cần |
| `content_detail` | ✅ | không cần |
| `comments` | ✅ | không cần |
| `search_posts` | ❌ | **bắt buộc** |
| `search_authors` | ✅ page 1 | page 2+ cần login |

Với 50 KOL đã có danh sách, **không cần login account TikTok**. Dùng guest identity (mint tự động, thay thế nhanh) là đủ. Đây là lợi thế lớn: không rủi ro khóa account thật.

## 5. Cách tăng throughput (không phải bypass)

| Cách | Tác dụng | Ghi chú |
|---|---|---|
| Tăng `rate_limit` của API key | Bỏ giới hạn client-side | Chỉ ảnh hưởng app → dtk, không ảnh hưởng TikTok |
| Thêm proxy/identity | Tăng throughput tuyến tính | Cách đúng để scale |
| Giữ interval 24h, không cần `pages` | Giảm request | Đủ cho KOL tracking; 1 request = 20 bài |
| Không lấy comment/detail tràn lan | Giảm tải | Chỉ lấy cho post quan trọng |
| Dùng cache | Tránh request trùng | `cache.content_ttl=1800`, `author=900`, `list=300` |
| Rải lịch | Tránh burst | Watchlist batch 10/phút đã làm sẵn |
| Giám sát health, backoff | Giữ pool khỏe | Cooldown/circuit breaker có sẵn |
| Nhiều instance dtk | Scale >500 KOL | Không cần cho 50 |

**Không nên:**
- Sửa `refill_per_sec` hoặc `max_concurrency` trong code.
- Tắt cooldown/circuit breaker.
- Dùng một proxy cho nhiều identity.
- Gọi song song trên cùng identity.
- Dùng search endpoint khi chưa có login.

## 6. Gap so với yêu cầu KOL management

| Yêu cầu | dtk | Cần làm thêm |
|---|:---:|---|
| Danh sách KOL + profile | ✅ | App `kol` table |
| Bài đăng + thời gian đăng | ✅ | App `video` table |
| View/like/comment/share/save | ✅ | App daily rollup |
| Chuỗi thời gian | ✅ (DB) | **Đọc trực tiếp Postgres** |
| Xếp hạng/score | ❌ | App metrics + scoring |
| Booking pipeline | ❌ | App CRM |
| Alert | ❌ | App worker |
| Nhân khẩu học audience | ❌ | Creator Marketplace / tool trả phí |
| Lịch sử quá khứ | ❌ | Chỉ bắt đầu từ lúc tracking |
| Mapping `secUid` ↔ `uid` | ⚠️ | Resolve profile khi add KOL |
| API đọc snapshot | ❌ | App query DB hoặc viết thêm endpoint |

### 6.1. Vấn đề mapping `secUid` ↔ `uid`

- Watchlist dùng `secUid` (TikTok).
- `content_snapshots` của author dùng `content_id = uid` (numeric).
- `archived_authors` lưu `uid` numeric, `unique_id`, **không lưu `secUid`**.

App phải lưu cả 3:

```text
kol.sec_uid    -> để add/update watchlist
kol.author_uid -> để join snapshot author
kol.unique_id  -> handle để hiển thị
```

Khi add KOL, gọi `GET /api/v1/tiktok/user?url=<profile>&wait=15` để lấy `Author` gồm `uid`, `sec_uid`, `unique_id`.

## 7. Rủi ro và giảm thiểu

| Rủi ro | Mức | Giảm thiểu |
|---|---|---|
| TikTok đổi API/signature | Cao | Theo dõi release dtk; pin version; update định kỳ |
| Identity bị chặn | Trung bình | 2–3 proxy, cooldown, health monitoring |
| Watchlist fail âm thầm | Trung bình | Alert khi `consecutive_failures > 0`, sync status |
| Schema dtk đổi | Trung bình | Integration test; đọc qua view/repository; pin version |
| Mất dữ liệu snapshot | Cao | Backup Postgres nightly; không bật retention xóa |
| Vi phạm ToS | Cao | Chỉ public data; rate limit; tham vấn pháp lý |
| Proxy tốn tiền | Thấp | Không tải media; metadata only |

## 8. Kết luận

- **Đáp ứng** nhu cầu data cho 50 KOL: profile, bài đăng, thời gian, view/like/comment/share/save, lịch sử theo ngày.
- **Không đáp ứng** phần quản lý/xếp hạng/booking — phải build app.
- **Rate limit** có 3 tầng; với 50 KOL, giới hạn không đáng lo. Cần 2–3 identity và giữ interval 24h.
- **Cách tăng** đúng: thêm identity/proxy, giảm request, dùng guest; không sửa scheduler hay bypass TikTok.
- **Điều kiện tiên quyết:** chấp nhận self-host, đọc trực tiếp Postgres, và rủi ro ToS.
