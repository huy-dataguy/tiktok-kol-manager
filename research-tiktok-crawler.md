# Nghiên cứu repo GitHub lấy dữ liệu TikTok

> Bộ specs và implementation đã được tạo trong [`docs/`](docs/README.md) và [`README.md`](README.md).

Ngày kiểm tra: **2026-12-10**. Số star lấy trực tiếp từ GitHub API, chỉ mang tính tham khảo tại thời điểm này.

## 1. Chọn nhanh theo nhu cầu

| Nhu cầu | Lựa chọn nên thử trước | Lý do |
|---|---|---|
| Tự host 1 API lấy gần đủ loại dữ liệu TikTok | **Evil0ctal/Douyin_TikTok_Download_API** | REST API + MCP + Docker + PostgreSQL, không cần tự viết signature |
| Python, cần object linh hoạt để phân tích | **davidteather/TikTok-Api** | Wrapper phổ biến nhất, API rõ ràng, cập nhật liên tục |
| Tải hàng loạt video + metadata ra CSV/Excel/SQLite | **JoeanAmier/TikTokDownloader (DouK)** | Tải theo account, incremental, có Web UI |
| Chỉ cần tải video/ảnh | **yt-dlp** | Ổn định nhất, ít bị chặn, không cần code nhiều |
| Dữ liệu livestream (comment, gift, viewer) | **TikTok-Live-Connector** (Node) hoặc **TikTokLive** (Python) | Chuyên live, realtime |
| Nghiên cứu học thuật hợp pháp | **TikTok Research API** | Đường chính thức, miễn phí, cần apply |
| Cần scale lớn, không muốn maintain | **TikAPI / EnsembleData / ScrapeCreators / Apify** | Trả phí, có SLA, nhưng vẫn có rủi ro ToS |

---

## 2. Bảng tổng hợp các repo đáng chú ý

