# 08 — Roadmap và kế hoạch triển khai

## 1. Nguyên tắc

- **Validate data trước, build UI sau.** Nếu dtk không lấy được dữ liệu ổn định cho 5 KOL, không build dashboard.
- **MVP nhỏ, chạy thật.** 50 KOL, 1 người dùng admin, sau đó mở rộng.
- **Không fork dtk.** Chỉ đọc DB + gọi REST.
- **Mỗi phase có demo + acceptance.**

## 2. Phase 0 — Data spike (3–5 ngày)

### Mục tiêu

Chứng minh dtk lấy đúng dữ liệu cho 5 KOL trong 3 ngày liên tiếp.

### Việc cần làm

- [ ] Cài Linux (Ubuntu/Debian) trên laptop, cập nhật driver, Docker.
- [ ] Clone dtk, chạy `docker compose up`, mở console.
- [ ] Cấu hình 1–2 proxy residential sticky; mint identity; test.
- [ ] Tạo API key `tiktok:read` + `identity:manage`, role operator.
- [ ] Thêm 5 KOL (1 nano, 1 micro, 1 mid, 1 macro, 1 KOL ít bài).
- [ ] Watchlist 24h; backfill 5 pages.
- [ ] Query `content_snapshots` kiểm tra:
  - follower theo ngày,
  - view/like/comment/share/save theo bài.
- [ ] Đo:
  - thời gian 1 watchlist run,
  - tỉ lệ empty response,
  - số identity bị cooldown,
  - dung lượng DB sau 3 ngày.
- [ ] Viết báo cáo spike: pass/fail + số liệu thực.

### Acceptance

- [ ] 5/5 KOL có profile + ≥ 10 bài.
- [ ] Mỗi ngày có ít nhất 1 snapshot follower/KOL.
- [ ] View/like tăng và khớp TikTok (sai số < 1%).
- [ ] Không có watchlist fail kéo dài > 2 lần.
- [ ] DB tăng < 100 MB cho 5 KOL/3 ngày.

### Go/No-go

- **Go** nếu ≥ 4/5 KOL ổn định.
- **No-go** nếu empty response > 50% hoặc watchlist fail liên tục → thử proxy khác/API trả phí.

## 3. Phase 1 — Data pipeline + app skeleton (1 tuần)

### Backend

- [ ] Khởi tạo NestJS + Fastify + Kysely + Zod.
- [ ] Docker Compose app (api, worker, web).
- [ ] Migration `001_init`: user, kol, video, snapshot daily, sync_state.
- [ ] Auth login/refresh/me; seed admin.
- [ ] `DtkAdminClient`:
  - resolve profile,
  - add/pause/resume watchlist,
  - backfill,
  - task status.
- [ ] `DtkReadRepository`:
  - đọc snapshots theo watermark,
  - đọc archived contents/authors,
  - tạo view `app_read`.
- [ ] `AddKolUseCase`: resolve → upsert → watchlist.
- [ ] `SyncSnapshotsUseCase`: snapshot → daily upsert.
- [ ] `SyncArchiveUseCase`: archived contents → video.
- [ ] `GET /api/kols`, `POST /api/kols`, `GET /api/kols/:id`.
- [ ] `GET /api/sync/status`.

### Frontend

- [ ] Vite + React + TS + Tailwind + shadcn.
- [ ] Login page + auth guard.
- [ ] App shell + sidebar.
- [ ] KOL list (table + filter cơ bản).
- [ ] Add KOL modal (resolve + preview).
- [ ] KOL detail header + metric cards (chưa cần chart đẹp).

### Acceptance

- [ ] Thêm 50 KOL từ CSV qua API/script.
- [ ] Sync chạy 3 lần không duplicate.
- [ ] KOL list hiển thị đúng follower/ER.
- [ ] Login/logout hoạt động.

## 4. Phase 2 — Analytics + dashboard (1 tuần)

- [ ] `ComputeDailyMetricsUseCase`:
  - ER, median views, growth, consistency, outlier, cadence, score.
- [ ] `GET /api/kols/:id/metrics`, `/videos`, `/compare`.
- [ ] `GET /api/dashboard/summary`, `/top-movers`, `/new-videos`.
- [ ] Chart follower, median views, ER (Recharts).
- [ ] Dashboard KPIs + top movers + new videos.
- [ ] KOL detail tabs Overview/Videos.
- [ ] Export CSV KOL + video.
- [ ] Format số/ngày/%, empty states.

### Acceptance

- [ ] 10 video spot-check ER khớp công thức.
- [ ] Dashboard 50 KOL load < 2s.
- [ ] Chart 90 ngày render đúng.
- [ ] CSV mở bằng Excel, UTF-8.

