# 04 — Data model

## 1. Nguyên tắc

- ID nội bộ dùng `uuid`; ID nền tảng dùng `text` (aweme_id 19 chữ số vượt JS safe integer).
- Thời gian lưu `timestamptz` UTC; báo cáo theo `Asia/Ho_Chi_Minh`.
- Metric thiếu dữ liệu là `NULL`, không phải `0`.
- Daily rollup là bảng chính cho dashboard; raw snapshot giữ trong dtk.
- Không lưu PII quá mức cần thiết.

## 2. ERD mức cao

```text
app_user ──< refresh_token
app_user ──< audit_log

tag ──< kol_tag >── kol
kol ──< kol_snapshot_daily
kol ──< kol_metrics_daily
kol ──< video
video ──< video_snapshot_daily

campaign ──< booking >── kol
kol ──< booking
kol ──< alert
```

## 3. Bảng

### 3.1. `app_user`

```sql
CREATE TABLE app_user (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email           text NOT NULL UNIQUE,
  password_hash   text NOT NULL,
  display_name    text NOT NULL,
  role            text NOT NULL CHECK (role IN ('admin','analyst','viewer')),
  is_active       boolean NOT NULL DEFAULT true,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
```

### 3.2. `refresh_token`

```sql
CREATE TABLE refresh_token (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  token_hash  text NOT NULL UNIQUE,
  expires_at  timestamptz NOT NULL,
  revoked_at  timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_refresh_token_user ON refresh_token(user_id);
```

### 3.3. `kol`

```sql
CREATE TABLE kol (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  platform        text NOT NULL DEFAULT 'tiktok',
  sec_uid         text NOT NULL,
  author_uid      text,                 -- numeric uid từ TikTok
  unique_id       text,                 -- handle, có thể đổi
  nickname        text NOT NULL,
  bio             text,
  avatar_url      text,
  web_url         text,
  verified        boolean NOT NULL DEFAULT false,
  region          text,
  niche           text,                 -- food, beauty, mom-baby, ...
  tier            text CHECK (tier IN ('nano','micro','mid','macro','mega')),
  status          text NOT NULL DEFAULT 'active'
                  CHECK (status IN ('active','paused','archived','pending_resolve')),
  contact_name    text,
  contact_channel text,                 -- zalo, telegram, email, phone
  contact_value   text,
  rate_quote      numeric(14,2),
  currency        text DEFAULT 'VND',
  watchlist_id    uuid,                 -- id bên dtk
  sync_enabled    boolean NOT NULL DEFAULT true,
  first_seen_at   timestamptz NOT NULL DEFAULT now(),
  last_seen_at    timestamptz,
  notes           text,
  created_by      uuid REFERENCES app_user(id),
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (platform, sec_uid)
);
CREATE INDEX ix_kol_status ON kol(status);
CREATE INDEX ix_kol_niche ON kol(niche);
CREATE INDEX ix_kol_author_uid ON kol(platform, author_uid);
CREATE INDEX ix_kol_unique_id ON kol(platform, unique_id);
```

### 3.4. `tag` và `kol_tag`

```sql
CREATE TABLE tag (
  id    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name  text NOT NULL UNIQUE,
  color text
);

CREATE TABLE kol_tag (
  kol_id uuid NOT NULL REFERENCES kol(id) ON DELETE CASCADE,
  tag_id uuid NOT NULL REFERENCES tag(id) ON DELETE CASCADE,
  PRIMARY KEY (kol_id, tag_id)
);
```

### 3.5. `kol_snapshot_daily`

```sql
CREATE TABLE kol_snapshot_daily (
  kol_id        uuid NOT NULL REFERENCES kol(id) ON DELETE CASCADE,
  day           date NOT NULL,
  followers     bigint,
  following     bigint,
  total_likes   bigint,
  video_count   bigint,
  source_ts     timestamptz NOT NULL,
  PRIMARY KEY (kol_id, day)
);
CREATE INDEX ix_kol_snapshot_day ON kol_snapshot_daily(day);
```

