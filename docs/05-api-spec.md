# 05 — API spec

Base URL: `/api`
Auth: Bearer access token (JWT), refresh cookie httpOnly.
Content-Type: `application/json` (trừ export CSV).
Timezone: trả ISO-8601 UTC; frontend format theo `Asia/Ho_Chi_Minh`.

## 1. Quy ước

### 1.1. Response thành công

```json
{
  "data": { },
  "meta": { "requestId": "..." }
}
```

Danh sách:

```json
{
  "data": [ ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 50,
    "requestId": "..."
  }
}
```

### 1.2. Response lỗi

```json
{
  "error": {
    "code": "KOL_NOT_FOUND",
    "message": "Không tìm thấy KOL",
    "details": { "id": "..." },
    "requestId": "..."
  }
}
```

### 1.3. Mã lỗi

| HTTP | Code | Nghĩa |
|---:|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu đầu vào sai |
| 401 | `UNAUTHENTICATED` | Thiếu/hết token |
| 403 | `FORBIDDEN` | Không đủ quyền |
| 404 | `NOT_FOUND` | Không tìm thấy |
| 409 | `CONFLICT` | Trùng `sec_uid`, trùng booking |
| 422 | `DTK_RESOLVE_FAILED` | Không resolve được KOL |
| 502 | `DTK_UNAVAILABLE` | dtk API lỗi/timeout |
| 503 | `SYNC_UNAVAILABLE` | Sync đang lỗi |
| 429 | `RATE_LIMITED` | Quá nhiều request |

### 1.4. Phân trang

- `page` (default 1), `limit` (default 20, max 100).
- Với export: streaming CSV, không phân trang.

### 1.5. Role

| Role | Quyền |
|---|---|
| `viewer` | Đọc dashboard, KOL, video, booking |
| `analyst` | viewer + export + tạo/sửa booking + notes |
| `admin` | analyst + quản lý user, settings, sync, xóa |

## 2. Auth

### `POST /api/auth/login`

```json
{ "email": "a@b.com", "password": "..." }
```

```json
{
  "data": {
    "accessToken": "...",
    "user": { "id": "...", "email": "...", "displayName": "...", "role": "admin" }
  }
}
```

Refresh token set qua cookie `refresh_token` (httpOnly, secure, sameSite=lax, path=/api/auth).

### `POST /api/auth/refresh`

Không body; đọc cookie; trả access token mới.

### `POST /api/auth/logout`

Revoke refresh token, clear cookie.

### `GET /api/auth/me`

Trả user hiện tại.

## 3. KOL

### `GET /api/kols`

Query:

| Param | Kiểu | Mô tả |
|---|---|---|
| `q` | string | Tìm nickname/handle |
| `niche` | string | Lọc niche |
| `tier` | string | nano/micro/mid/macro/mega |
| `status` | string | active/paused/archived/pending_resolve |
| `minFollowers` | number | |
| `maxFollowers` | number | |
| `minEr` | number | 0–1 |
| `minGrowth7d` | number | -1..1 |
| `sort` | string | `followers`, `er`, `growth7d`, `medianViews`, `score`, `lastSeen` |
| `order` | string | `asc`, `desc` |
| `page`, `limit` | number | |

Response item:

```json
{
  "id": "uuid",
  "handle": "abc",
  "nickname": "ABC",
  "avatarUrl": "...",
  "niche": "food",
  "tier": "micro",
  "status": "active",
  "followers": 125000,
  "growth7d": 0.032,
  "medianViews30": 45000,
  "erMedian30": 0.081,
  "score": 78.5,
  "lastSeenAt": "2026-12-10T01:00:00Z"
}
```

### `POST /api/kols`

Body:

```json
{
  "input": "@abc",
  "niche": "food",
  "tags": ["hanoi", "review"],
  "autoWatch": true,
  "backfillPages": 5
}
```

`input` nhận handle, link profile, hoặc `secUid`.

Flow:
1. Resolve qua dtk.
2. Upsert `kol`.
3. Add watchlist 24h.
4. Optional backfill.
5. Trả KOL.

Response `201`:

```json
{
  "data": {
    "id": "uuid",
    "secUid": "MS4wLjAB...",
    "authorUid": "7123...",
    "handle": "abc",
    "nickname": "ABC",
    "followers": 125000,
    "watchlistId": "uuid",
    "backfillTaskId": "uuid"
  }
}
```

Lỗi:
- `422 DTK_RESOLVE_FAILED` nếu không tìm thấy profile.
- `409 CONFLICT` nếu đã tồn tại.

