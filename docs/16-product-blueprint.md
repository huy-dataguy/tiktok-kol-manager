# 16 — Product blueprint: KOC Discovery & Booking cho brand/agency

Cập nhật: 2026-12-12. Tài liệu này chốt hướng sản phẩm dựa trên:
- Nghiên cứu UX/feature của TikToday (chỉ làm reference, không dùng làm nguồn dữ liệu).
- Năng lực thực tế của dtk trong repo hiện tại.
- App Kolapp đã có.

## 1. Định vị

**Sản phẩm:** web app giúp brand/agency tìm, đánh giá, shortlist và làm việc với KOL/KOC TikTok Việt Nam — bắt đầu từ ngành beauty/Colorkey.

**Một câu:** “Gõ một từ khoá hoặc handle → ra KOC phù hợp → xem hiệu suất thật → so sánh → đưa vào booking.”

**Khác TikToday:** không cố bán dữ liệu GMV/affiliate. Tập trung vào:
- Discovery theo từ khoá/ngành hàng.
- Dữ liệu hiệu suất thật do mình tự tracking bằng dtk.
- Scoring theo mục tiêu campaign.
- Booking pipeline + báo cáo.

## 2. Học gì từ TikToday (UX)

| Pattern | Áp dụng |
|---|---|
| Search-first ở trang chủ: gõ sản phẩm/ngành hàng → ra KOC | **Có** — trang Khám phá |
| Bảng xếp hạng creator/product/shop | **Có** creator; product/shop để sau |
| Hồ sơ KOC: chỉ số, video, sản phẩm, shop | **Có** phần chỉ số/video; product/shop để sau |
| Đi từ sản phẩm/shop ngược về KOC | **Chưa** — cần product data |
| Booking workspace: danh bạ, chat, campaign, mẫu | **Một phần** — đã có pipeline/campaign; chat để sau |
| Dữ liệu có độ trễ, chỗ thiếu hiện `--` | **Có** — data maturity label |
| Ghi nguồn dữ liệu | **Có** — ghi nguồn dtk/TikTok |

## 3. Năng lực dtk → feature map

### Làm được ngay

| Năng lực dtk | Feature |
|---|---|
| `tiktok.search/users` (guest, 10/keyword) | Tìm KOC mới theo từ khoá |
| `tiktok.user` profile | Resolve + lưu hồ sơ |
| `tiktok.user/posts` | Video mới nhất, snapshot |
| `archive.backfill` 400 bài | Catalog + lifetime stats |
| `content_detail` | Availability + stats hiện tại |
| Comments API | Comment timeline (backlog) |
| Hashtag/music/related | Content discovery (backlog) |
| Watchlist 24h | Tracking follower/view/like hằng ngày |

### Chưa làm được (để advanced)

- GMV, units sold, video/live GMV.
- Product/shop catalog + doanh thu shop.
- Audience demographics chính xác.
- Search posts khi không có TikTok login identity.
- Lịch sử follower/tim trước ngày bắt đầu tracking.
- Deep backfill >400 bài.

## 4. Personas

| Persona | Việc cần làm |
|---|---|
| Brand marketer (Colorkey) | Tìm KOC beauty, lọc theo follower/ER, shortlist, booking |
| Agency/booking team | Quản lý nhiều KOC, campaign, trạng thái, báo cáo |
| Analyst | So sánh hiệu suất, theo dõi growth, xuất CSV |

## 5. Information architecture

```text
Dashboard
Khám phá (search-first)
KOL/KOC
  ├─ Danh sách + filter + ranking
  ├─ Hồ sơ KOL
  └─ So sánh 2–5
Booking
Campaigns
Cảnh báo
Cài đặt
```

### Trang Khám phá (đã implement)

- Ô search: sản phẩm/ngành hàng/handle.
- Kết quả chia 2 nhóm:
  1. **Trong dữ liệu của bạn** — KOL đã track, có metrics.
  2. **Trên TikTok** — tài khoản mới từ dtk search users, có nút thêm.
- Gợi ý từ khoá: son kem, skincare, review mỹ phẩm, makeup, livestream beauty.
- Empty state + cảnh báo nếu dtk search lỗi.

### Trang KOL detail (hiện có)

