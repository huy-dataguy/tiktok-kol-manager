# 06 — Benchmarks, breakout, distribution & export

## Mục tiêu

Bổ sung cơ sở so sánh và báo cáo:
- So KOL với trung vị ngành (benchmark).
- Tỷ lệ bài breakout (>3× / >10× median).
- Phân bố view khi so nhiều KOL.
- Export CSV theo bộ lọc; in/PDF.

## Non-goals

- Không có benchmark chính thức của TikTok.
- Không có watch-time/retention thật.
- Không export toàn bộ raw data qua UI.

## 1. Benchmark theo niche

Nguồn: các KOL active cùng `niche`, lấy từ `GET /api/kols?limit=100&niche=...`.

Chỉ số benchmark:
- Median ER 30d.
- Median views 30.
- Median growth 30d.
- Median consistency 30.

Hiển thị:
- Card “So với niche X” trong tab Phân tích.
- Reference line “Median niche” trên chart ER ở tab Tổng quan.
- Nếu <3 KOL cùng niche: vẫn hiện nhưng ghi rõ “mẫu nhỏ”.

## 2. Breakout ratio

Trong `GET /api/kols/:id/analytics`:

```json
"breakout": {
  "sampleVideos": 30,
  "medianViews": 50000,
  "breakout3x": 5,
  "breakout3xRatio": 0.1667,
  "breakout10x": 1,
  "breakout10xRatio": 0.0333,
  "topVideoViews": 1200000
}
```

Công thức:
- Median views của 30 video gần nhất.
- Breakout 3×: views > 3 × median.
- Breakout 10×: views > 10 × median.

UI: 5 metric box trong tab Phân tích.

## 3. Distribution khi so sánh

- Mỗi KOL: lấy 50 video gần nhất.
- Tính P25 / P50 / P75 views.
- Grouped bar chart “Phân bố view 50 bài gần nhất”.

Mục đích: thấy KOL có nhiều bài view cao đều hay chỉ 1–2 bài viral.

## 4. Export CSV

`GET /api/export/kols.csv` nhận cùng filter với `/api/kols`:

```text
q, niche, tier, status,
minFollowers, maxFollowers, minEr, minGrowth7d,
minMedianViews, maxPrice, minScore, shortlisted,
sort, order, page, limit
```

Cột CSV:

```text
handle, nickname, niche, tier, status,
followers, growth_7d, growth_30d, median_views_30,
er_median_30, consistency_30, posting_freq_28,
shortlisted, score, first_seen_at, last_seen_at
```

UI:
- Nút **Export CSV** ở danh sách KOC, dùng đúng filter hiện tại.
- Download qua Bearer token, không public link.

## 5. In / PDF

- Nút **In / PDF** ở KOL detail và Compare.
- Dùng `window.print()`; CSS `@media print` ẩn sidebar/button/tab.
- Người dùng chọn “Save as PDF” trong browser.

## Acceptance

- Benchmark card hiện median niche; chart ER có reference line.
- Breakout 3×/10× khớp dữ liệu video.
- Compare hiện grouped bar P25/P50/P75.
- Export CSV đúng filter + đủ cột mới.
- In/PDF ẩn sidebar và nút, giữ chart/bảng.
