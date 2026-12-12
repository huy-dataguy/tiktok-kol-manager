# 00 — Contract (shared spec)

Mục tiêu: sản phẩm KOC discovery + booking cho brand/agency, trong năng lực dtk.
Áp dụng cho toàn bộ specs 01–04. Mọi spec khác phải tham chiếu file này.

## 1. Glossary

| Thuật ngữ | Nghĩa |
|---|---|
| KOL/KOC | Người sáng tạo TikTok; KOC thiên về trải nghiệm/affiliate |
| dtk | `Evil0ctal/Douyin_TikTok_Download_API` — data plane |
| Snapshot | Một dòng số liệu tại thời điểm T |
| Track | Đưa KOL vào watchlist 24h để lấy snapshot hằng ngày |
| Backfill | Lấy catalog bài cũ (tối đa 400 bài/KOL) |
| Lifetime stats | Số view/like hiện tại của bài cũ, không phải chuỗi lịch sử |
| Shortlist | Danh sách KOL đã được đánh dấu để cân nhắc/book |
| Data maturity | Độ dài tracking của KOL (ngày) |

## 2. Scope MVP

- Discovery search (local + dtk).
- Shortlist flag.
- Data maturity label.
- Filter nâng cao.
- KOL insights: top posts, posting heatmap, hashtags.
- Booking/campaign hiện có.
- Crawl 50 KOL giãn cách, không proxy.

## 3. Non-goals

- GMV/affiliate/product/shop data.
- Audience demographics chính xác.
- Lịch sử follower/tim trước ngày tracking.
- Deep backfill >400 bài.
- Multi-tenant/team, chat CRM.

## 4. Shared data model

Giữ nguyên bảng hiện có; thêm:

```text
kol.shortlisted_at timestamptz null
```

Quy ước:
- `first_seen_at` = ngày bắt đầu track.
- `shortlisted_at` = ngày đánh dấu shortlist; null = không.
- Mọi thời gian trả ISO UTC; UI format `Asia/Ho_Chi_Minh`.

## 5. Shared DoD

- `npm test`, `npm run typecheck`, `npm run build` pass.
- Không phá API cũ.
- UI có empty/loading/error state.
- Không gửi secret ra frontend.
- Verify bằng real-run trên stack Linux.

## 6. Decisions

| ID | Quyết định | Lý do |
|---|---|---|
| D-01 | Dùng dtk làm nguồn duy nhất | Đúng scope, không phụ thuộc API ngoài |
| D-02 | Shortlist là flag trên `kol` | MVP nhanh; nhiều danh sách để phase sau |
| D-03 | Data maturity tính từ `first_seen_at` | Không thể tạo lịch sử quá khứ |
| D-04 | Backfill 400 bài chỉ cho catalog/lifetime | dtk giới hạn 20 pages |
| D-05 | Crawl 50 KOL chia batch, không proxy | Tôn trọng rate limit; chấp nhận risk-control |

## 7. Open issues

- Có cần multi-shortlist theo campaign không?
- Có cần login TikTok identity để search posts không?
- Có cần deep backfill cursor không?
