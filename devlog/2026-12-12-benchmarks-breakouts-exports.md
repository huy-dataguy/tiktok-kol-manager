# 2026-12-12 — Benchmarks, breakout, distribution, export

## Đã làm

### Benchmark theo niche

- Tab Phân tích: card “So với niche X” gồm ER, median views, growth30d,
  consistency, half-life.
- Chart ER ở tab Tổng quan có **ReferenceLine median niche**.
- Nguồn: `/kols?limit=100&niche=...`, tính percentile 50.

### Breakout

`GET /kols/:id/analytics` thêm `breakout`:

- sampleVideos, medianViews.
- breakout3x/ratio, breakout10x/ratio.
- topVideoViews.

UI tab Phân tích: 5 metric box.

### Distribution khi so sánh

- Mỗi KOL lấy 50 video gần nhất.
- Tính P25/P50/P75 views.
- Grouped bar chart “Phân bố view 50 bài gần nhất”.

### Export CSV

- Nút **Export CSV** ở danh sách KOC, dùng đúng filter hiện tại.
- `GET /export/kols.csv` nhận thêm filter:
  q, tier, min/maxFollowers, minEr, minGrowth7d, minMedianViews,
  maxPrice, minScore, shortlisted, sort/order.
- CSV thêm growth_30d, consistency_30, posting_freq_28, shortlisted,
  first_seen_at.
- Download qua Bearer token, không public link.

### In / PDF

- Nút **In / PDF** ở KOL detail và Compare.
- CSS `@media print` ẩn sidebar/button/tab, giữ chart/bảng.

## Verify

- Breakout `a.ninhh_`: median 200.687; 3× = 2 bài (7.69%); 10× = 0;
  top view 1.9M.
- CSV export niche=beauty: đúng 5 dòng + header, đủ cột mới.
- Playwright:
  - Export CSV tải `kols-2026-12-12.csv`.
  - KOL detail có nút In/PDF, breakout card, benchmark card 5 ô.
  - Compare có “Phân bố view 50 bài gần nhất” + In/PDF.
- Typecheck/build/test pass.

## Việc tiếp theo

1. Benchmark theo follower tier (nano/micro/...).
2. Export báo cáo PDF có header/footer brand.
3. Histogram view theo bucket thay vì P25/P50/P75.
