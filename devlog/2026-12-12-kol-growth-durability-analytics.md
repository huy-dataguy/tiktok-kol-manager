# 2026-12-12 — Growth, cadence & view durability analytics

## Mục tiêu

Bổ sung cơ sở phân tích tốc độ phát triển, độ duy trì, xu hướng, độ đều đặn
và “giữ người xem” (proxy) — không chỉ metrics tức thời.

## Research

Tham khảo benchmark TikTok 2026:
- ER theo follower/views, share/save rate.
- Posting frequency ảnh hưởng views/video và views/tuần.
- Breakout videos (3× hoặc 10× median) là chuyện bình thường.
- Completion/retention thật không có qua public API → dùng proxy từ snapshot.

## Backend

`GET /api/kols/:id/analytics`:

- **Growth**
  - series follower 180 ngày + MA7/MA30.
  - growth 7/30/90d, avg daily 30d.
  - positive days /30, volatility 30d, trend.
- **Cadence**
  - posts 7/30/90d, posts/week.
  - gap TB/max 30d, last post, days since.
  - weekly 12 tuần.
- **Durability (proxy)**
  - lấy tối đa 40 video gần nhất, mỗi video cần ≥3 snapshot.
  - share(day d) = views(day d) / views cuối 30 ngày.
  - half-life = ngày đạt 50% views, nội suy.
  - day1/3/7 share + curve trung bình.
- **Consistency**
  - CV views 30 video, CV ER, score = 1 − CV.
- **Performance**
  - series median views/ER 90 ngày, trend up/flat/down.

Thêm `growth30d`, `consistency30`, `postingFreq28` vào KolSummary.

## Frontend

- Tab **Phân tích** trong KOL detail:
  - chart follower + MA7/MA30.
  - cards growth 7/30/90, avg daily, positive days, volatility.
  - chart nhịp đăng 12 tuần + gap.
  - chart durability + half-life/day1/3/7.
  - trend median views/ER + consistency.
- Dashboard:
  - scatter **Growth 30d × độ đều**.
  - ranking thêm Growth 30d.
- KOL list: Growth 7d/30d.
- Compare: thêm dòng Growth 30d.

## Lưu ý

- “Giữ người xem” là proxy từ tốc độ tích lũy view, **không phải watch-time/retention thật**.
- KOL chưa đủ snapshot → `sampleVideos=0`, UI hiện `—`.
- Growth 90d null nếu chưa đủ 90 ngày tracking.

## Verify

- API `a.ninhh_`: growth30d 7.93%, volatility 0.4%, cadence 4.67 bài/tuần,
  durability 6 mẫu, half-life 4.08 ngày, day7 63.5%.
- Playwright tab Phân tích: 3 chart, 27 metric box, không lỗi JS mới.
- Typecheck/build pass.

## Việc tiếp theo

1. Benchmark line ER/consistency theo ngành.
2. Chart breakout ratio (bài >3× median).
3. Export PDF báo cáo growth/durability.
4. Lưu snapshot lâu hơn để growth 180/365 ngày.
