# 05 — KOL growth, cadence & durability analytics

## Mục tiêu

Cho brand cơ sở đánh giá:
- Kênh đang phát triển nhanh hay chậm?
- Có duy trì được hiệu suất không?
- Đăng bài có đều không?
- View tích lũy nhanh hay chậm, giữ được bao lâu?
- Xu hướng 30/90 ngày.

## Nguyên tắc

- Chỉ dùng dữ liệu dtk tự tracking; không bịa watch-time/retention.
- “Độ bền view” là **proxy** từ chuỗi snapshot, không phải retention thật của TikTok.
- Mọi công thức ghi trong response/UI để brand hiểu.

## API

`GET /api/kols/:id/analytics`

```json
{
  "growth": {
    "series": [{ "day": "2026-06-16", "followers": 1000000, "ma7": 1001000, "ma30": 995000 }],
    "growth7d": 0.02, "growth30d": 0.08, "growth90d": 0.15,
    "avgDailyGrowth30": 0.0025, "positiveDays30": 18,
    "volatility30": 0.004, "trend": "up",
    "startDay": "2026-06-16", "endDay": "2026-12-12"
  },
  "cadence": {
    "posts7d": 8, "posts30d": 30, "posts90d": 80,
    "postsPerWeek30": 7, "avgGapDays30": 1.0, "maxGapDays30": 4.0,
    "lastPostAt": "...", "daysSinceLastPost": 1.2,
    "weekly": [{ "week": "2026-09-21", "posts": 6 }]
  },
  "durability": {
    "sampleVideos": 6, "halfLifeDays": 4.1,
    "day1Share": 0.29, "day3Share": 0.43, "day7Share": 0.64,
    "curve": [{ "day": 1, "share": 0.29 }]
  },
  "consistency": { "viewCv30": 1.47, "erCv30": 0.6, "score": 0 },
  "performance": {
    "series": [{ "day": "...", "medianViews30": 100000, "erMedian30": 0.03 }],
    "medianViewsTrend": "up", "erTrend": "flat"
  }
}
```

## Công thức

- Growth Nd = (follower hiện tại − follower N ngày trước) / follower N ngày trước.
- Avg daily growth 30d = (follower cuối / follower đầu)^(1/30) − 1.
- Volatility 30d = stdev daily returns 30 ngày.
- Cadence:
  - posts/week = posts30 / 30 × 7.
  - gap = khoảng cách ngày giữa các bài trong 30 ngày.
- Durability:
  - final views = snapshot cuối trong 30 ngày.
  - share(day d) = views(day d) / final views.
  - half-life = ngày đầu tiên share ≥ 50%, nội suy giữa 2 mốc.
  - curve = trung bình share theo ngày trên các video mẫu.
- Consistency:
  - CV = stdev / mean của views 30 video.
  - score = clamp(1 − viewCv, 0, 1).

## UI

Tab **Phân tích** trong KOL detail:
- Chart follower + MA7/MA30.
- Cards growth 7/30/90, avg daily, positive days, volatility, trend.
- Chart nhịp đăng 12 tuần.
- Cards posts/30d, posts/week, gap TB, gap max, last post.
- Chart độ bền view + cards half-life, day1/3/7 share, sample.
- Trend median views/ER + consistency.

Dashboard:
- Scatter **Growth 30d × độ đều**.
- Ranking theo Growth 7d/30d.
- KOL list hiển thị Growth 7d/30d.
- Compare có Growth 30d.

## Non-goals

- Không có watch-time, completion rate, replay, audience retention thật.
- Không có demographics.
- Không suy đoán lịch sử trước ngày tracking.

## Acceptance

- KOL có ≥3 snapshot/video → durability có curve + half-life.
- KOL không đủ mẫu → trả `sampleVideos=0`, UI empty/—.
- Growth 90d null nếu chưa đủ 90 ngày.
- UI không crash khi series rỗng.
