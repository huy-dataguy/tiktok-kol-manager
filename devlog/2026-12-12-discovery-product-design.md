# 2026-12-12 — Nghiên cứu TikToday + thiết kế sản phẩm discovery

## Mục tiêu

- Đánh giá TikToday để học UX/feature, không dùng làm nguồn dữ liệu.
- Thiết kế sản phẩm KOC discovery/booking trong năng lực repo dtk.
- Implement mảnh còn thiếu lớn nhất: trang Khám phá.

## TikToday — kết luận recon

- Next.js + Cloudflare; API `api.tiktoday.vn`, openapi `openapi.tiktoday.vn`.
- Có public API creator/product/shop/video; docs + OpenAPI 3.1.
- Giá: Free 500 lượt; Basic 1,19tr/tháng 30k lượt; Pro 4,99tr 200k; Ultra 9,99tr 1M.
- **Không có lịch sử follower/tim**: API chỉ trả snapshot hiện tại. Muốn history phải tự lưu.
- Dashboard data bị `403 CHALLENGE_REQUIRED` khi automation; không bypass.
- Chính sách cho phép lưu trữ/hiển thị thương mại, phải ghi nguồn; không bán lại raw data.
- Quyết định: **không dùng TikToday API trong MVP**. Chỉ tham khảo UX.

## Thiết kế

- Blueprint: `docs/16-product-blueprint.md`.
- Định vị: search-first KOC discovery + hồ sơ + xếp hạng + so sánh + booking.
- Giữ dtk làm data plane; không làm GMV/product/shop trong MVP.
- Lịch sử follower/tim: bắt đầu tracking từ bây giờ; backfill 400 bài chỉ cho catalog/lifetime.

## Đã implement

### Backend

- `DtkAdminClient.searchAuthors()` gọi `/api/v1/tiktok/search/users`.
- `AppRepository.searchKolsByText()` tìm trong nickname/handle/bio + mô tả video.
- `DiscoveryService` + `GET /api/discovery/search?q=&limit=`.
  - Local: KOL đã track + metrics.
  - TikTok: tối đa 10 tài khoản/keyword; đánh dấu đã track.
  - dtk search lỗi → trả local + warning, không fail cả request.
- `DiscoveryController` + đăng ký trong `KolModule`.

### Frontend

- Trang `/discovery` (Khám phá KOC):
  - search + gợi ý từ khoá.
  - khu “Trong dữ liệu của bạn” và “Trên TikTok”.
  - card follower/median/ER/score.
  - nút “Thêm & theo dõi” → `POST /api/kols`, watchlist 24h, backfill 0.
- Nav item “Khám phá” + route.
- CSS card grid.

## Verify

- `GET /api/discovery/search?q=beauty`: 4 local + 10 TikTok, 0 warning.
- Playwright: login → Khám phá → search beauty → 14 card, không lỗi API.
- Thêm `@diep.lez` từ UI: card chuyển sang “Xem hồ sơ”, API KOL list có `diep.lez`.
- `npm test` 11/11; typecheck + build pass.

## Gotcha

- dtk `search/users` guest chỉ trả 10 tài khoản/keyword; page sau cần login identity.
- `search/posts` cần TikTok login identity; chưa dùng.
- Local search dùng ILIKE; với dữ liệu lớn nên chuyển trigram index.
- Không scrape dashboard bên thứ ba; không bypass challenge.

## Việc tiếp theo

1. Shortlist/saved list + campaign.
2. Data maturity label.
3. Filter nâng cao (growth, posting frequency).
4. Top posts + posting-time heatmap.
5. Deep backfill nếu cần >400 bài.
