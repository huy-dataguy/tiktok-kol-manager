# 2026-12-16 — CreatorPulse migration + dtk capability audit

## Mục tiêu
- Migrate web CreatorPulse (`kol-koc-manager`) vào repo `tiktok-kol-intel`.
- Kết nối dữ liệu thật dtk + mock hiện có, giữ auth/Postgres/Vercel.
- Phân tích dtk crawl được đủ field web mới dùng không; xử lý field thiếu minh bạch.

## Đã làm
- Copy `apps/web` sang CreatorPulse (Tailwind v4, lucide-react, assets, pages/components).
- `lib/api.ts` unwrap envelope NestJS + Bearer/refresh; `App.tsx` gate bằng AuthProvider;
  LoginPage restyle CreatorPulse.
- Migration `004-creatorpulse`: metadata kol/video/campaign + bảng commerce/audience/store/
  product/product_creator/product_video/shortlist/shortlist_entry/campaign_creator.
- `CreatorPulseService` + controller: overview/creators/videos/products/growth/detail tabs/
  compare/export/shortlists/campaigns/capabilities/snapshot/ingest/assistant.
- Bỏ legacy `CampaignsController` khỏi `BookingModule` để `/api/campaigns` thuộc CreatorPulse.
- `scripts/export-dtk-real.mjs` xuất 98 author/1.366 video/1.776 snapshot từ dtk local →
  `data/dtk-real-export.json`.
- `scripts/seed-creatorpulse.mjs`: enrich 144 beauty mock, import 24 fixture + products/stores/
  commerce/audience/shortlists/campaigns, import real dtk (73 mới + 25 overlap enrich),
  map bookings → campaign_creator.
- Data Management page: fix default creator id + thêm panel đồng bộ dtk local.
- Docs: `docs/18-creatorpulse-migration-and-dtk-capability.md`, cập nhật README/HANDOFF/docs/17.

## Kết quả kiểm thử
- Local Postgres: 241 creator, 2.682 video, 26.127 snapshot, 13 product, 8 store, 3 shortlist,
  5 campaign, 35 campaign_creator; 73 real dtk creator, 16 commerce-enabled fixture.
- `npm run typecheck`, `npm run build` pass.
- Headless Chrome CDP: login + tất cả page chính + creator detail render OK, không lỗi runtime.
- API HTTP test: tất cả endpoint GET/POST/PATCH/DELETE chính hoạt động (lưu ý Fastify DELETE
  không gửi content-type json bodyless; api.ts đã xử lý).

## Giới hạn
- dtk không crawl được commerce TikTok Shop, demographics, product/store catalogue, booking
  rate, GMV video, MCN; các field này null/not_collected với real creator.
- Real export là snapshot 2026-12-12; cần `npm run export:dtk-real` để refresh.
- Assistant dùng local grounded analyst (không cần GEMINI_API_KEY).
