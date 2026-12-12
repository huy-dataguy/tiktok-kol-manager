# 02 — KOL insights + data maturity

## Mục tiêu

Làm hồ sơ KOL hữu ích để quyết định book:
- Top bài theo view/ER.
- Giờ đăng bài (heatmap 7×24).
- Hashtag chủ đạo.
- Nhãn data maturity.

## Non-goals

- Không suy đoán lịch sử follower/tim.
- Không demographics.
- Không comment sentiment trong phase này.

## Data maturity

Nguồn: `kol.first_seen_at`.

| Số ngày track | Nhãn | Tone |
|---|---|---|
| <30 | insufficient | amber |
| 30–90 | provisional | amber |
| 90–180 | reliable | green |
| 180–365 | strong | green |
| >365 | annual | brand |
| null | unknown | default |

Hiển thị ở KOL list + KOL detail.

## API

`GET /api/kols/:id/insights`

```json
{
  "data": {
    "totalVideos": 63,
    "topByViews": [ { "videoId": "...", "description": "...", "views": 230100,
                      "likes": 4278, "er": 0.019, "createdAt": "..." } ],
    "topByEr": [ ... ],
    "hashtags": [ { "tag": "bethibang", "count": 42 } ],
    "heatmap": [ { "weekday": 1, "hour": 20, "count": 7 } ]
  }
}
```

- Lấy tối đa 400 video gần nhất từ `video` + snapshot mới nhất.
- `weekday`: 0=Thứ 2 … 6=Chủ nhật, theo `Asia/Ho_Chi_Minh`.
- `hour`: 0–23.
- Top 5 mỗi loại; hashtag top 20.

## UI

- Tab “Nội dung” trong KOL detail.
- Top bài theo view (bảng nhỏ).
- Hashtag badges.
- Heatmap 7×24, màu theo count.

## Acceptance

- KOL có video → insights có top posts, heatmap, hashtag.
- KOL chưa có video → trả mảng rỗng, UI empty state.
- Data maturity đúng theo `first_seen_at`.