### `POST /api/kols/import`

Import hàng loạt từ CSV. Frontend đọc file và gửi theo lô để tránh quá tải dtk.

Body:

```json
{
  "csv": "handle,name,niche,tier,notes\n@abc,ABC,beauty,mid,ghi chú",
  "offset": 0,
  "batchSize": 10,
  "niche": "beauty",
  "tags": ["colorkey"],
  "autoWatch": true,
  "backfillPages": 0
}
```

- Cột bắt buộc: `handle` hoặc `tiktok_url` (alias: `username`, `url`, `profile_url`, `link`).
- Cột tuỳ chọn: `name`, `niche`, `tier` (`nano|micro|mid|macro|mega`), `notes`.
- `batchSize` tối đa 25; frontend dùng 10.
- `backfillPages` mặc định 0 — watchlist tự thu thập trong 24h. Tối đa 5.
- Mỗi dòng được xử lý độc lập: dòng lỗi không làm hỏng cả lô.

Response:

```json
{
  "data": {
    "totalRows": 200,
    "offset": 0,
    "processed": 10,
    "imported": 8,
    "skipped": 1,
    "failed": 1,
    "hasMore": true,
    "results": [
      { "line": 2, "input": "@abc", "status": "imported", "kolId": "uuid", "handle": "abc" },
      { "line": 3, "input": "@abc", "status": "skipped", "error": "KOL đã tồn tại" }
    ]
  }
}
```

`hasMore=false` khi đã xử lý hết `totalRows`.

### `GET /api/kols/:id`

Trả profile đầy đủ + trạng thái watchlist + metrics mới nhất.

### `PATCH /api/kols/:id`

Body cho phép:

```json
{
  "nickname": "...",
  "niche": "beauty",
  "tier": "mid",
  "status": "paused",
  "contactName": "...",
  "contactChannel": "zalo",
  "contactValue": "...",
  "rateQuote": 5000000,
  "currency": "VND",
  "notes": "..."
}
```

Nếu `status` đổi sang `paused`, app gọi dtk pause watchlist. Sang `active`, resume.

### `DELETE /api/kols/:id`

Soft archive: set `status=archived`, pause watchlist, giữ dữ liệu. Query `?hard=true` chỉ admin mới xóa cứng (cascade).

### `POST /api/kols/:id/refresh`

Trigger một lần fetch mới (profile + posts) qua dtk. Trả `taskId`.

### `POST /api/kols/:id/backfill`

Body:

```json
{ "pages": 5 }
```

Trả `taskId`; theo dõi qua `GET /api/sync/tasks/:taskId`.

### `GET /api/kols/:id/metrics`

Query:

| Param | Default | Mô tả |
|---|---|---|
| `from` | 90 ngày trước | `YYYY-MM-DD` |
| `to` | hôm nay | |
| `granularity` | `day` | `day`, `week` |

Response:

```json
{
  "data": {
    "kolId": "uuid",
    "series": [
      {
        "day": "2026-12-01",
        "followers": 120000,
        "growth7d": 0.02,
        "medianViews30": 42000,
        "erMedian30": 0.079,
        "score": 76.1
      }
    ]
  }
}
```

### `GET /api/kols/:id/videos`

Query: `from`, `to`, `sort` (`createdAt`, `views`, `er`), `order`, `page`, `limit`.

Response item:

```json
{
  "id": "uuid",
  "videoId": "7300...",
  "description": "...",
  "createdAt": "2026-12-01T10:00:00Z",
  "views": 45000,
  "likes": 3200,
  "comments": 120,
  "shares": 80,
  "saves": 60,
  "er": 0.0755,
  "coverUrl": "...",
  "webUrl": "..."
}
```

### `GET /api/kols/compare?ids=a,b,c`

Trả metrics mới nhất + series 30 ngày cho 2–5 KOL.

## 4. Video

### `GET /api/videos/:id`

Metadata + snapshot mới nhất.

### `GET /api/videos/:id/metrics`

Query `from`, `to`; trả series view/like/comment/share/save.

### `GET /api/videos/:id/comments`

Query `cursor`, `limit`; trả comment đã crawl (nếu có). MVP có thể trả `501 NOT_IMPLEMENTED`.

## 5. Dashboard

### `GET /api/dashboard/summary`

```json
{
  "data": {
    "totalKols": 50,
    "activeKols": 47,
    "totalFollowers": 12500000,
    "avgEr": 0.072,
    "newVideos7d": 210,
    "openAlerts": 3,
    "lastSyncAt": "2026-12-10T04:15:00Z"
  }
}
```

