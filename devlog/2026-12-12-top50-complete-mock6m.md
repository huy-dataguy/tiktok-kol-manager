# 2026-12-12 — Top50 hoàn tất + mock 6 tháng cho 50 KOL

## Top50 crawl

- Batch 1–2 bị `UPSTREAM_RISK_CONTROL`; dừng, chờ ~8h.
- Refresh tay 9 KOL bị fail: 9/9 có bài.
- Resume batch 3–10 với batch 5 / 15 phút:
  - Batch 3–10: 0 risk-control mới.
  - Kết quả: **50/50 imported, 0 skipped, 0 failed**.
  - 50/50 KOL có ít nhất 1 video.
- State: `data/top50-crawl-state.json` (`done=true`).
- KOL tổng: 65 (50 top50 + 15 KOL cũ/test).

## Mock 6 tháng

Script: `scripts/mock-6m.mjs`

```bash
node --env-file=.env scripts/mock-6m.mjs
node --env-file=.env scripts/mock-6m.mjs --cleanup
```

Đã tạo cho 50 KOL top50:

- 180 ngày `kol_snapshot_daily` (followers, following, total_likes, video_count).
- 180 ngày `kol_metrics_daily` (growth 7d/30d, median/mean views, ER,
  comment/save rate, consistency, outlier, posting frequency, score, rank niche).
- Video mock `[MOCK]` cho KOL thiếu video; snapshot 30 ngày/video.
- 3 campaign `[MOCK]`, 30 booking, 20 alert.
- Backdate `first_seen_at` về 2026-06-16 để data maturity = reliable.
- Marker `setting.mock6m.run` lưu KOL IDs + date range + first_seen gốc.

## Verify

```text
kol                65
video              1440
kol_snapshot_daily 9021
kol_metrics_daily  9029
video_snapshot_daily 1559
booking            31
alert              37

dashboard: 65 KOL · 461.7M followers · avg ER 5.48%
KOL detail: 180 điểm chart, maturity reliable, heatmap 168 ô
API top-movers/new-videos/booking/campaigns/alerts đều có data
```

## Gotcha

- Mock metrics ghi đè metrics thật cùng ngày; cleanup xoá theo marker.
- Mock video có prefix `mock6m_`; cleanup xoá theo prefix.
- Không mock quá 400 video/KOL; chỉ tạo tối đa 12 video/KOL nếu thiếu.
- Data maturity 180 ngày = reliable (chưa tới strong 180+ do chênh 1 ngày).
