# 12 — Tính năng thời gian đăng, tăng trưởng và engagement timing

Cập nhật: 2026-12-10. Đây là backlog kỹ thuật cho giai đoạn nâng cấp sau, để agent lần sau không phải phân tích lại.

## 1. Mục tiêu

Trả lời các câu hỏi:

- KOL đăng bài vào giờ/thứ nào? Có đều không?
- Khung giờ nào bài thường có view/like tốt hơn?
- Follower và tổng tim tăng bao nhiêu theo ngày/tuần/tháng?
- Bài mới đạt bao nhiêu view/like sau 1h, 3h, 6h, 24h, 48h?
- Comment xuất hiện nhanh hay chậm sau khi đăng?
- Đã đủ dữ liệu để kết luận chưa (data maturity)?

## 2. Dữ liệu lấy được / không lấy được

| Dữ liệu | Lấy được? | Nguồn / ghi chú |
|---|:---:|---|
| Giờ/thứ/ngày đăng | ✅ | `video.created_at` / `archived_contents.platform_created_at` |
| Follower theo ngày | ✅ | `kol_snapshot_daily.followers` |
| Tổng tim theo ngày | ✅ | `kol_snapshot_daily.total_likes` |
| View/like/comment/share/save từng bài theo ngày | ✅ | `video_snapshot_daily` |
| View/like theo giờ | ⚠️ | Chỉ khi watch dày 1–3h |
| Thời điểm từng lượt view/like | ❌ | TikTok không trả |
| Thời gian comment | ✅ | Nếu crawl comment; comment có `created_at` |
| Giờ audience active | ❌ | Không có trực tiếp; chỉ suy đoán |

## 3. Hiện trạng dữ liệu

### 3.1. Đã có

- `video.created_at`: thời gian đăng chính xác.
- `video_snapshot_daily`: view/like/comment/share/save theo ngày.
- `kol_snapshot_daily`: follower, following, total_likes, video_count theo ngày.
- `kol_metrics_daily`: growth 7/30 ngày, median views, ER, consistency.
- dtk `content_snapshots`: raw snapshot theo từng lần parse.

### 3.2. Ví dụ `@huy.dataguy`

- 17 bài, thời gian đăng rõ ràng.
- 1 snapshot ngày 2026-12-10:
  - followers 8
  - total_likes 137
  - video_count 17
- Chưa có growth vì mới 1 điểm dữ liệu.

## 4. Tính năng đề xuất

### P1 — Posting time heatmap

**Màn hình:** KOL detail → tab “Thời gian đăng”.

**Dữ liệu:**

- `created_at` của 30/90/365 ngày.
- Bucket theo giờ `Asia/Ho_Chi_Minh` (0–23) và thứ (T2–CN).

**Hiển thị:**

- Heatmap 7 × 24: số bài, median view, median ER.
- Bar chart số bài theo giờ.
- Bar chart số bài theo thứ.
- Cadence: số bài/tuần, khoảng cách trung bình giữa các bài, gap lớn nhất.
- Badge sample size: “17 bài — chưa đủ tin cậy”.

**API:**

```text
GET /api/kols/:id/posting-pattern?from=YYYY-MM-DD&to=YYYY-MM-DD&tz=Asia/Ho_Chi_Minh
```

Response:

```json
{
  "buckets": [
    { "weekday": 1, "hour": 20, "posts": 4, "medianViews": 420, "medianEr": 0.045 }
  ],
  "byHour": [{ "hour": 20, "posts": 4, "medianViews": 420 }],
  "byWeekday": [{ "weekday": 1, "posts": 4, "medianViews": 420 }],
  "cadence": { "postsPerWeek": 2.1, "avgGapHours": 74, "maxGapDays": 9 },
  "sampleSize": 17
}
```

**Lưu ý:** đây là tương quan, không phải nhân quả. Phải hiển thị sample size và cảnh báo khi <20 bài.

### P1 — Follower & total likes growth

**Màn hình:** KOL detail → tab “Tăng trưởng”.

**Dữ liệu:**

- `kol_snapshot_daily` theo ngày.
- `kol_metrics_daily.growth_7d/growth_30d`.

**Hiển thị:**

- Line chart follower 30/90/365 ngày.
- Line chart total_likes 30/90/365 ngày.
- Delta 7/30 ngày.
- Đánh dấu ngày có bài mới (optional).
- Data maturity badge.

**API:**

```text
GET /api/kols/:id/growth?metric=followers|total_likes&from=...&to=...
```

**Lưu ý:** chỉ có từ ngày bắt đầu tracking; không backfill được quá khứ.

### P2 — Hot-post watch + engagement curve

**Vấn đề:** watchlist 24h chỉ cho biết bài tăng bao nhiêu mỗi ngày, không đủ để xem 1h/3h/24h.

**Giải pháp:**

- Khi watchlist phát hiện bài mới, tự thêm bài đó vào watchlist `kind=content`.
- Interval 1–3 giờ trong 48 giờ đầu.
- Sau 48h: pause/remove hot watch.
- Lưu `hot_watch` state để tránh trùng.

