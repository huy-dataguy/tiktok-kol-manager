# Devlog

Nhật ký kỹ thuật của dự án TikTok KOL/KOC Intelligence.

| Ngày | File | Nội dung |
|---|---|---|
| 2026-12-10 | [2026-12-10-windows-native-test.md](2026-12-10-windows-native-test.md) | Research, specs, implement app, clone/fix dtk, chạy native Windows, test TikTok thật |
| 2026-12-10 | [2026-12-10-kol-list-research.md](2026-12-10-kol-list-research.md) | Research top 50 + 200 KOL/KOC beauty cho Colorkey, CSV/JSON/docs |
| 2026-12-11 | [2026-12-11-linux-deploy.md](2026-12-11-linux-deploy.md) | Chuyển Linux: TimescaleDB Docker + dtk native, CSV import, pagination, retry, scripts, backup |
| 2026-12-12 | [2026-12-12-discovery-product-design.md](2026-12-12-discovery-product-design.md) | Nghiên cứu TikToday, blueprint sản phẩm, implement trang Khám phá KOC |
| 2026-12-12 | [2026-12-12-full-mvp-shortlist-insights.md](2026-12-12-full-mvp-shortlist-insights.md) | Shortlist, data maturity, filter, insights, crawl top50 theo batch |
| 2026-12-12 | [2026-12-12-top50-complete-mock6m.md](2026-12-12-top50-complete-mock6m.md) | Top50 50/50 + mock 6 tháng cho 50 KOL, booking/campaign/alert |
| 2026-12-12 | [2026-12-12-decision-first-ui.md](2026-12-12-decision-first-ui.md) | (superseded) Decision-first UI: cockpit, verdict, checklist |
| 2026-12-12 | [2026-12-12-exploratory-analytics-ui.md](2026-12-12-exploratory-analytics-ui.md) | Correction: market explorer, scatter/distribution, price, views/1M, budget simulator |
| 2026-12-12 | [2026-12-12-kol-growth-durability-analytics.md](2026-12-12-kol-growth-durability-analytics.md) | Growth 7/30/90, MA, cadence, volatility, view durability proxy, analytics tab |
| 2026-12-12 | [2026-12-12-benchmarks-breakouts-exports.md](2026-12-12-benchmarks-breakouts-exports.md) | Benchmark niche, breakout, distribution, CSV export, print PDF |

## Quy ước

- Mỗi mốc lớn tạo một file `YYYY-MM-DD-<mô-tả>.md`.
- Ghi: mục tiêu, việc đã làm, file đã sửa, lỗi đã gặp, cách gỡ, trạng thái, việc tiếp theo.
- Không ghi secret/API key/proxy credential vào devlog.
- Cập nhật `HANDOFF.md` khi trạng thái tổng thể thay đổi.
