# 06 — Kế hoạch thu thập dữ liệu cho 50 KOL

## 1. Mục tiêu vận hành

- 50 KOL/KOC, cập nhật **1 lần/ngày**.
- Mỗi KOL: profile + 20 bài mới nhất + snapshot follower/view/like/comment/share/save.
- Không tải media, không lấy comment mặc định.
- Dữ liệu sẵn sàng trước 06:00 giờ Việt Nam.
- Chịu được 1 identity chết mà không mất dữ liệu ngày.

## 2. Input danh sách KOL

CSV mẫu:

```csv
input,niche,tier,contact_channel,contact_value,notes
@abc,food,micro,zalo,090xxxxxxx,KOC review quán ăn Hà Nội
https://www.tiktok.com/@xyz,beauty,mid,telegram,@xyz_contact,Đã book 1 lần
MS4wLjABAAAA...,mom-baby,nano,email,abc@gmail.com,Follow từ campaign Tết
```

- `input`: handle, link profile, hoặc `secUid`.
- `niche`: food, beauty, mom-baby, fitness, travel, tech, fashion, ...
- `tier`: nano/micro/mid/macro/mega (có thể để trống, hệ thống tự tính).
- Contact: tùy chọn, nhập sau.

## 3. Onboarding flow

```text
1. Import CSV
2. Với từng dòng:
   a. GET /api/v1/tiktok/user?url=<input>&wait=15
      -> lấy uid, sec_uid, unique_id, nickname, followers
   b. INSERT kol (status=active hoặc pending_resolve)
   c. POST /api/v1/admin/watchlist
      { platform: "tiktok", kind: "author",
        target_id: sec_uid, interval_seconds: 86400,
        label: nickname }
      // lưu ý: field `pages` không ảnh hưởng run định kỳ;
      // run luôn lấy 20 bài mới nhất, 1 request.
   d. Lưu watchlist_id
3. Backfill 5 pages/KOL (một lần, chạy nền)
4. Chờ watchlist chạy lần đầu (due ngay)
5. Sync snapshots -> app DB
```

### 3.1. Xử lý lỗi

| Lỗi | Hành động |
|---|---|
| Không resolve được | `status=pending_resolve`, cho retry; báo CSV dòng lỗi |
| Trùng `sec_uid` | Bỏ qua, cập nhật metadata |
| Watchlist add fail | Lưu `watchlist_id=null`, retry 3 lần; alert |
| Backfill fail | Không chặn onboarding; retry sau |
| Profile private/không tồn tại | `archived`, ghi lý do |

### 3.2. Thời gian ước tính

- Resolve 50 KOL: 50 request `author_profile` @ 0.20/s ≈ 4 phút (một identity).
- Add watchlist: 50 POST, API key 120/phút ≈ 30 giây.
- Backfill 5 pages × 50: 250 request `author_posts` @ 0.12/s ≈ 35 phút (một identity), ~12 phút với 3 identity.
- Có thể chạy qua đêm.

## 4. Lịch chạy

| Giờ (Asia/Ho_Chi_Minh) | Job | Ghi chú |
|---|---|---|
| 02:00 | Watchlist due | dtk tự chạy; 50 entry rải 10/phút ≈ 5 phút |
| 04:00 | Sync snapshots | App worker đọc dtk DB |
| 04:10 | Sync archive | Metadata bài mới |
| 04:20 | Compute metrics | Daily rollup + score |
| 04:30 | Evaluate alerts | |
| 05:00 | Export/report (optional) | CSV cho team |
| Mỗi 15 phút | Sync incremental | Snapshot/archive mới |
| Thứ 2 05:00 | Refresh bài cũ (optional) | Content detail cho bài > 20 gần nhất |

Watchlist interval 24h, không cần chạy đúng giờ cố định; dtk tính từ lúc submit.

## 5. Request budget

### 5.1. 50 KOL

| Hoạt động | Request/ngày | Thời gian 1 identity | Thời gian 3 identity |
|---|---:|---:|---:|
| Watchlist author posts | 50 | ~7 phút | ~2.3 phút |
| Comment (optional, 100 page) | 100 | ~11 phút | ~3.7 phút |
| Backfill (một lần, 5 pages) | 250 | ~35 phút | ~11.6 phút |
| Refresh bài cũ (weekly, 1.000) | ~143/ngày | ~8 phút | ~2.7 phút |

Tổng ngày thường: **~50–150 request**, rất nhẹ.

### 5.2. Khi mở rộng

| Số KOL | Request/ngày (watchlist) | Identity khuyến nghị | Interval |
|---:|---:|---:|---|
| 50 | 50 | 2–3 | 24h |
| 200 | 200 | 4–6 | 24h |
| 500 | 500 | 6–8 | 24h |
| 1.000 | 1.000 | 10+ hoặc 2 instance | 24h |

## 6. Proxy sizing

| Kịch bản | Proxy | Identity | Traffic/tháng |
|---|---:|---:|---:|
| 50 KOL, metadata only | 2 sticky residential | 3 (2 proxy + direct) | 0.2–0.5 GB |
| 50 KOL + comment/detail | 2–3 | 3–4 | 2–5 GB |
| 200 KOL | 4–6 | 5–7 | 1–3 GB |
| 1.000 KOL | 10+ | 11+ | 5–15 GB |

