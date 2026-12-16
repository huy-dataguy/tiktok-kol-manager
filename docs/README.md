# Bộ specs — TikTok KOL/KOC Intelligence

Dự án: theo dõi KOL/KOC TikTok, phân tích hiệu suất theo thời gian, quản lý pipeline booking để chọn người làm quảng bá sản phẩm.

Trạng thái: **MVP đã chạy trên Linux** (dtk + TimescaleDB Docker + app native). Đang mở rộng danh sách KOL và proxy residential trước khi lên production.

## 1. Quyết định đã chốt

| ID | Quyết định | Lý do |
|---|---|---|
| ADR-01 | Dùng `Evil0ctal/Douyin_TikTok_Download_API` v5 làm **data plane** | Có watchlist, snapshot history, archive, REST, identity pool, signature có sẵn |
| ADR-02 | **Không fork** repo crawl ở giai đoạn MVP | Giảm maintenance; chỉ đọc dữ liệu đã lưu |
| ADR-03 | App đọc trực tiếp `content_snapshots` trong Postgres của dtk | API/console của dtk không expose snapshot history |
| ADR-04 | App DB tách riêng (`kolapp`), cùng instance Postgres | Không trộn schema với dtk; dễ backup/restore |
| ADR-05 | Watchlist 24h, 1 request/KOL/ngày, chỉ lấy metadata | 50 KOL × 20 bài/ngày là quá đủ; không tải media |
| ADR-06 | Backend **NestJS + Fastify + Kysely**, frontend **React + Vite + TypeScript** | Clean Architecture, quen thuộc với tư duy .NET; SQL rõ ràng cho analytics |
| ADR-07 | 2–3 proxy residential sticky + direct egress | 1 proxy = 1 identity; đủ throughput và giảm rủi ro chặn |
| ADR-08 | MVP chỉ TikTok | Tránh scope creep; Douyin để sau |

## 2. Mục tiêu MVP

- Quản lý danh sách ~50 KOL/KOC.
- Theo dõi follower, view, like, comment, share, save **theo ngày**.
- Tính ER, view median, growth, tần suất đăng, độ ổn định.
- Xếp hạng KOL theo ngành hàng và mục tiêu campaign.
- Quản lý pipeline booking: prospect → contacted → negotiating → booked → completed.
- Cảnh báo KOL tụt hiệu suất, ngừng đăng, hoặc mất dữ liệu.
- Xuất CSV/Excel phục vụ họp tuần.

## 3. Không nằm trong MVP

- Nhân khẩu học audience (tuổi/giới tính/vùng) — cần TikTok Creator Marketplace hoặc tool trả phí.
- Phát hiện fake follower chính xác — chỉ có heuristic.
- Tự động liên hệ/đàm phán với KOL.
- Đăng bài, nhắn tin, chạy ads.
- TikTok Shop, attribution doanh số.
- Tải và lưu video/ảnh.
- Đa nền tảng (Instagram, YouTube, Douyin).

## 4. Tài liệu

| File | Nội dung |
|---|---|
| [01-data-source-analysis.md](01-data-source-analysis.md) | Đánh giá repo dtk, rate limit 3 tầng, capacity math, gaps |
| [02-prd.md](02-prd.md) | Yêu cầu sản phẩm, user stories, acceptance criteria |
| [03-architecture.md](03-architecture.md) | System context, Clean Architecture, stack, deployment |
| [04-data-model.md](04-data-model.md) | Schema app DB, mapping từ dtk, metric definitions |
| [05-api-spec.md](05-api-spec.md) | REST API contract |
| [06-collection-plan.md](06-collection-plan.md) | Kế hoạch 50 KOL, proxy, lịch chạy, runbook |
| [07-frontend-spec.md](07-frontend-spec.md) | Màn hình, component, chart, UX |
| [08-roadmap.md](08-roadmap.md) | Phase, task, estimate, acceptance |
| [09-implementation-status.md](09-implementation-status.md) | Đã implement gì, còn gì, known issues |
| [10-local-windows-test.md](10-local-windows-test.md) | Chạy dtk native trên Windows (test mode), proxy, chuyển production |
| [11-capacity-and-history-plan.md](11-capacity-and-history-plan.md) | 100 KOL cần gì, giới hạn backfill 400 bài, kế hoạch dữ liệu 6–12 tháng |
| [12-engagement-timing-features.md](12-engagement-timing-features.md) | Backlog: heatmap giờ đăng, growth follower/tổng tim, hot-post watch, comment timeline |
| [13-top50-kol-koc-vn-2026.md](13-top50-kol-koc-vn-2026.md) | Danh sách curated top 50 KOL/KOC TikTok Việt Nam đang nổi 12/2026 |
| [14-beauty-200-kol-koc-vn-2026.md](14-beauty-200-kol-koc-vn-2026.md) | Shortlist 200 KOL/KOC beauty cho Colorkey: son, mặt nạ, sữa rửa mặt, live |
| [15-local-linux-deploy.md](15-local-linux-deploy.md) | Triển khai Linux: TimescaleDB Docker, dtk/browser native, start/stop/backup, verify |
| [16-product-blueprint.md](16-product-blueprint.md) | Blueprint sản phẩm: discovery search-first, feature map dtk, roadmap, non-goals |
| [17-vercel-deploy.md](17-vercel-deploy.md) | Deploy web + API lên Vercel, Neon Postgres, env vars, giới hạn serverless |
| [18-creatorpulse-migration-and-dtk-capability.md](18-creatorpulse-migration-and-dtk-capability.md) | Migrate web CreatorPulse, kết hợp data thật dtk + mock, phân tích field crawl được/không crawl được |
| [19-external-data-providers.md](19-external-data-providers.md) | Thiết kế lấy dữ liệu thương mại/nhân khẩu học từ provider ngoài (official + paid API), provenance estimated/verified, schema & rollout |

Bàn giao & lịch sử:

- [`../HANDOFF.md`](../HANDOFF.md) — trạng thái tổng thể, việc tiếp theo.
- [`../devlog/`](../devlog/README.md) — nhật ký kỹ thuật từng phiên.

## 5. Thuật ngữ

| Thuật ngữ | Nghĩa |
|---|---|
| KOL/KOC | Người sáng tạo nội dung; KOC thiên về trải nghiệm/affiliate |
| dtk | Repo `Evil0ctal/Douyin_TikTok_Download_API` |
| Identity | Một "phiên" gồm cookie + fingerprint + proxy, dùng để gọi TikTok |
| Watchlist | Danh sách mục tiêu được dtk thu thập định kỳ |
| Snapshot | Một dòng số liệu tại thời điểm T trong `content_snapshots` |
| ER | Engagement Rate = (like + comment + share) / view |
| Median views | Trung vị view của N bài gần nhất, chống outlier |
| Backfill | Một lần lấy sâu lịch sử bài cũ (không lấy được view quá khứ) |

## 6. Câu hỏi còn mở

1. Laptop Linux: CPU/RAM/ổ trống bao nhiêu? (tối thiểu khuyến nghị 4 vCPU / 8 GB / 30 GB trống)
2. Proxy provider nào? Cần sticky session (1 IP cho 1 identity), residential, có API quản lý.
3. Team dùng chung bao nhiêu người? Có cần phân quyền admin/analyst/viewer không?
4. Có cần truy cập từ xa ngoài LAN không? (khuyến nghị Tailscale, không mở public)
5. Danh sách KOL có sẵn ở dạng nào? (CSV handle/link, hay danh sách tay)
6. Ngành hàng chính xác của sản phẩm để gắn tag/niche.
