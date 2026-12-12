# 11 — Capacity, giới hạn crawl và kế hoạch lịch sử 6–12 tháng

Cập nhật: 2026-12-10. Tài liệu này chốt các con số để sau này nâng cấp lên 100+ KOL mà không phải tính lại.

## 1. Kết luận ngắn

- **100 profile là bài toán nhẹ** với dtk: watchlist 24h chỉ 100 request/ngày.
- **Giới hạn thật sự** không phải số profile, mà là:
  1. Backfill mặc định chỉ **400 bài/profile**.
  2. Không thể lấy lại **chuỗi view/like quá khứ**.
  3. Anti-bot/proxy khi chạy volume lớn.
- Muốn báo cáo 6–12 tháng: **phải bắt đầu tracking từ bây giờ**, backfill chỉ giúp catalog + lifetime stats.

## 2. Tài nguyên cho 100 KOL

| Hạng mục | Khuyến nghị |
|---|---|
| Proxy | 2–3 proxy residential **sticky** |
| Identity | 3–4 (1 proxy = 1 identity; direct egress thêm 1) |
| CPU/RAM | 4 vCPU / 8 GB RAM |
| Disk | 40 GB trống |
| DB | PostgreSQL + TimescaleDB (production) |
| Redis | 1 GB |
| Lịch chạy | Watchlist 24h; backfill chạy đêm |
| API key | `tiktok:read` + `identity:manage` + `archive:read`; rate 600/phút |
| DB reader | Role chỉ SELECT 4 bảng dtk |

Không cần login TikTok account cho `author_profile`, `author_posts`, `content_detail`, `comments`; guest identity là đủ.

## 3. Request budget

### 3.1. Watchlist 100 KOL

- 1 request/KOL/ngày = **100 request/ngày**.
- `author_posts` 0.12 req/s/identity → 1 request/8.33s.
- 1 identity: **~14 phút/ngày**.
- 3 identity: **~5 phút/ngày**.

Đây là con số rất nhỏ; 100 KOL không cần nhiều proxy nếu chỉ watchlist.

### 3.2. Backfill

| Việc | Request | 1 identity | 3 identity |
|---|---:|---:|---:|
| 5 pages × 100 KOL (100 bài/KOL) | 500 | ~1.2 giờ | ~23 phút |
| 20 pages × 100 KOL (400 bài/KOL) | 2.000 | ~4.6 giờ | ~1.5 giờ |
| 50 pages × 100 KOL (1.000 bài/KOL) | 5.000 | ~11.6 giờ | ~4 giờ |
| 100 pages × 100 KOL (2.000 bài/KOL) | 10.000 | ~23 giờ | ~8 giờ |

Nên chạy backfill ban đêm, chia batch, tránh chạy song song trên cùng identity.

### 3.3. Refresh bài cũ (tuỳ chọn)

| Việc | Request/tuần | 1 identity | 3 identity |
|---|---:|---:|---:|
| Refresh 30 bài/KOL/tuần | 3.000 | ~7 giờ | ~2.3 giờ |

Chỉ cần nếu muốn theo dõi sâu từng bài cũ; watchlist đã tự refresh 20 bài mới nhất mỗi ngày.

## 4. Giới hạn dữ liệu

| Thành phần | Giới hạn |
|---|---|
| Watchlist author | **20 bài mới nhất/lần**, 1 request |
| Watchlist interval | Min 15 phút; mặc định 6h; khuyến nghị 24h |
| Watchlist pages field | Có lưu nhưng **run định kỳ bỏ qua**, luôn 1 request 20 bài |
| Backfill có sẵn | **1–20 pages × 20 bài = tối đa 400 bài/profile** |
| API `user/posts` | `count` tối đa ~35; cursor page được sâu hơn |
| Snapshot | 1 dòng/lần parse; dedup 300s |
| Snapshot history | Không tự xóa; nén sau 7 ngày trên Timescale |
| Comment | Mỗi page là 1 request; không tự động theo watchlist |
| Media | Không tải nếu tắt downloader |

## 5. Backfill 400 bài đủ bao lâu?

| Tần suất đăng | 400 bài tương đương |
|---|---|
| 1 bài/ngày | ~13 tháng |
| 2 bài/ngày | ~6.6 tháng |
| 3 bài/ngày | ~4.4 tháng |
| 5 bài/ngày | ~2.6 tháng |

Với KOL đăng dày, 400 bài **không đủ 6–12 tháng**. Cần deep backfill bằng cursor.

## 6. Điều không thể làm: backfill quá khứ

Backfill hôm nay chỉ trả về:

- Danh sách bài cũ.
- Ngày đăng.
- **View/like hiện tại** (lifetime) của bài cũ.

Không trả về:

- View/like tại từng mốc tháng trước.
- Chuỗi growth của bài.
- Trend 6–12 tháng của KOL.

Kết luận:

> **Không thể backfill để tạo time series quá khứ.** Muốn báo cáo 6–12 tháng, phải tracking liên tục từ bây giờ.

## 7. Data maturity — khi nào đủ báo cáo?

