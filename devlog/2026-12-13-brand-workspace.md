# 2026-12-13 — Glowbase: brand-team workspace

## Mục tiêu

Đưa bản deploy Vercel từ “app admin crawler” thành workspace cho team brand ngành làm đẹp,
và thay dữ liệu demo lẫn ngành bằng KOC beauty thật từ shortlist có sẵn.

## Dữ liệu

- `scripts/seed-beauty.mjs` (mới): reset workspace rồi import **144 KOC beauty** từ
  `data/beauty-200-kol-koc-vn-2026.csv`.
  - 180 ngày `kol_snapshot_daily` + `kol_metrics_daily` (score theo percentile giống backend).
  - 12 video/KOC + 30 ngày `video_snapshot_daily` (1.728 video, ~45k snapshot).
  - 3 chiến dịch beauty, 30 booking (16 completed, có result views/engagement), 18 tín hiệu.
  - 10 KOC mid/micro được shortlist sẵn.
- Xoá `sync_state` cũ để trang admin phản ánh đúng (không còn “sync ok” giả).
- Thêm tài khoản brand demo `brand@colorkey.vn` (role `analyst`) — mật khẩu chỉ giao qua chat,
  không commit.

## UI/UX (brand team, không phải crawler admin)

- Rebrand **Glowbase — Beauty KOC workspace**; sidebar có workspace card (brand + CPM).
- IA mới: Tổng quan → Khám phá → Shortlist → So sánh → Chiến dịch → Booking → Tín hiệu.
- Dashboard thành “cockpit”:
  - KPI: KOC trong danh mục, booking đang xử lý, ngân sách active, views đã giao + CPM thực tế.
  - Gợi ý KOC theo score + ngân sách; shortlist mini; tiến độ chiến dịch.
  - Toàn cảnh beauty (scatter ER × views), phân bố tier, mô phỏng ngân sách.
  - KOC đang lên + tín hiệu cần chú ý.
- Trang **Shortlist** riêng: tổng ngân sách 1 lượt book, reach/ER dự kiến, bỏ shortlist, so sánh.
- **Discovery** browse mặc định (không phải màn trống), filter tier/ngân sách/ER, phân trang 18 thẻ.
- **Cài đặt** = hồ sơ thương hiệu (tên, ngành, website, CPM, ngân sách tháng) lưu vào `setting`.
- **Vận hành dữ liệu** chuyển sang `/admin` (sync/scoring/import), chỉ role admin thấy trong nav.
- Login 2 cột, bỏ tài khoản seed hiển thị công khai.
- Bảng campaign rút gọn (7 cột) để vừa laptop; list KOC bỏ cột crawler (alert/bài mới/niche).
- Nhãn tiếng Việt: trạng thái hoạt động, tín hiệu, mức độ dữ liệu.

## Backend

- `GET/PUT /api/settings/brand` (BrandProfile) + `DEFAULT_BRAND`.
- `estimateCastPrice(views, rateQuote, cpm)` nhận CPM theo brand.
- Không đổi scheduler/pool/serverless.

## Verify

- `npm test` 11 pass, `npm run typecheck`, `npm run build` pass.
- Production: brand login OK, `/api/dashboard/summary` → 144 KOC, shortlist 10.
- Screenshot kiểm tra: login, dashboard, discovery, shortlist, kols, detail, campaigns, bookings, alerts.

## Còn lại

- Vercel GitHub App chưa grant repo → push chưa tự deploy; vẫn deploy bằng `vercel --prod`.
- Data vẫn là mock deterministic từ CSV; muốn số thật phải chạy dtk + sync rồi import.