### `GET /api/dashboard/top-movers`

Query `metric` (`followers`, `er`, `medianViews`), `window` (`7d`, `30d`), `limit`.

### `GET /api/dashboard/new-videos`

Query `hours` (default 24), `limit`.

### `GET /api/dashboard/alerts`

Query `status`, `severity`, `limit`.

## 6. Booking và campaign

### `GET /api/campaigns`

List campaign + số booking theo trạng thái.

### `POST /api/campaigns`

```json
{
  "name": "Tết 2027",
  "product": "Bánh kẹo",
  "objective": "awareness",
  "budget": 100000000,
  "currency": "VND",
  "startDate": "2027-01-05",
  "endDate": "2027-01-25"
}
```

### `GET /api/bookings`

Query: `campaignId`, `kolId`, `status`, `page`, `limit`.

### `POST /api/bookings`

```json
{
  "campaignId": "uuid",
  "kolId": "uuid",
  "status": "prospect",
  "contactChannel": "zalo",
  "quotedPrice": 5000000,
  "currency": "VND",
  "deliverables": "1 video review 60s",
  "startDate": "2027-01-10",
  "endDate": "2027-01-15"
}
```

### `PATCH /api/bookings/:id`

Cho phép đổi `status`, `quotedPrice`, `deliverables`, `startDate`, `endDate`, `resultViews`, `resultEngagement`, `resultNotes`.

Khi chuyển `completed`, bắt buộc `resultViews` và `resultEngagement` (validation).

### `GET /api/bookings/pipeline`

Trả kanban:

```json
{
  "data": {
    "prospect": [ ],
    "contacted": [ ],
    "negotiating": [ ],
    "booked": [ ],
    "completed": [ ],
    "cancelled": [ ]
  }
}
```

## 7. Tag, setting, sync

### `GET /api/tags`, `POST /api/tags`, `DELETE /api/tags/:id`

Quản lý tag.

### `GET /api/settings/scoring`, `PUT /api/settings/scoring`

```json
{
  "weights": {
    "er": 0.35,
    "medianViews": 0.25,
    "growth": 0.20,
    "consistency": 0.10,
    "cadence": 0.10
  },
  "minViewsForScore": 100
}
```

### `GET /api/sync/status`

```json
{
  "data": {
    "snapshots": { "status": "ok", "watermark": "...", "lagSeconds": 120 },
    "archive": { "status": "ok", "watermark": "..." },
    "metrics": { "status": "ok", "lastRunAt": "..." },
    "watchlist": { "total": 50, "failing": 1 }
  }
}
```

### `POST /api/sync/run`

Admin only. Body `{ "job": "snapshots" | "archive" | "metrics" | "alerts" | "all" }`.

### `GET /api/sync/tasks/:taskId`

Trả trạng thái task dtk (proxy qua app).

## 8. Export

### `GET /api/export/kols.csv`

Query giống `GET /api/kols`. Trả CSV UTF-8 BOM.

Cột: `handle, nickname, niche, tier, status, followers, growth_7d, median_views_30, er_median_30, score, last_seen_at`.

### `GET /api/export/videos.csv`

Query: `kolId`, `from`, `to`. Cột: `kol_handle, video_id, created_at, views, likes, comments, shares, saves, er`.

### `GET /api/export/snapshots.csv`

Query: `kolId`, `videoId`, `from`, `to`. Cột daily.

## 9. Health

### `GET /api/health`

Không auth. Trả:

```json
{
  "status": "ok",
  "db": "ok",
  "dtk": "ok",
  "redis": "ok",
  "version": "0.1.0"
}
```

## 10. Ví dụ lỗi resolve

```json
{
  "error": {
    "code": "DTK_RESOLVE_FAILED",
    "message": "Không tìm thấy profile TikTok",
    "details": {
      "input": "@khongtontai",
      "dtkTaskId": "...",
      "dtkError": "NOT_FOUND"
    }
  }
}
```

## 11. Rate limit app API

- 300 req/phút/user (cấu hình).
- Header: `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`.
- 429 `RATE_LIMITED`.

## 12. Idempotency

- `POST /api/kols` idempotent theo `sec_uid`: nếu đã tồn tại, trả `409` kèm `kolId`.
- `POST /api/bookings` không idempotent; frontend disable double submit.
- Sync job dùng upsert theo khóa chính; chạy lại an toàn.
