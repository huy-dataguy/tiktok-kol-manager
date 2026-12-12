# 2026-12-12 — Full MVP: shortlist, insights, filter, crawl top50

## Mục tiêu

- Chốt bộ specs sản phẩm trong năng lực dtk.
- Implement shortlist, data maturity, filter nâng cao, KOL insights.
- Chạy top50 CSV theo batch giãn cách, không proxy.

## Specs

- `specs/00-contract.md`
- `specs/01-discovery.md`
- `specs/02-kol-insights.md`
- `specs/03-shortlist-filters.md`
- `specs/04-crawl-top50.md`

## Đã implement

### Shortlist + filter

- Migration `003-shortlist`: `kol.shortlisted_at`.
- `PATCH /api/kols/:id` nhận `shortlisted`.
- `GET /api/kols` nhận:
  - `shortlisted=true|false`
  - `minMedianViews`, `minScore`
  - các filter cũ: minFollowers, maxFollowers, minEr, minGrowth7d.
- UI:
  - Nút ☆/★ cạnh từng KOL.
  - Filter “Shortlist”.
  - Filter followers/ER/median views/score.
  - Nút shortlist ở KOL detail.

### Data maturity

- `firstSeenAt` trong KolSummary/Detail.
- Helper `dataMaturity()`:
  - <30 insufficient, 30–90 provisional, 90–180 reliable,
    180–365 strong, >365 annual.
- Badge ở KOL list + detail.

### KOL insights

- `GET /api/kols/:id/insights`
  - 400 video gần nhất.
  - Top 5 view, top 5 ER.
  - Hashtag top 20.
  - Heatmap 7×24 theo giờ Việt Nam.
- UI tab “Nội dung” trong KOL detail:
  - bảng top view.
  - hashtag badges.
  - heatmap 168 ô.

## Crawl top50

- Script `scripts/crawl-top50.mjs`.
- Batch 5 KOL, cách 90 phút, 10 batch.
- State `data/top50-crawl-state.json`, log `logs/crawl-top50.log`.
- `--once` để test; chạy nền bằng `setsid nohup`.
- Batch 1: 5 imported, 0 skipped, 0 failed.
- Nhưng watchlist chỉ 1/5 lấy được bài; 4/5 `UPSTREAM_RISK_CONTROL`.
- Script dừng, state `nextOffset=5`, pause 6h. Không bypass.
- Kết luận: máy đủ tải nhưng IP đã bị flag; 50/ngày không đảm bảo
  nếu không có proxy/cooldown.

## Verify

- `npm test` 11/11.
- `npm run typecheck`, `npm run build` pass.
- API:
  - PATCH shortlist `bethibang` → true.
  - filter shortlisted → 1.
  - insights: 63 video, top 38.5M view, 7 hashtag, 168 heatmap cell.
  - filter minMedianViews=100000 → 5 KOL.
- UI Playwright:
  - KOL list 15 dòng, 15 star button.
  - tab Nội dung: 168 heatmap cell, hashtag badges.
- Crawl state: batch 1/10 imported 5.

## Gotcha

- `ALTER TABLE` migration 003 phải thêm vào PGlite test.
- Insight heatmap dùng `Intl.DateTimeFormat` với `Asia/Ho_Chi_Minh`;
  giờ 24 được `%24` về 0.
- `listVideosByKol` nhận limit 400 nội bộ dù API public max 100.
- Top50 niche rất đa dạng; script map về niche rộng để filter UI hoạt động.
- Crawl không proxy vẫn có thể bị risk-control; script không cố vượt.

## Việc tiếp theo

1. Theo dõi 10 batch crawl top50.
2. Shortlist theo campaign (nhiều danh sách).
3. Report CSV/PDF theo shortlist/campaign.
4. Top posts + content theme nâng cao.