**Schema đề xuất:**

```sql
CREATE TABLE hot_watch (
  id uuid PRIMARY KEY,
  video_id uuid NOT NULL REFERENCES video(id),
  kol_id uuid NOT NULL REFERENCES kol(id),
  watchlist_id uuid,
  interval_minutes int NOT NULL DEFAULT 180,
  started_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'active',
  UNIQUE (video_id)
);
```

**Snapshot dày:**

- Hiện `video_snapshot_daily` chỉ 1 dòng/ngày.
- Thêm bảng `video_snapshot` (timestamp) hoặc dùng raw dtk `content_snapshots` join theo giờ.
- Đề xuất app table:

```sql
CREATE TABLE video_snapshot (
  video_id uuid NOT NULL REFERENCES video(id),
  captured_at timestamptz NOT NULL,
  views bigint,
  likes bigint,
  comments bigint,
  shares bigint,
  saves bigint,
  PRIMARY KEY (video_id, captured_at)
);
```

**API:**

```text
POST /api/videos/:id/hot-watch
{ "hours": 48, "intervalMinutes": 180 }

GET /api/videos/:id/engagement-curve?bucket=hour|day
```

**Request budget:**

- 48h / 3h = 16 lần/bài.
- 100 bài mới/ngày × 16 = 1.600 request/48h.
- 1 identity ~3.7 giờ; 3 identity ~1.2 giờ.
- Chỉ bật cho KOL/bài quan trọng nếu >100 bài/ngày.

### P2 — Comment timeline (optional)

**Dữ liệu:**

- Comment `created_at`.
- Post `created_at`.

**Phân tích:**

- Comment đầu tiên sau bao lâu.
- Tỉ lệ comment trong 1h/6h/24h.
- Khung giờ comment nhiều.

**Schema đề xuất:**

```sql
CREATE TABLE video_comment (
  id uuid PRIMARY KEY,
  video_id uuid NOT NULL REFERENCES video(id),
  comment_id text NOT NULL UNIQUE,
  parent_id text,
  text text,
  author_handle text,
  likes int,
  replies int,
  created_at timestamptz,
  captured_at timestamptz NOT NULL DEFAULT now()
);
```

**Lưu ý:** comment tốn 1 request/page; chỉ crawl bài quan trọng.

### P3 — Data maturity label

**Mục tiêu:** không hiển thị trend khi chưa đủ dữ liệu.

| Tracking days | Label | Ý nghĩa |
|---:|---|---|
| <30 | `insufficient` | Chưa kết luận |
| 30–90 | `provisional` | Tạm được |
| 90–180 | `reliable` | Đủ tin cậy |
| 180–365 | `strong` | Tốt |
| >365 | `annual` | Báo cáo năm |

**API:** trả `dataMaturity` trong KOL detail/metrics.

## 5. UI đề xuất

KOL detail thêm tab:

```text
Tổng quan | Bài đăng | Thời gian đăng | Tăng trưởng | Booking
```

- **Thời gian đăng:** heatmap + cadence + sample size.
- **Tăng trưởng:** follower + total_likes + delta + maturity.
- **Bài đăng:** thêm cột “giờ đăng”, filter theo giờ/thứ.
- **Video detail:** engagement curve 1h/3h/6h/24h/48h; nút “Hot watch”.

## 6. Request budget / giới hạn

| Tính năng | Request | Ghi chú |
|---|---:|---|
| Posting heatmap | 0 | Chỉ đọc DB app |
| Growth charts | 0 | Chỉ đọc DB app |
| Hot watch 1 bài/48h/3h | 16 | + 1 request/lần watch |
| Hot watch 100 bài/ngày | 1.600/48h | Chỉ bật cho bài quan trọng |
| Comment 1 page/bài | 1 | Tùy nhu cầu |

Không bật hot watch 15 phút cho toàn bộ 100 KOL; sẽ tốn pool và dễ bị chặn.

## 7. Thứ tự triển khai

1. **P1**: posting heatmap + follower/total likes growth (dùng data sẵn có, không tốn request).
2. **P1**: data maturity label.
3. **P2**: hot-post watch + `video_snapshot` + engagement curve.
4. **P2**: comment timeline (optional).
5. **P3**: best-time recommendation có confidence.

## 8. Acceptance criteria

- [ ] Heatmap 7×24 hiển thị đúng, có sample size.
- [ ] Chart follower/total_likes 30/90/365 ngày.
- [ ] Data maturity label hiển thị ở KOL detail.
- [ ] Bài mới tự hot watch 48h, interval 3h, không trùng.
- [ ] Engagement curve có mốc 1h/3h/6h/24h/48h.
- [ ] Hot watch tự dừng sau 48h.
- [ ] Comment timeline (nếu bật) hiển thị comment đầu tiên sau bao lâu.
- [ ] Không vượt request budget đã chốt.

## 9. Liên quan

- `docs/04-data-model.md` — schema hiện tại.
- `docs/11-capacity-and-history-plan.md` — capacity 100 KOL, backfill 400 bài.
- `HANDOFF.md` — trạng thái bàn giao.