- Followers, growth, median views, ER, score.
- Chart follower + view/ER.
- Video list.
- Compare, booking.
- Tab **Phân tích**: growth 7/30/90 + MA7/MA30, volatility, positive days;
  cadence 12 tuần, gap; view durability proxy (half-life, day1/3/7);
  consistency CV; trend.
- Data maturity, top posts, posting heatmap, content themes.

## 6. Data model / metrics

Giữ nguyên:
- `kol`, `video`, `kol_snapshot_daily`, `video_snapshot_daily`, `kol_metrics_daily`.
- `booking`, `campaign`, `alert`.

Thêm sau:
```text
kol_shortlist        # danh sách shortlist theo campaign/team
kol_shortlist_item
kol_content_theme    # hashtag/caption theme
```
Không thêm GMV/product/shop vào MVP.

### Data maturity

| Thời gian track | Nhãn |
|---|---|
| <30 ngày | insufficient |
| 30–90 | provisional |
| 90–180 | reliable |
| 180–365 | strong |
| >365 | annual |

Hiển thị ở KOL list/detail/report để tránh hiểu nhầm.

## 7. Metrics & scoring

Giữ công thức hiện tại:
- ER = (like + comment + share) / view.
- Median views 30 bài.
- Growth 7d/30d/90d, MA7/MA30, volatility.
- Consistency, outlier ratio, posting frequency.
- Posting cadence: posts/week, gap TB/max, last post.
- View durability proxy: half-life, share at day 1/3/7, curve.
- Score theo niche + weights.

Bổ sung sau:
- Top post theo view/ER.
- Posting-time heatmap.
- Content theme (hashtag/caption).
- Shortlist score theo campaign.

## 8. API mới (đã implement)

```text
GET /api/discovery/search?q=beauty&limit=20
GET /api/kols/:id/analytics
```

Response:
```json
{
  "data": {
    "query": "beauty",
    "local": [ { "id": "...", "handle": "...", "followers": 758100, "erMedian30": 0.017 } ],
    "tiktok": [ { "handle": "beauty67074", "followers": 58300, "tracked": false } ],
    "warnings": []
  }
}
```

- Local: tìm trong nickname, handle, bio, mô tả video.
- TikTok: dtk `search/users`, guest 10 kết quả/keyword.
- Kết quả TikTok đã track được đánh dấu và link sang hồ sơ.
- Thêm KOC từ kết quả → `POST /api/kols`, watchlist 24h, backfill 0.

## 9. Roadmap

### Phase 1 — MVP mở rộng (đang làm)

- [x] Discovery search (local + TikTok).
- [ ] Shortlist/saved list.
- [ ] Data maturity label.
- [ ] Filter nâng cao ở KOL list (growth, posting freq).
- [ ] Báo cáo CSV theo campaign.

### Phase 2 — Hiệu suất & nội dung

- [ ] Top posts.
- [ ] Posting-time heatmap.
- [ ] Content theme từ hashtag/caption.
- [ ] Comment timeline cho bài quan trọng.
- [ ] Alert nâng cao.

### Phase 3 — Advanced (ngoài dtk)

- [ ] GMV/affiliate/product/shop (TikToday API hoặc TikTok Shop API).
- [ ] Deep backfill cursor.
- [ ] Multi-tenant/team.
- [ ] Chat/CRM integrations.

## 10. Non-goals (MVP)

- Không bán lại dữ liệu thô.
- Không hứa lịch sử follower/tim trước ngày tracking.
- Không làm audience demographics chính xác.
- Không làm product/shop analytics.
- Không scrape dashboard bên thứ ba.

## 11. Acceptance criteria

- Tìm “beauty” → có ít nhất 1 KOL local + 10 KOL TikTok.
- Thêm KOL từ kết quả → xuất hiện trong KOL list + watchlist.
- KOL list/detail vẫn typecheck/build/test pass.
- Không lỗi khi dtk search fail; hiển thị cảnh báo.
- Không gửi API key ra frontend.

## 12. Kết luận

Sản phẩm đủ giống TikToday ở phần **discovery + evaluation + booking** — đúng năng lực dtk. Phần **commerce data** (GMV/product/shop) là advanced, không đưa vào MVP. Lịch sử follower/tim phải bắt đầu tích lũy từ hôm nay; backfill chỉ cho catalog/lifetime.
