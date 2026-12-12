# 2026-12-12 — Decision-first UI/UX

## Vấn đề

Web trước đó chỉ hiển thị raw metrics. Brand/agency nhìn vào không biết:
- Nên book ai?
- Vì sao nên book?
- Giá cast dự kiến bao nhiêu?
- Campaign nào đang tắc?
- Việc gì cần xử lý hôm nay?

## Thay đổi

### Decision helper (`utils/decision.ts`)

- Verdict: `Nên book` / `Cân nhắc` / `Theo dõi thêm` / `Chưa đủ dữ liệu`.
- Lý do: ER cao, view ổn định, đang tăng, follower lớn...
- Rủi ro: ER thấp, view thấp, follower giảm, dữ liệu mới.
- Giá cast ước tính: `median views / 1000 × 200.000đ`, hoặc `rate_quote` nếu có.
- Checklist 5 mục: tương tác, lượt xem, tăng trưởng, độ ổn định, data maturity.

### Dashboard — Decision Cockpit

- Hero “Hôm nay nên làm gì?” + KPI portfolio.
- 4 action tile: shortlist, booking cần xử lý, alert mở, campaign active.
- “KOL nên book hôm nay”: 6 card có verdict, lý do, giá cast, CTA.
- Shortlist của bạn.
- Campaign snapshot: booking, hoàn thành, views.
- Top tăng follower + bài mới 48h.
- Data health.

### Danh sách KOC

- Cột **Đánh giá** (verdict + score).
- Cột **Giá ước tính**.
- Checkbox chọn 2–5 KOL → floating “So sánh ngay”.
- Banner hướng dẫn chọn nhanh.
- Vẫn giữ filter nâng cao + shortlist + data maturity.

### KOL detail

- Panel kết luận: verdict lớn, lý do/rủi ro, giá cast, CTA book.
- Checklist 5 mục, tooltip giải thích metric.
- Badge “Beauty fit” theo niche/tag.
- Giữ chart 180 ngày, insights, booking.

### Compare

- Banner “Nên chọn: X” kèm score/ER/median/giá.
- Thêm dòng Đánh giá + Giá ước tính.

### Campaigns

- Banner tổng: campaign, booking, hoàn thành, views, giá trị booking.
- Cột Bookings, Hoàn thành, Views.

### Navigation

- Dashboard → Tổng quan
- Khám phá → Tìm KOC
- KOL/KOC → Danh sách KOC
- Campaigns → Chiến dịch

## Verify

- `npm run typecheck` / `npm run build` pass.
- Playwright với mock 50 KOL:
  - Dashboard: hero, 4 action tile, 6 decision card.
  - KOL list: 20 row, verdict, price, compare bar.
  - Compare: winner banner.
  - KOL detail: verdict “Nên book”, 5 check item, price.
  - Campaigns: summary 3 campaign / 30 booking / 276.8K views.
- Không có lỗi JS mới (401/404 là refresh/favicon trước login).

## Việc tiếp theo

1. Tooltip/glossary đầy đủ cho mọi metric.
2. Prefill booking từ KOL detail.
3. Report PDF/share link.
4. Onboarding lần đầu: “chọn KOL trong 3 bước”.
5. A/B test wording verdict với brand.
