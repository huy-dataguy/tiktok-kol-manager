# Specs — Full MVP trong năng lực dtk

Bộ specs này chốt phạm vi sản phẩm KOC discovery + booking, không phụ thuộc
API thương mại bên ngoài.

| File | Nội dung |
|---|---|
| [00-contract.md](00-contract.md) | Glossary, scope, shared data model, DoD, decisions |
| [01-discovery.md](01-discovery.md) | Search KOC local + TikTok, thêm vào tracking |
| [02-kol-insights.md](02-kol-insights.md) | Data maturity, top posts, heatmap, hashtag |
| [03-shortlist-filters.md](03-shortlist-filters.md) | Shortlist flag, filter nâng cao |
| [04-crawl-top50.md](04-crawl-top50.md) | Crawl 50 KOL theo batch, giãn cách, state resume |
| [05-kol-analytics.md](05-kol-analytics.md) | Growth 7/30/90, cadence, volatility, view durability proxy |
| [06-benchmarks-breakouts-exports.md](06-benchmarks-breakouts-exports.md) | Benchmark niche, breakout 3×/10×, distribution, CSV/PDF |
| [07-external-data-providers.md](07-external-data-providers.md) | Draft: adapter lấy commerce/audience từ provider ngoài, provenance estimated/verified (chi tiết ở docs/19) |

Quy ước:
- `Verify:` phải chạy thật trên stack Linux.
- Không đưa secret vào spec/log.
- Thay đổi schema phải có migration + test.
