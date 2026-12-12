# 04 — Crawl 50 KOL (top50 CSV) trong 1 ngày

## Mục tiêu

Đưa 50 KOL trong `data/top50-kol-koc-vn-2026.csv` vào tracking, giãn cách để giảm
rủi ro risk-control, không dùng proxy.

## Nguyên tắc

- Không dùng thủ thuật vượt anti-bot. Chỉ giãn cách + tôn trọng rate limit dtk.
- Mỗi batch 5 KOL, cách nhau 90 phút → 10 batch, ~13.5 giờ.
- Backfill 0; watchlist 24h tự lấy ~20 bài gần nhất.
- Sau mỗi batch, chờ 2 phút rồi đọc `/api/sync/status`:
  - nếu `watchlist.failing` tăng ≥2 → TikTok risk-control.
  - dừng 6 giờ, không đưa thêm KOL vào.
- Nếu batch có ≥3 lỗi import: dừng, chờ 3 giờ rồi thử lại.
- Không retry quá 2 lần/batch.
- State + log để resume sau reboot.

## Nguồn

`data/top50-kol-koc-vn-2026.csv` — 50 dòng.

- `handle`: chuẩn hoá, bỏ `@`.
- `niche`: map về niche rộng (`beauty`, `fashion`, `food`, `family`,
  `lifestyle`, `entertainment`, `education`, `sports`, `tech`, `travel`,
  `fitness`, `gaming`, `comedy`, `live`, `other`).
- `tier`: giữ nguyên nếu là nano/micro/mid/macro/mega.

## Script

`scripts/crawl-top50.mjs`

```bash
node scripts/crawl-top50.mjs --batch-size 5 --interval-minutes 90
```

- Login app mỗi batch.
- Gọi `POST /api/kols/import` với CSV slice 5 dòng.
- Lưu state: `data/top50-crawl-state.json`.
- Log: `logs/crawl-top50.log`.
- Chạy nền bằng `setsid nohup`.

## Acceptance

- 50/50 handle được thử import.
- Báo cáo cuối: imported/skipped/failed.
- Không có batch >3 lỗi mà không dừng.
- Dữ liệu vào `kol`, `watchlist`, snapshot sau các batch.
- Không dùng proxy.

## Kết quả chạy 2026-12-12

- Batch 1–2 bị risk-control mạnh: 4/5 + 5/5 task `author_posts` fail.
- Sau ~8h cooldown, refresh tay 9 KOL bị fail: 9/9 có bài.
- Resume batch 3–10 với batch 5 / 15 phút: **0 risk-control mới**.
- Kết quả cuối: **50/50 imported, 0 skipped, 0 failed**.
- 50/50 KOL có ít nhất 1 video; KOL list 65 (gồm 15 KOL cũ/test).
- Script đã dừng (`done=true`), state lưu đầy đủ.
- Bài học: máy đủ tải; risk-control là yếu tố IP/thời điểm. Không proxy vẫn
  chạy được nếu chia nhỏ + chờ cooldown, nhưng không đảm bảo trong 1 ngày.