`source_ts` là thời điểm snapshot mới nhất trong ngày. Nếu một ngày có nhiều snapshot, lấy bản mới nhất.

### 3.6. `video`

```sql
CREATE TABLE video (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kol_id          uuid NOT NULL REFERENCES kol(id) ON DELETE CASCADE,
  platform        text NOT NULL DEFAULT 'tiktok',
  video_id        text NOT NULL,
  description     text,
  created_at      timestamptz,          -- thời gian đăng
  duration_ms     integer,
  cover_url       text,
  web_url         text NOT NULL,
  music_title     text,
  hashtags        text[] NOT NULL DEFAULT '{}',
  is_pinned       boolean NOT NULL DEFAULT false,
  availability    text NOT NULL DEFAULT 'live'
                  CHECK (availability IN ('live','deleted','private','unknown')),
  first_seen_at   timestamptz NOT NULL DEFAULT now(),
  last_seen_at    timestamptz,
  UNIQUE (platform, video_id)
);
CREATE INDEX ix_video_kol_created ON video(kol_id, created_at DESC);
CREATE INDEX ix_video_created ON video(created_at DESC);
```

### 3.7. `video_snapshot_daily`

```sql
CREATE TABLE video_snapshot_daily (
  video_id    uuid NOT NULL REFERENCES video(id) ON DELETE CASCADE,
  day         date NOT NULL,
  views       bigint,
  likes       bigint,
  comments    bigint,
  shares      bigint,
  saves       bigint,
  source_ts   timestamptz NOT NULL,
  PRIMARY KEY (video_id, day)
);
CREATE INDEX ix_video_snapshot_day ON video_snapshot_daily(day);
```

### 3.8. `kol_metrics_daily`

```sql
CREATE TABLE kol_metrics_daily (
  kol_id              uuid NOT NULL REFERENCES kol(id) ON DELETE CASCADE,
  day                 date NOT NULL,
  followers           bigint,
  growth_7d           numeric(10,6),
  growth_30d          numeric(10,6),
  median_views_30     bigint,
  mean_views_30       bigint,
  er_median_30        numeric(10,6),
  comment_rate_30     numeric(10,6),
  save_rate_30        numeric(10,6),
  consistency_30      numeric(10,6),
  outlier_ratio_30    numeric(10,6),
  posting_freq_28     numeric(10,2),
  score               numeric(6,2),
  rank_niche          integer,
  PRIMARY KEY (kol_id, day)
);
CREATE INDEX ix_kol_metrics_day ON kol_metrics_daily(day);
CREATE INDEX ix_kol_metrics_score ON kol_metrics_daily(day, score DESC);
```

### 3.9. `campaign`

```sql
CREATE TABLE campaign (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  product     text,
  objective   text,
  budget      numeric(14,2),
  currency    text DEFAULT 'VND',
  start_date  date,
  end_date    date,
  status      text NOT NULL DEFAULT 'draft'
              CHECK (status IN ('draft','active','completed','cancelled')),
  created_by  uuid REFERENCES app_user(id),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
```

### 3.10. `booking`

```sql
CREATE TABLE booking (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id       uuid REFERENCES campaign(id) ON DELETE SET NULL,
  kol_id            uuid NOT NULL REFERENCES kol(id),
  status            text NOT NULL DEFAULT 'prospect'
                    CHECK (status IN ('prospect','contacted','negotiating',
                                      'booked','completed','cancelled')),
  contact_channel   text,
  quoted_price      numeric(14,2),
  currency          text DEFAULT 'VND',
  deliverables      text,
  start_date        date,
  end_date          date,
  result_views      bigint,
  result_engagement bigint,
  result_notes      text,
  created_by        uuid REFERENCES app_user(id),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_booking_kol ON booking(kol_id);
CREATE INDEX ix_booking_campaign ON booking(campaign_id);
CREATE INDEX ix_booking_status ON booking(status);
```

### 3.11. `alert`

