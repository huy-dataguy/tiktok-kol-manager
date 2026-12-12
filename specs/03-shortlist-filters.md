# 03 — Shortlist + filter nâng cao

## Mục tiêu

Cho phép đánh dấu KOL vào shortlist để cân nhắc/book, và lọc danh sách theo hiệu suất.

## Non-goals

- Nhiều shortlist theo campaign (phase sau; hiện dùng 1 flag).
- Chia sẻ shortlist ra ngoài.
- Chat/CRM.

## Data model

```sql
ALTER TABLE kol ADD COLUMN shortlisted_at timestamptz;
```

- `shortlisted_at IS NOT NULL` → đang trong shortlist.
- Bỏ shortlist → set null.

## API

`PATCH /api/kols/:id`

Body thêm:

```json
{ "shortlisted": true }
```

- `true` → set `shortlisted_at = now()`.
- `false` → set null.

`GET /api/kols` query thêm:

```text
shortlisted=true|false
minFollowers, maxFollowers, minEr, minGrowth7d,
minMedianViews, minScore, niche, status, sort, order, page, limit
```

## UI

- KOL list:
  - Nút ⭐/☆ cạnh tên để toggle shortlist.
  - Filter “Shortlist”.
  - Filter nâng cao: min followers, min ER, min median views, min score.
- KOL detail:
  - Nút “Thêm shortlist” / “Bỏ shortlist”.
  - Hiển thị data maturity.

## Acceptance

- Toggle shortlist → persist sau reload.
- Filter `shortlisted=true` chỉ trả KOL đã đánh dấu.
- Filter số hoạt động kết hợp niche/status/sort.
- Không ảnh hưởng booking/campaign hiện có.