| Thời gian tracking | Độ tin cậy | Báo cáo được |
|---|---|---|
| 0–30 ngày | Thấp | Catalog, lifetime stats, top bài, tần suất đăng |
| 30–90 ngày | Tạm được | Follower growth, rolling median views, consistency, trend ngắn |
| 90–180 ngày | Khá | So sánh KOL, hiệu quả campaign, trend 3–6 tháng |
| 180–365 ngày | Tốt | Mùa vụ, độ duy trì, trend dài hạn |
| >365 ngày | Rất tốt | Báo cáo năm, so sánh cùng kỳ |

Gợi ý gắn nhãn trong app:

- `insufficient` (<30 ngày)
- `provisional` (30–90)
- `reliable` (90–180)
- `strong` (180–365)
- `annual` (>365)

## 8. Cấu hình đề xuất cho 100 KOL

```env
watchlist.enabled=true
watchlist.default_interval_seconds=86400
watchlist.min_interval_seconds=900
watchlist.batch_size=10

snapshot.min_interval_seconds=300
sched.queue_max=500

pool.min_size=2
pool.target_size=4
pool.tiktok.direct_egress=true

archive.enabled=true
archive.store_raw=false
media.enabled=false

cache.content_ttl=1800
cache.author_ttl=900
cache.list_ttl=300
```

- 100 KOL: 3 proxy + direct = 4 identity.
- Không đặt interval 15 phút cho 100 KOL; 24h là đủ.
- Không bật `media.enabled` nếu chỉ phân tích số liệu.

## 9. Storage / traffic ước tính

### 9.1. Proxy traffic

- 1 response 20 bài ~400–500 KB.
- 100 KOL × 1 lần/ngày ~40–50 MB/ngày ~**1.5 GB/tháng**.
- Backfill 20 pages × 100 KOL ~**0.9–1 GB** một lần.
- Refresh 30 bài/KOL/tuần ~**5–6 GB/tháng**.

Khuyến nghị gói **5–10 GB/tháng**; không tải media.

### 9.2. DB

- 100 KOL × 20 snapshot video/ngày = 2.000 rows/ngày.
- 100 snapshot author/ngày = 100 rows/ngày.
- ~766k rows/năm; Timescale xử lý tốt.
- Archive 100 × 20 bài/ngày tối đa = 730k bài/năm; metadata vài KB/bài.
- Khuyến nghị **40 GB** cho DB + archive + backup.

## 10. Thiết kế deep backfill (nâng cấp tiếp)

Repo hiện chỉ có `archive.backfill` tối đa 20 pages. Để lấy >400 bài:

### 10.1. Cách làm

Thêm job trong Kolapp:

```text
POST /kols/:id/deep-backfill
{ "maxPages": 50, "count": 35 }
```

Luồng:

1. Lấy `sec_uid` của KOL.
2. Gọi dtk:
   `GET /api/v1/tiktok/user/posts?sec_user_id=...&count=35&cursor=...`
3. Lưu `cursor` + `hasMore`.
4. Lặp đến `hasMore=false`, hết `maxPages`, hoặc gặp lỗi.
5. Sync archive/snapshot sang app.
6. Lưu `deep_backfill_state` per KOL để resume.

### 10.2. Giới hạn thực tế

- API dtk cho cursor không giới hạn cứng, nhưng TikTok có thể dừng ở một độ sâu.
- Đặt `maxPages` 50–100 (1.750–3.500 bài) và luôn kiểm tra `hasMore`.
- Nếu TikTok trả `hasMore=false`, dừng; không cố page thêm.

### 10.3. Chi phí

| maxPages | Bài tối đa | 1 identity | 3 identity |
|---:|---:|---:|---:|
| 50 | 1.750 | ~11.6 giờ | ~4 giờ |
| 100 | 3.500 | ~23 giờ | ~8 giờ |

Chạy qua đêm, chia batch 10 KOL/lần.

## 11. Việc cần nâng cấp sau

- [ ] Deep backfill cursor + resume state.
- [ ] Import CSV 100 KOL.
- [ ] Data maturity label trong UI.
- [ ] Weekly refresh scheduler cho top posts.
- [ ] Materialized view nếu dashboard chậm.
- [ ] Proxy health + identity rotation dashboard.
- [ ] Alert khi backfill fail/empty response.
- [ ] Export báo cáo 30/90/180/365 ngày.
- [ ] So sánh KOL theo cùng window thời gian.
- [ ] Chính sách retention/backup dài hạn.

## 12. Kết luận

- 100 KOL: làm được ngay với 2–3 proxy, 24h watchlist, backfill 20 pages.
- 400 bài/profile: đủ 6–12 tháng chỉ với KOL đăng 1–2 bài/ngày.
- KOL đăng dày: cần deep backfill.
- Báo cáo 6–12 tháng thật: phải tracking liên tục, không có shortcut.
- Ưu tiên bây giờ: bật watchlist 24h + backfill 20 pages cho 100 KOL; deep backfill và data maturity làm ở giai đoạn nâng cấp.
