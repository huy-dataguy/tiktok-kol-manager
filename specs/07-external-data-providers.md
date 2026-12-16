# Spec 07 — External Data Providers (Commerce + Audience)

Trạng thái: **draft / ready to implement after pilot**
Thiết kế chi tiết & danh sách provider: [`docs/19-external-data-providers.md`](../docs/19-external-data-providers.md)

## Mục tiêu

Bổ sung nguồn dữ liệu thật cho các field dtk không crawl được:
- Commerce TikTok Shop: GMV/GPM/units sold/channel split/category breakdown/commission/catalogue.
- Audience demographics: tuổi/giới/geo.
- Booking estimate, contact email, MCN (phân biệt verified vs estimated).

## Hợp đồng dữ liệu

- Mỗi record provider phải có: `provider`, `provider_record_id`, `is_estimated`,
  `is_verified`, `fetched_at`, `raw` (raw lưu bảng `provider_raw_payload` hoặc JSONB).
- `verified` chỉ đến từ official TikTok Shop Partner API (shop/creator đã authorize) hoặc
  manual quote có nguồn xác thực.
- Third-party API (TokConnect/Kalodata/FastMoss/EchoTik, HypeAuditor/Modash/CreatorDB) là
  `estimated`; không ghi đè verified/manual.
- Idempotent upsert; sync lại không duplicate product/store/relation.
- Thiếu dữ liệu/không có provider → giữ `not_collected`/null; UI hiển thị “Chưa thu thập”.

## Kiến trúc

- `CommerceProvider` + `AudienceProvider` ports trong `application/ports`.
- Adapter cụ thể trong `infrastructure/providers/<provider>/`; chọn bằng env
  `COMMERCE_PROVIDER`, `AUDIENCE_PROVIDER`; mặc định `none`.
- `ProviderSyncService` + `provider_connection`, `provider_sync_run`, `provider_raw_payload`.
- Admin API: `GET /api/data/providers`, `POST /api/data/providers/:provider/sync`,
  `POST /api/creators/:id/enrich`.
- Jobs: commerce market sync định kỳ, official order sync (webhook/cron), audience on-demand
  theo shortlist, catalog sync, health check.
- UI: badge `Verified` / `Estimated · provider`; panel provider trong trang Dữ liệu.

## Thứ tự ưu tiên

1. Pilot 10–20 creator beauty VN với trial TokConnect/Kalodata/FastMoss/EchoTik + HypeAuditor/
   Modash/CreatorDB; chọn theo coverage VN, field non-null, chi phí, ToS.
   - Có thể pilot bằng **authenticated crawl** (cookie seller/affiliate + Playwright/Chrome CDP
     local, tham khảo repo `1Milkdeliver/tiktok-shop-creator-scraper`) để lấy GMV/GPM/demographics
     từ Creator Marketplace/Studio, map cùng schema với `provider='affiliate_crawl'`,
     `is_verified=false`; chạy local worker, không đưa cookie lên Vercel, chấp nhận rủi ro ToS.
2. Implement adapter commerce market (estimated) + mapping vào `creator_commerce`, `product`,
   `store`, `product_creator`, `product_video`.
3. Nếu có TikTok Shop seller VN: tích hợp official Affiliate Seller API (`verified`) qua SDK
   `isaackogan/TikTok-Shop-Api-SDKs`.
4. Audience provider on-demand cho shortlist, cache 7–30 ngày, quota credit/ngày.
5. Booking price estimate lưu field riêng (`verified=false`); quote MCN/manual giữ verified.

## Verify (khi implement)

```bash
npm run migrate
npm run typecheck
npm test
npm run build
# local, provider test/mock transport:
curl -s -X POST http://127.0.0.1:3000/api/data/providers/tokconnect/sync \
  -H "Authorization: Bearer <token>" -H "Content-Type: application/json" \
  -d '{"job":"market","region":"VN","limit":10}'
curl -s http://127.0.0.1:3000/api/creators/<id>/metrics -H "Authorization: Bearer <token>"
# kiểm tra: is_estimated=true, provider set, raw payload lưu, không ghi đè record verified
```

Acceptance criteria chi tiết: xem §10 trong `docs/19-external-data-providers.md`.