```sql
CREATE TABLE alert (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type        text NOT NULL,
  severity    text NOT NULL CHECK (severity IN ('info','warning','critical')),
  kol_id      uuid REFERENCES kol(id) ON DELETE CASCADE,
  video_id    uuid REFERENCES video(id) ON DELETE CASCADE,
  message     text NOT NULL,
  payload     jsonb,
  status      text NOT NULL DEFAULT 'open'
              CHECK (status IN ('open','acknowledged','resolved')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
CREATE INDEX ix_alert_open ON alert(status, created_at DESC);
```

### 3.12. `sync_state`

```sql
CREATE TABLE sync_state (
  source        text PRIMARY KEY,       -- snapshots, archive, metrics, alerts
  watermark_ts  timestamptz,
  last_run_at   timestamptz,
  last_ok_at    timestamptz,
  status        text NOT NULL DEFAULT 'idle'
                CHECK (status IN ('idle','running','ok','failed')),
  error         text,
  updated_at    timestamptz NOT NULL DEFAULT now()
);
```

### 3.13. `audit_log`

```sql
CREATE TABLE audit_log (
  id          bigserial PRIMARY KEY,
  actor_id    uuid REFERENCES app_user(id),
  action      text NOT NULL,
  entity      text NOT NULL,
  entity_id   text,
  before      jsonb,
  after       jsonb,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_audit_entity ON audit_log(entity, entity_id, created_at DESC);
```

### 3.14. `setting`

```sql
CREATE TABLE setting (
  key         text PRIMARY KEY,
  value       jsonb NOT NULL,
  updated_by  uuid REFERENCES app_user(id),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
```

## 4. Mapping từ dtk

| App table | Nguồn dtk | Khóa join | Ghi chú |
|---|---|---|---|
| `kol` | `archived_authors` + profile REST | `author_uid = uid` | `sec_uid` lấy từ profile |
| `kol_snapshot_daily` | `content_snapshots` (`content_type='user'`) | `author_uid = content_id` | Lấy snapshot mới nhất/ngày |
| `video` | `archived_contents` | `video_id = content_id` | `kol_id` qua `author_uid` |
| `video_snapshot_daily` | `content_snapshots` (`content_type='video'`) | `video_id = content_id` | Lấy snapshot mới nhất/ngày |
| `kol.watchlist_id` | `watchlist` | `sec_uid = target_id` | Interval, enabled, last_error |
| `sync_state` | — | — | App tự ghi |

### 4.1. SQL lấy snapshot mới nhất mỗi ngày

```sql
-- Video daily (ví dụ 90 ngày gần nhất)
SELECT DISTINCT ON (s.content_id, (s.ts AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)
       s.content_id,
       (s.ts AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day,
       s.play_count, s.digg_count, s.comment_count,
       s.share_count, s.collect_count, s.ts
FROM content_snapshots s
WHERE s.platform = 'tiktok'
  AND s.content_type = 'video'
  AND s.ts >= now() - interval '90 days'
ORDER BY s.content_id,
         (s.ts AT TIME ZONE 'Asia/Ho_Chi_Minh')::date,
         s.ts DESC;
```

```sql
-- Author daily
SELECT DISTINCT ON (s.content_id, (s.ts AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)
       s.content_id,
       (s.ts AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day,
       s.follower_count, s.digg_count AS total_likes, s.ts
FROM content_snapshots s
WHERE s.platform = 'tiktok'
  AND s.content_type = 'user'
  AND s.ts >= now() - interval '90 days'
ORDER BY s.content_id,
         (s.ts AT TIME ZONE 'Asia/Ho_Chi_Minh')::date,
         s.ts DESC;
```

### 4.2. SQL lấy bài mới của KOL

```sql
SELECT c.content_id, c.title, c.description, c.platform_created_at,
       c.duration_ms, c.tags, c.cover_url, c.web_url, c.availability
FROM archived_contents c
JOIN kol k ON k.author_uid = c.author_uid AND k.platform = c.platform
WHERE k.id = $1
ORDER BY c.platform_created_at DESC
LIMIT 50;
```

## 5. Định nghĩa metric

### 5.1. Per video