Khuyến nghị:
- **Sticky session** theo identity, không rotating mỗi request.
- Residential, không datacenter (TikTok chặn datacenter mạnh).
- Có API để thêm/xóa/probe; dtk hỗ trợ proxy list.
- Không tải media → traffic nhỏ.

## 7. Cấu hình dtk đề xuất

```env
# Watchlist
watchlist.enabled=true
watchlist.default_interval_seconds=86400
watchlist.min_interval_seconds=900
watchlist.batch_size=10

# Snapshot
snapshot.min_interval_seconds=300

# API key (app)
# Tạo key riêng, rate_limit=600/phút

# Queue
sched.queue_max=500

# Pool
pool.min_size=2
pool.target_size=4
pool.tiktok.direct_egress=true

# Archive
archive.enabled=true
archive.store_raw=false
archive.recheck_after_days=7
archive.recheck_batch=25

# Không tải media
media.enabled=false

# Cache
cache.content_ttl=1800
cache.author_ttl=900
cache.list_ttl=300
```

Lưu ý: `pool.target_size=4` chỉ đạt được nếu có 3 proxy + direct; nếu chỉ 2 proxy + direct thì target 3.

## 8. API key cho app

Tạo key trong dtk console:

| Scope | Dùng cho |
|---|---|
| `tiktok:read` | Resolve profile, backfill, xem task |
| `identity:manage` | Add/pause/resume watchlist |
| `archive:read` | (Optional) đọc archive qua API |
| `archive:export` | (Optional) export NDJSON |

Role user: `operator` (cần cho watchlist).

Rate limit key: 600/phút (đủ cho 50 KOL onboarding + sync).

## 9. Giám sát

### 9.1. Dashboard Data Health

| Chỉ số | Ngưỡng cảnh báo |
|---|---|
| Watchlist entries failing | > 0 |
| Sync lag | > 2h |
| Empty response rate | > 10% |
| 429/risk events | tăng > 3× baseline |
| Identity active | < min_size |
| Proxy unhealthy | > 20% |
| DB size | > 80% disk |
| Task queue depth | > 100 |

### 9.2. Query kiểm tra nhanh

```sql
-- Watchlist fail
SELECT target_id, label, consecutive_failures, last_error
FROM watchlist
WHERE enabled AND consecutive_failures > 0
ORDER BY consecutive_failures DESC;

-- Snapshot mới nhất
SELECT max(ts) FROM content_snapshots WHERE platform='tiktok';

-- Số KOL có snapshot hôm nay
SELECT count(DISTINCT content_id)
FROM content_snapshots
WHERE platform='tiktok' AND content_type='user'
  AND ts >= now() - interval '24 hours';

-- Bài mới 24h
SELECT count(*) FROM archived_contents
WHERE platform='tiktok' AND first_seen_at >= now() - interval '24 hours';
```

## 10. Runbook sự cố

### 10.1. Watchlist fail hàng loạt

1. Kiểm tra `last_error` và identity health trong dtk console.
2. Kiểm tra proxy (probe).
3. Nếu risk-control: pause watchlist, giảm interval, thêm proxy.
4. Nếu signature lỗi: cập nhật dtk lên release mới.
5. Resume và theo dõi 1 giờ.

### 10.2. Empty response rate cao

1. Kiểm tra identity mới mint có `device_id`/cookie hợp lệ.
2. Thử endpoint `author_profile` với KOL cụ thể.
3. Thay proxy/identity; không tăng rate.
4. Nếu toàn bộ: chờ 1–2h, TikTok có thể đang siết tạm thời.

### 10.3. Sync lag

1. Kiểm tra `kolapp-worker` log.
2. Kiểm tra kết nối `dtk-postgres`.
3. Chạy lại job `snapshots`.
4. Nếu watermark sai: reset về `now() - 24h`, sync lại (upsert an toàn).

### 10.4. Schema dtk thay đổi sau update

1. Chạy integration test `dtk-read.repository`.
2. So sánh view `app_read`.
3. Nếu cột đổi: tạo migration/view mới, không sửa dtk.
4. Pin image tag trước khi update.

### 10.5. Mất dữ liệu / backup

1. Restore `dtk` từ dump gần nhất.
2. Restore `kolapp`.
3. Chạy sync lại từ watermark trước sự cố.
4. Kiểm tra snapshot không bị mất (Timescale nén nhưng không xóa).

## 11. Chi phí ước tính

| Khoản | Chi phí/tháng |
|---|---:|
| VPS/Laptop | 0 (tự host) |
| Proxy residential 2–3 IP | 5–20 USD |
| Điện | ~5–10 USD |
| Backup storage | 0–5 USD |
| **Tổng** | **~10–35 USD/tháng** |

Nếu dùng API trả phí thay thế: 50–300 USD/tháng tùy volume.

## 12. Tiêu chí sẵn sàng

- [ ] 50 KOL resolve ≥ 48.
- [ ] 100% KOL có watchlist entry.
- [ ] Backfill xong 5 pages/KOL.
- [ ] Sau 48h, mỗi KOL có ≥ 2 daily snapshot (nếu có bài).
- [ ] Data Health không có failing entry.
- [ ] Sync lag < 2h.
- [ ] Backup chạy và restore thử thành công.
