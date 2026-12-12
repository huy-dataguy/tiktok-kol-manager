# 2026-12-10 — Research danh sách KOL/KOC beauty cho Colorkey

## Mục tiêu

- Không crawl TikTok.
- Tìm top 50 KOL/KOC Việt Nam tổng hợp.
- Tìm ~200 KOL/KOC beauty cho Colorkey: son, mặt nạ, sữa rửa mặt, livestream.
- Lưu CSV + tài liệu để import vào Kolapp.

## Nguồn đã dùng

- **Famadex** — ranking TikTok Việt Nam theo follower, cập nhật 10/12/2026:
  - `https://famadex.com/en/ranking/tiktok/vietnam/beauty`
  - `.../fashion`
  - `.../makeup`, `.../skincare`
- **TKMetrics** — top 36 beauty creator Việt Nam, snapshot 06/11/2026.
- **UP Agency** — danh bạ 106 KOC/KOL TikTok kèm ngành hàng/follower.
- **REVU** — top beauty TikToker + danh sách KOC beauty.
- **StarNgage** — top 1.000 TikTok creator Việt Nam theo follower/topic.
- **TokRanks / Crevideo / FastMoss** — profile creator beauty/live-commerce.
- **TikTok search** — xác minh handle/follower cho một số KOL tiêu biểu.

## Cách làm

1. Fetch các trang ranking/danh bạ bằng TinyFish, lưu markdown/HTML.
2. Parse:
   - `scripts/parse-upagency.mjs` — parse card HTML.
   - `scripts/parse-upagency-payload.mjs` — parse RSC payload, lấy đủ 106 creator.
   - `scripts/parse-starngage.mjs` — parse 1.000 dòng StarNgage.
   - `scripts/build-beauty-list.mjs` — merge, dedupe theo handle, bỏ brand/shop/media, thêm creator thủ công, xuất CSV/JSON.
3. Chuẩn hoá:
   - Handle lowercase, bỏ `@`, backslash, query.
   - Follower `K/M/B` → số.
   - Tier Mega/Macro/Mid/Micro/Nano.
   - `segment`: beauty hoặc fashion_lifestyle.
   - `live_fit` A/B/C theo heuristic.
4. Lọc bỏ brand/shop/media rõ ràng (Nuty Cosmetics, Tạp chí Đẹp, salon, store...), bỏ follower 0.

## Kết quả

- `data/top50-kol-koc-vn-2026.csv` — 50 dòng.
- `data/beauty-200-kol-koc-vn-2026.csv` — 200 dòng.
- `data/beauty-200-kol-koc-vn-2026.json` — cùng dữ liệu dạng JSON.
- `docs/13-top50-kol-koc-vn-2026.md`
- `docs/14-beauty-200-kol-koc-vn-2026.md`

Thống kê 200:

- 144 beauty + 56 fashion/lifestyle.
- 89 beauty mid-tier 100K–1M.
- 108 beauty `live_fit=A`.
- 8 mega 10M+.

## Lỗi/gotcha

- StarNgage page 1–20 trả 25 dòng/trang; page 21–40 trả dữ liệu trùng 1.000 dòng đầu → chỉ dùng top 1.000.
- UP Agency pagination là client-side; phải parse RSC payload `initialCreators`, không dùng `?page=`.
- TinyFish `fetch_content` giới hạn tối đa 10 URL/lần.
- Receiver JSON ban đầu ghi đè file; đã sửa để append và nhận port/target riêng.
- Một số nguồn (Heepsy, Collabstr) bị Cloudflare 403.

## Lưu ý

- Follower snapshot 11–12/2026, có thể lệch giữa nguồn.
- Chưa verify từng profile bằng TikTok API.
- `live_fit` là heuristic, không phải GMV/conversion.
- Trước khi booking: crawl 20–30 bài bằng dtk, xem median view/ER/comment quality.
- Danh sách không phải bảng xếp hạng chính thức.

## Việc tiếp theo

1. Import CSV vào Kolapp.
2. Lọc `segment=beauty`, `live_fit=A`, follower 100K–1M.
3. Crawl 10–15 creator đầu tiên, đánh giá median view/ER.
4. Chốt 5–10 KOC test live cho Colorkey.