## 5. Phase 3 — Booking + alert (1 tuần)

- [ ] Migration `002_booking`: campaign, booking, alert, audit.
- [ ] CRUD campaign/booking.
- [ ] Kanban pipeline + kéo thả.
- [ ] Ràng buộc Completed phải có result.
- [ ] Audit log thao tác.
- [ ] Alert rules:
  - follower drop,
  - ER drop,
  - no post,
  - watchlist fail,
  - sync lag.
- [ ] Alert list + badge + acknowledge/resolve.
- [ ] Email/Telegram webhook (chọn 1).

### Acceptance

- [ ] Tạo campaign + 5 booking, kéo qua các trạng thái.
- [ ] Completed thiếu result bị chặn.
- [ ] Alert xuất hiện trong 1h sau sync.
- [ ] Audit log ghi đủ actor/time/before/after.

## 6. Phase 4 — Hardening (3–5 ngày)

- [ ] Backup script + cron + test restore.
- [ ] Healthcheck + trang Data Health.
- [ ] Rate limit app API.
- [ ] Role viewer/analyst/admin đầy đủ.
- [ ] Log rotation, disk guard.
- [ ] Pin dtk image tag; viết upgrade runbook.
- [ ] Integration test với Postgres testcontainers.
- [ ] Tài liệu vận hành 1 trang.

### Acceptance

- [ ] Restore thành công trên máy staging.
- [ ] Không có secret trong repo/log.
- [ ] Sync lag < 2h trong 7 ngày.
- [ ] Không có alert critical chưa xử lý.

## 7. Tổng thời gian

| Phase | Thời gian | Output |
|---|---:|---|
| 0 — Data spike | 3–5 ngày | Go/No-go + số liệu thật |
| 1 — Pipeline + skeleton | 1 tuần | Thêm KOL, sync, list |
| 2 — Analytics + dashboard | 1 tuần | Chart, metrics, export |
| 3 — Booking + alert | 1 tuần | CRM + cảnh báo |
| 4 — Hardening | 3–5 ngày | Backup, bảo mật, docs |
| **Tổng** | **~4 tuần** | MVP chạy thật |

Nếu làm part-time: 6–8 tuần.

## 8. Backlog sau MVP

| Ưu tiên | Việc |
|---|---|
| P1 | So sánh nhiều KOL, lưu view compare |
| P1 | Alert nâng cao (ER drop theo niche, outlier) |
| P2 | Comment sentiment (chỉ post quan trọng) |
| P2 | Fake follower heuristic (follower/view ratio, spike) |
| P2 | TikTok Creator Marketplace import (audience) |
| P3 | Đa nền tảng (Instagram, YouTube) |
| P3 | Dự báo view/ER bằng ML đơn giản |
| P3 | Tự động tạo báo cáo PDF |

## 9. Rủi ro và mitigation

| Rủi ro | Xác suất | Ảnh hưởng | Mitigation |
|---|---|---|---|
| dtk bị TikTok chặn | Trung bình | Cao | 2–3 proxy, cooldown, update repo |
| dtk đổi schema | Trung bình | Trung bình | View `app_read`, integration test, pin version |
| Không đủ dữ liệu để score | Cao | Trung bình | Chờ 8 tuần; hiển thị N/A; dùng metrics thô |
| Team không cập nhật booking result | Cao | Trung bình | Bắt buộc khi Completed; nhắc qua alert |
| Scope creep đa nền tảng | Cao | Trung bình | Giữ MVP TikTok 8–12 tuần |
| Vi phạm ToS | Trung bình | Cao | Public data, rate limit, tham vấn pháp lý |
| Laptop không đủ RAM | Trung bình | Trung bình | Tắt browser container; nâng RAM; chạy VPS |

## 10. Checklist trước khi code

- [ ] Chốt laptop specs (RAM/disk).
- [ ] Chốt proxy provider + cách quản lý.
- [ ] Chốt danh sách 50 KOL + niche.
- [ ] Chốt người dùng/role.
- [ ] Chốt có cần truy cập ngoài LAN.
- [ ] Chốt có cần comment sentiment.
- [ ] Chốt ngân sách proxy/tháng.
- [ ] Đọc và chấp nhận rủi ro ToS.

## 11. Definition of Done cho MVP

- 50 KOL chạy ổn định 14 ngày.
- Dữ liệu daily đầy đủ, không mất ngày nào.
- Dashboard + KOL detail dùng được hằng ngày.
- Booking pipeline có ít nhất 10 booking thật.
- Backup/restore đã test.
- Tài liệu bàn giao: setup, runbook, API, schema.