| Repo | Stars | Ngôn ngữ | Cập nhật | License | Lấy được gì |
|---|---:|---|---|---|---|
| [Evil0ctal/Douyin_TikTok_Download_API](https://github.com/Evil0ctal/Douyin_TikTok_Download_API) | 21.8k | Python | 2026-12-06 (v5.2.0) | Apache-2.0 | Post, profile, danh sách post, liked, mix, comment/reply, follower/following, sound, hashtag, search, live room, tải video không watermark |
| [JoeanAmier/TikTokDownloader](https://github.com/JoeanAmier/TikTokDownloader) | 18.0k | Python + Web UI | 2026-09-13 (v5.8) | GPL-3.0 | Tải hàng loạt video/ảnh, metadata, comment, live push URL; lưu CSV/XLSX/SQLite |
| [davidteather/TikTok-Api](https://github.com/davidteather/TikTok-Api) | 6.8k | Python | 2026-11-28 (v7.3.6) | MIT | Trending, user, video, hashtag, sound, comment; trả object + raw dict |
| [drawrowfly/tiktok-scraper](https://github.com/drawrowfly/tiktok-scraper) | 5.3k | TypeScript | 2023-05 (dừng) | Không rõ | Metadata + tải video; **không nên dùng mới** vì đã cũ |
| [zerodytrash/TikTok-Live-Connector](https://github.com/zerodytrash/TikTok-Live-Connector) | 2.4k | TypeScript | 2026-11-11 | AGPL-3.0 | Event livestream realtime: comment, gift, like, viewer |
| [isaackogan/TikTokLive](https://github.com/isaackogan/TikTokLive) | 1.7k | Python | 2026-10-20 | AGPL-3.0 | Tương tự bản Node nhưng cho Python |
| [ihmily/DouyinLiveRecorder](https://github.com/ihmily/DouyinLiveRecorder) | 11.4k | Python | 2026-04 | MIT | Ghi lại livestream 40+ nền tảng, có TikTok |
| [Michele0303/tiktok-live-recorder](https://github.com/Michele0303/tiktok-live-recorder) | 949 | Python | 2026-12-09 | MIT | Ghi livestream TikTok, theo dõi tự động |
| [makiisthenes/TiktokAutoUploader](https://github.com/makiisthenes/TiktokAutoUploader) | 1.25k | Python | 2026-12-08 | AGPL-3.0 | Upload video lên TikTok bằng request, không Selenium |
| [wkaisertexas/tiktok-uploader](https://github.com/wkaisertexas/tiktok-uploader) | 789 | Python | 2026-02-12 | MIT | Upload/schedule video qua browser automation |
| [MEOMcGill/pytok](https://github.com/MEOMcGill/pytok) | 182 | Python | 2026-11-05 | PolyForm Noncommercial | Bản fork dùng Camoufox, cần account pool, chống captcha |
| [Russell-Newton/TikTokPy](https://github.com/Russell-Newton/TikTokPy) | 238 | Python | 2024-07 (chậm) | MIT | Lấy video/user đơn giản bằng Playwright |
| [TikHub/TikHub-API-Python-SDK](https://github.com/TikHub/TikHub-API-Python-SDK) | 962 | Python | 2026-10-03 | Apache-2.0 (SDK) | SDK gọi API trả phí của TikHub (TikTok, Douyin, Xiaohongshu...) |
| [justscrapeme/tiktok-web-reverse-engineering](https://github.com/justscrapeme/tiktok-web-reverse-engineering) | 190 | JavaScript | 2026-11-25 | MIT | Implement X-Gnarly/X-Bogus/X-Dynosaur để tự ký request |
| [yt-dlp/yt-dlp](https://github.com/yt-dlp/yt-dlp) | 214k | Python | 2026-12-09 | Unlicense | Tải video/audio TikTok và hàng nghìn site khác |

---

## 3. Chi tiết từng nhóm

### 3.1. Self-hosted REST API — lựa chọn cân bằng nhất

**Evil0ctal/Douyin_TikTok_Download_API** (21.8k star, Apache-2.0)

Đây là repo mạnh nhất cho hướng "dựng API nội bộ để crawl". Bản v5 (12/2026) là viết lại hoàn toàn:

- Chạy bằng `docker compose up`, có web console, Swagger `/docs`, REST `/api/v1/...` (126 operation) và MCP server `/mcp`.
- Tự quản lý "identity pool" (cookie/tài khoản), tự heal khi endpoint chết; lưu dữ liệu vào PostgreSQL.
- Ký request bằng Python thuần: `a_bogus`, `X-Bogus`, `X-Gnarly`, `X-Dynosaur`, có fallback browser.
- Dữ liệu TikTok lấy được: một post (video/album ảnh), profile, danh sách post, liked, mix/playlist, comment + reply, public folder, follower/following, post liên quan, sound + video dùng sound, hashtag + post theo hashtag, keyword search (post và account), trạng thái live room + pull URL.
- Tải video/ảnh không watermark, có thể transcribe offline.

Điểm trừ:
- Stack nặng (Docker + PostgreSQL + có thể cần browser container).
- Vẫn là scraping, phải tự chịu trách nhiệm ToS và pháp lý.
- Identity pool phải được nuôi; IP datacenter dễ bị chặn, nên dùng proxy residential nếu chạy volume lớn.

Phù hợp nếu bạn muốn một "TikTok data service" nội bộ và gọi từ .NET/Node/Python qua HTTP.

---

### 3.2. Python wrapper — linh hoạt để phân tích

**davidteather/TikTok-Api** (6.8k star, MIT, v7.3.6)

- API dạng object: `api.trending.videos()`, `api.user(username=...)`, `api.video(id=...)`, `api.hashtag(name=...)`, `api.sound(id=...)`, comment...
- Mỗi object có `.as_dict` để lấy raw JSON.
- Không hỗ trợ route cần đăng nhập, không post/upload.
- Cài đặt: `pip install TikTokApi` + `python -m playwright install`.
- Thực tế 2026: cần `ms_token` từ cookie và rất nên có proxy residential; lỗi phổ biến là `EmptyResponseException` do TikTok chặn bot. Repo còn ~149 open issue, nhiều issue về empty response.

Phù hợp cho prototype, research, lấy dữ liệu theo danh sách user/hashtag.

**MEOMcGill/pytok** (182 star)

- Fork của TikTok-Api nhưng dùng Camoufox (Firefox chống fingerprint), tự giải captcha.
- Tác giả ghi rõ: anonymous session gần như không còn hoạt động; phải đăng nhập bằng account pool.
- License **PolyForm Noncommercial** — không dùng cho mục đích thương mại nếu không mua license.

**Russell-Newton/TikTokPy** (238 star, MIT)

- Đơn giản, dùng Playwright, không cần login/API key.
- Cập nhật chậm từ 2024, ít phù hợp production.

**JoeanAmier/TikTokDownloader (DouK)** (18k star, GPL-3.0)

- Thiên về tải hàng loạt hơn là API: tải post/liked/favorite của account, video/ảnh, cover, comment, live push URL.
- Lưu CSV/XLSX/SQLite, incremental download, có Web UI, Docker.
- Tài liệu chủ yếu tiếng Trung, nhưng có README English.
- License GPL-3.0: nếu nhúng vào sản phẩm đóng nguồn thì phải cẩn thận.

---

### 3.3. Livestream

- **TikTok-Live-Connector** (Node/TS, AGPL-3.0): nhận event comment, gift, like, viewer, subscribe... theo thời gian thực. Có bản Java (`TikTokLiveJava`).
- **TikTokLive** (Python, AGPL-3.0): bản Python phổ biến, docs tại `ttl.docs.isaackogan.com`.
- **DouyinLiveRecorder** (11.4k star, MIT): ghi lại livestream 40+ nền tảng, có TikTok; phù hợp archive.
- **Michele0303/tiktok-live-recorder** (MIT): ghi live TikTok, theo dõi tự động.

Lưu ý: live event thường đi qua WebSocket của TikTok, dễ đứt khi TikTok đổi protocol; cần reconnect + giám sát.

---

### 3.4. Upload / đăng video

- **Official Content Posting API**: đường chính thức, cần tạo app, xin quyền và qua audit.
- **tiktok-uploader** (789 star, MIT): automation browser, upload/schedule.
- **TiktokAutoUploader** (1.25k star, AGPL-3.0): dùng request, không Selenium, hỗ trợ CLI.

Rủi ro: automation upload dễ bị TikTok flag/khóa account; ưu tiên Content Posting API nếu làm nghiêm túc.

---

### 3.5. Tải media

- **yt-dlp** (214k star, cập nhật 2026-12-09): giải pháp tải video/audio ổn định nhất, hỗ trợ TikTok, không cần API key. Không trả metadata phong phú bằng các crawler ở trên nhưng cực hợp để tải file.
- **cobalt** (47.9k star): service tải media đa nền tảng, có TikTok; phù hợp self-host UI/downloader.

---

### 3.6. Tự ký request (signature) — chỉ dành cho người muốn build từ đầu

- **justscrapeme/tiktok-web-reverse-engineering** (190 star, MIT, cập nhật 11/2026): implement `X-Gnarly` (nhiều version webmssdk), `X-Bogus`, `X-Dynosaur`, `strData`, `_signature`... Đây là repo hiếm hoi theo kịp signature web 2026.
- **5ime/Tiktok_Signature** (319 star): X-Bogus/msToken/ttwid, nhưng từ 2023 — đã lỗi thời.
- **NearHuiwen/TiktokDouyinCrawler** (516 star): a-bogus/x-bogus, cập nhật 2024 — cũ.
- **sangzun-han/Tiktok-Api** (mới, ít star): REST server không browser, ký X-Gnarly/X-Dynosaur bằng TypeScript, Docker. Ý tưởng tốt nhưng chưa đủ cộng đồng để tin cậy.

Thực tế: signature web đổi liên tục; mobile API (`X-Argus`, `X-Gorgon`, `X-Ladon`) khó và phần lớn là dịch vụ trả phí. **Không nên tự build nếu mục tiêu chỉ là lấy dữ liệu.**

---

### 3.7. API trả phí / aggregator

Các dịch vụ thường được dùng: **TikAPI**, **EnsembleData**, **ScrapeCreators**, **Apify** (TikTok Scraper actor), **Bright Data**, **TikHub**, **Tikultra**.

Ưu điểm:
- Không phải maintain signature/proxy.
- Rate limit cao hơn, có SLA, trả JSON sạch.
- Một số có SDK GitHub (ví dụ TikHub SDK 962 star).

Nhược điểm:
- Chi phí theo credit/tháng, scale lớn rất tốn.
- Vẫn là dữ liệu lấy ngoài luồng chính thức → rủi ro ToS/legal không biến mất.
- Chất lượng/uptime khác nhau, nên benchmark trước khi cam kết.

---

## 4. API chính thức của TikTok (đường hợp pháp)

| API | Dùng cho | Điều kiện |
|---|---|---|
| **Research API** | Nghiên cứu public data: account, video, comment, follower/following, repost, EU Shop | Tổ chức học thuật/phi lợi nhuận ở US, EEA, UK, Thụy Sĩ, Brazil; apply, thường chờ ~4 tuần; có ethical review |
| **Display API** | Hiển thị profile + video của creator đã cấp quyền | OAuth, app review, chỉ data của user authorize |
| **Content Posting API** | Đăng video/photo lên TikTok | App cần được audit/approve |
| **Business/Marketing API** | Quảng cáo, quản lý tài khoản business | Là đối tác/ads |

Điểm quan trọng: **không có API chính thức nào cho phép lấy dữ liệu công khai của bất kỳ user nào** (trừ Research API cho tổ chức đủ điều kiện). Vì vậy mọi nhu cầu "crawl TikTok" đều phải chọn giữa Research API, scraping, hoặc API trả phí.

---

## 5. Đề xuất kiến trúc cho dự án `D:\01project\tiktok`

Với stack hiện có (.NET 11, Node 26, SQL Server), hướng thực tế:

1. **Dựng engine crawl riêng**: chạy `Evil0ctal/Douyin_TikTok_Download_API` v5 bằng Docker trên máy/VPS, expose REST nội bộ.
2. **Worker .NET**: `HttpClient` gọi REST, lưu raw JSON vào SQL Server/Postgres, chuẩn hóa schema (video, author, comment, hashtag, sound, livestream).
3. **Media**: dùng `yt-dlp` làm sidecar tải file; không tự viết downloader.
4. **Live (nếu cần)**: `TikTok-Live-Connector` (Node) hoặc `TikTokLive` (Python) → đẩy event qua queue/DB.
5. **Fallback/phân tích**: `davidteather/TikTok-Api` cho các job Python ad-hoc.
6. **Giám sát**: theo dõi tỉ lệ empty response, lỗi 429/403, thời gian phản hồi; backoff + rotate identity/proxy.
7. **Tuân thủ**: rate limit, chỉ lưu dữ liệu cần thiết, có thời hạn lưu, không dùng cho spam/harassment; nếu là nghiên cứu học thuật thì ưu tiên Research API.

Không nên:
- Tự implement signature web từ đầu (trừ khi có nhu cầu đặc biệt và người maintain lâu dài).
- Dùng repo đã dừng cập nhật (`drawrowfly/tiktok-scraper`, `TikTokPy`) cho production.
- Phụ thuộc vào một endpoint miễn phí không có SLA (tikwm, rapidapi free tier...).

---

## 6. Rủi ro cần biết

- **ToS**: TikTok Terms of Service cấm scraping/automated collection. Tài khoản và IP có thể bị chặn.
- **Pháp lý**: tùy khu vực, có thể liên quan CFAA/DMCA (US), GDPR (EU), quyền riêng tư. Đây không phải tư vấn pháp lý.
- **Kỹ thuật**: anti-bot thay đổi liên tục; anonymous session gần như không đủ; cần proxy, cookie/account, và maintain thường xuyên.
- **License**: AGPL (live libs) và GPL-3.0 (DouK) có thể ảnh hưởng nếu nhúng vào sản phẩm; PolyForm NC (pytok) cấm dùng thương mại.
- **Chất lượng dữ liệu**: số liệu view/like có thể trễ hoặc khác dashboard; comment có thể bị giới hạn; search result không đầy đủ.

---

## 7. Áp dụng cho bài toán KOL/KOC (theo dõi bài đăng, view, tim, tương tác)

### 7.1. Cơ chế có sẵn trong Evil0ctal v5

Repo này có đúng 3 thành phần cần cho việc theo dõi KOL theo thời gian:

1. **Watchlist** (`/watchlist`): thêm một author bằng `secUid` (hoặc dán link profile, console tự đọc `secUid`). Mỗi lần chạy lấy **20 bài mới nhất** + record author (followers, following, tổng like, số bài). Interval chọn 15 phút / 1 giờ / 6 giờ / 12 giờ / 24 giờ; mặc định 6 giờ.
2. **Snapshot history**: mỗi lần parse thành công ghi một dòng vào bảng `content_snapshots`, gồm `play_count`, `digg_count`, `comment_count`, `share_count`, `collect_count` cho video và `follower_count` cho author. Đây chính là chuỗi thời gian để tính growth/engagement.
3. **Archive**: lưu toàn bộ bài đã từng parse (`archived_contents`, `archived_authors`), có backfill lịch sử bài cũ, export NDJSON, lọc theo collection.

Chi phí request: 100 author theo dõi mỗi 24h = khoảng 100 request/ngày (mỗi request trả 20 bài). Rất nhẹ; proxy residential chủ yếu cần để tránh bị chặn IP, dung lượng JSON không đáng kể.

### 7.2. Giới hạn quan trọng

- **Không lấy lại được lịch sử view/like quá khứ.** Snapshot chỉ bắt đầu từ lúc bật watchlist. Có thể backfill danh sách bài cũ nhưng chỉ có số liệu tại thời điểm backfill, không phải chuỗi quá khứ.
- Watchlist author chỉ lấy 20 bài mới nhất mỗi lần. Với KOL đăng >20 bài/ngày (hiếm) sẽ thiếu; có thể watch thêm từng post quan trọng.
- Public data **không có** nhân khẩu học audience (tuổi/giới tính/vùng), reach thật, tỉ lệ fake follower, chuyển đổi. Muốn có phải dùng TikTok Creator Marketplace hoặc tool trả phí, hoặc xin số liệu từ KOL.
- Giá book, lịch trống, đánh giá sau campaign là dữ liệu nội bộ — phải tự quản lý trong CRM.

### 7.3. Schema tối thiểu để quản lý KOL + booking

```sql
kol(id, platform, sec_uid, handle, nickname, bio, verified, region,
    first_seen, last_seen, status, contact, rate_quote, notes)

kol_snapshot(id, kol_id, captured_at, followers, following,
             total_likes, video_count)

video(id, kol_id, video_id, description, created_at, duration,
      cover_url, share_url, music_title, hashtags, is_pinned)

video_snapshot(id, video_id, captured_at, views, likes, comments,
               shares, saves)

booking(id, kol_id, campaign, status, start_date, end_date,
        deliverables, quoted_price, actual_views, actual_engagement,
        result_notes)
```

Nguồn dữ liệu: job đồng bộ từ Evil0ctal (REST/Postgres/NDJSON) sang SQL Server, hoặc query thẳng Postgres nếu chấp nhận dùng Postgres cho dashboard.

### 7.4. Chỉ số nên tính để chọn KOL book quảng cáo

| Chỉ số | Công thức | Ý nghĩa |
|---|---|---|
| ER video | `(likes + comments + shares) / views` | Mức tương tác trên mỗi view |
| ER KOL | median ER của 30 bài gần nhất | Tránh bị 1 bài viral làm lệch |
| View TB | median views của 30 bài gần nhất | Sức lan tỏa thực tế |
| Độ ổn định | tỉ lệ bài có views ≥ 50% median | KOL có view đều hay chỉ ăn may |
| Outlier | max views / median views | Khả năng tạo bài viral |
| Growth 7/30 ngày | `(followers_t - followers_t-n) / followers_t-n` | Đà tăng trưởng |
| Tần suất đăng | số bài / tuần (8 tuần gần nhất) | Độ chăm chỉ, khả năng giữ lịch campaign |
| Comment rate | comments / views | Mức thảo luận thật |
| Save rate | saves / views | Mức độ hữu ích của nội dung |

Có thể xếp hạng theo ngành hàng bằng tag thủ công (`kol_tag`: food, beauty, mom-baby...) và chấm điểm có trọng số tùy mục tiêu campaign.

### 7.5. Hạ tầng

Máy hiện tại chưa có Docker, Python, WSL. Ba lựa chọn:

| Cách | Ưu | Nhược |
|---|---|---|
| VPS Linux + Docker (khuyến nghị) | chạy 24/7, ổn định, rẻ (~5–12 USD/tháng) | cần setup ban đầu |
| Docker Desktop trên PC | miễn phí, dễ backup dữ liệu | PC phải bật đúng lúc; WSL2 + vài GB; ổ C: từng thiếu chỗ |
| API trả phí + worker .NET | nhanh nhất, không cần hạ tầng | tốn credit hàng tháng, không có snapshot sẵn |

### 7.6. MVP đề xuất

1. Dựng Evil0ctal v5 trên VPS (hoặc Docker Desktop).
2. Thêm 20–50 KOL vào Watchlist, interval 24h; bật archive.
3. Viết job .NET/Python đồng bộ `kol`, `video`, `snapshots` sang SQL Server.
4. Xuất Excel tuần: bảng xếp hạng KOL theo ER, view median, growth, tần suất đăng.
5. Bổ sung CRM booking (trạng thái, giá, campaign) sau khi dữ liệu đủ 2–4 tuần.
6. Chỉ cân nhắc dashboard web khi đã có nhu cầu xem thường xuyên.

---

## 8. Cách kiểm chứng

- Star/fork/issue/license: GitHub REST API (`/search/repositories`, `/repos/{owner}/{repo}`), ngày 2026-12-10.
- Release mới nhất: `/repos/{owner}/{repo}/releases/latest`.
- Tài liệu chính thức TikTok: `developers.tiktok.com` (Research API, Display API, Content Posting API).
- README của từng repo (nhánh main/master) để đối chiếu tính năng và yêu cầu cài đặt.