| Metric | Công thức | Ghi chú |
|---|---|---|
| `views` | `play_count` | NULL nếu không có |
| `likes` | `digg_count` | |
| `comments` | `comment_count` | |
| `shares` | `share_count` | |
| `saves` | `collect_count` | |
| `er` | `(likes + comments + shares) / views` | NULL nếu views NULL/0 |
| `comment_rate` | `comments / views` | |
| `save_rate` | `saves / views` | |
| `share_rate` | `shares / views` | |

### 5.2. Per KOL (30 bài gần nhất)

| Metric | Công thức |
|---|---|
| `median_views_30` | `percentile_cont(0.5)` của views |
| `mean_views_30` | `avg(views)` |
| `er_median_30` | `percentile_cont(0.5)` của ER từng bài |
| `comment_rate_30` | median comment_rate |
| `save_rate_30` | median save_rate |
| `consistency_30` | `count(views >= 0.5 * median_views_30) / count(*)` |
| `outlier_ratio_30` | `max(views) / median_views_30` |
| `posting_freq_28` | `count(posts 28 ngày) / 4` |
| `growth_7d` | `(followers_t - followers_t-7) / followers_t-7` |
| `growth_30d` | `(followers_t - followers_t-30) / followers_t-30` |

### 5.3. Composite score

```text
score = 100 * (
  0.35 * percentile(er_median_30)
+ 0.25 * percentile(median_views_30)
+ 0.20 * percentile(growth_30d)
+ 0.10 * percentile(consistency_30)
+ 0.10 * percentile(posting_freq_28)
)
```

- Percentile tính trong cùng `niche` (và cùng `tier` nếu muốn).
- KOL thiếu metric: percentile = 0.5 (neutral), không phạt nặng.
- Trọng số lưu trong `setting` để chỉnh không cần deploy.

### 5.4. Tier theo follower

| Tier | Follower |
|---|---|
| nano | < 10K |
| micro | 10K–50K |
| mid | 50K–500K |
| macro | 500K–2M |
| mega | > 2M |

## 6. Data quality rules

1. Không ghi `0` khi nguồn trả NULL.
2. Một ngày chỉ có một row daily; upsert theo `(id, day)`.
3. Snapshot mới nhất trong ngày thắng; nếu `source_ts` cũ hơn row hiện có, bỏ qua.
4. Video không còn trong archive → set `availability` theo dtk, không xóa.
5. KOL không còn trong watchlist → set `sync_enabled=false`, giữ dữ liệu.
6. ER chỉ tính khi `views > 0`; nếu `views < 100`, đánh dấu `low_sample` (không hiển thị score).
7. Bài pinned có thể làm lệch median; MVP giữ nhưng hiển thị badge "pinned".

## 7. Index và hiệu năng

- Dashboard 50 KOL × 365 ngày ≈ 18K daily rows → rất nhẹ.
- Video 50 KOL × 20 bài/tháng × 12 ≈ 12K rows/năm → nhẹ.
- Snapshot raw 50 × 20 × 365 ≈ 365K rows/năm → Timescale xử lý tốt.
- Index chính: `(kol_id, day)`, `(video_id, day)`, `(day, score DESC)`.
- Nếu chậm, tạo materialized view `mv_kol_latest` refresh mỗi giờ.

## 8. Retention

| Bảng | Giữ | Ghi chú |
|---|---|---|
| `content_snapshots` (dtk) | Vĩnh viễn | Nén sau 7 ngày |
| `kol_snapshot_daily` | 36 tháng | Đủ so sánh năm |
| `video_snapshot_daily` | 36 tháng | |
| `kol_metrics_daily` | 36 tháng | |
| `video` | Vĩnh viễn | Metadata nhẹ |
| `booking`, `campaign` | Vĩnh viễn | Lịch sử kinh doanh |
| `alert` | 12 tháng | |
| `audit_log` | 24 tháng | |
| `refresh_token` | 7 ngày sau hết hạn | Dọn định kỳ |

## 9. Migration strategy

- Kysely migrations, đánh số `001_init`, `002_booking`, ...
- Mỗi migration idempotent nếu có thể.
- Không sửa migration đã chạy; tạo migration mới.
- CI chạy migration trên Postgres tạm + seed 10 KOL để test.
