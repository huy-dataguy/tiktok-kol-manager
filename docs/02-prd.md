# 02 — PRD: TikTok KOL/KOC Intelligence

## 1. Vấn đề

Team marketing đang chọn KOL/KOC để book quảng bá sản phẩm dựa trên cảm tính hoặc số liệu rời rạc. Không có nơi lưu:

- Ai đang được theo dõi, ngành hàng gì.
- Hiệu suất từng bài theo thời gian.
- KOL nào đang lên, đang xuống, đang ngừng đăng.
- Đã từng book ai, giá bao nhiêu, kết quả ra sao.

Hệ quả: chọn sai người, trả giá cao so với hiệu quả, không biết KOL nào thực sự kéo tương tác.

## 2. Người dùng

| Persona | Vai trò | Nhu cầu chính |
|---|---|---|
| Marketing Manager | Quyết định book | So sánh KOL, xem hiệu suất, duyệt ngân sách |
| KOL Executive | Vận hành pipeline | Thêm KOL, cập nhật trạng thái, ghi chú, đàm phán |
| Data Analyst | Phân tích | Xuất dữ liệu, kiểm tra metric, tìm outlier |
| Admin | Quản trị | Quản lý user, cấu hình sync, xử lý lỗi |

## 3. Mục tiêu và success metrics

### 3.1. Mục tiêu 90 ngày

- Quản lý 50 KOL/KOC trong một hệ thống duy nhất.
- Dữ liệu follower/view/like cập nhật hằng ngày, độ trễ < 26h.
- Giảm thời gian tổng hợp báo cáo tuần từ vài giờ xuống < 15 phút.
- Có dữ liệu ít nhất 8 tuần trước khi quyết định book lần đầu dựa trên score.

### 3.2. Success metrics

| Metric | Target |
|---|---|
| KOL add thành công (resolve được profile) | ≥ 95% |
| Daily sync thành công | ≥ 95% ngày |
| Data freshness | < 26h |
| Dashboard load (50 KOL, 90 ngày) | < 2s |
| Báo cáo tuần export | < 1 phút |
| Tỉ lệ booking có ghi kết quả sau campaign | ≥ 80% |

## 4. User stories

### 4.1. Quản lý KOL

- **US-01**: Là KOL Executive, tôi muốn thêm KOL bằng handle/link và gắn ngành hàng, để bắt đầu theo dõi.
- **US-02**: Tôi muốn xem danh sách KOL với follower, growth, view median, ER, trạng thái, để lọc người phù hợp.
- **US-03**: Tôi muốn xem chi tiết một KOL: growth, bài gần đây, hiệu suất từng bài, để đánh giá.
- **US-04**: Tôi muốn tạm dừng theo dõi một KOL mà vẫn giữ dữ liệu cũ.
- **US-05**: Tôi muốn gắn tag/niche/tier cho KOL để phân nhóm.

### 4.2. Phân tích

- **US-06**: Tôi muốn xem view/like/comment/share/save của từng bài theo ngày.
- **US-07**: Tôi muốn xem ER, view median, growth 7/30 ngày, tần suất đăng, độ ổn định.
- **US-08**: Tôi muốn so sánh 2–5 KOL cạnh nhau.
- **US-09**: Tôi muốn thấy KOL đang lên/đang xuống trong 7 ngày.
- **US-10**: Tôi muốn xuất CSV dữ liệu KOL/bài đăng để họp.

### 4.3. Booking

- **US-11**: Tôi muốn tạo campaign với ngân sách, sản phẩm, mục tiêu.
- **US-12**: Tôi muốn thêm KOL vào pipeline booking với trạng thái, giá quote, deliverable.
- **US-13**: Tôi muốn cập nhật kết quả sau campaign (view, engagement thực tế).
- **US-14**: Tôi muốn xem lịch sử book của một KOL để tránh lặp lại người kém hiệu quả.

### 4.4. Vận hành

- **US-15**: Tôi muốn biết sync có lỗi không, KOL nào đang fail.
- **US-16**: Tôi muốn nhận cảnh báo khi KOL tụt ER, ngừng đăng, hoặc mất dữ liệu.
- **US-17**: Là Admin, tôi muốn phân quyền admin/analyst/viewer.

## 5. Yêu cầu chức năng

### 5.1. FR-01 — Thêm và quản lý KOL

- Input: handle (`@abc`), link profile, hoặc `secUid`.
- Hệ thống resolve qua dtk, lưu `sec_uid`, `author_uid`, `unique_id`, nickname, avatar, followers.
- Tự động thêm watchlist 24h.
- Cho phép backfill 5 pages (mặc định) để lấy bài cũ.
- Không cho trùng `sec_uid`.
- Nếu resolve fail: lưu trạng thái `pending_resolve`, cho phép thử lại.

### 5.2. FR-02 — Đồng bộ dữ liệu

- Sync snapshots mỗi 15 phút (incremental theo `ts`).
- Sync archive content mỗi 15 phút.
- Tính daily rollup một lần/ngày, sau khi watchlist chạy xong.
- Ghi `sync_state` (watermark, last run, status, error).
- Retry 3 lần với backoff; alert sau 3 lần fail.

### 5.3. FR-03 — Metrics

Tính và lưu:

- Follower, following, total likes, video count theo ngày.
- View, like, comment, share, save theo ngày cho từng bài.
- ER per video, ER median 30 bài.
- Median views 30 bài.
- Growth 7/30 ngày.
- Posting frequency 28 ngày.
- Consistency 30 bài.
- Outlier ratio.
- Composite score (cấu hình trọng số).

### 5.4. FR-04 — Dashboard

- KPI cards: tổng KOL, tổng follower, ER trung bình, bài mới trong 7 ngày, alert.
- Top movers: tăng/giảm follower, ER, view median.
- Biểu đồ follower growth của portfolio.
- Phân bố ER theo niche.
- Danh sách bài mới nhất của các KOL đang theo dõi.

### 5.5. FR-05 — KOL detail

- Header: avatar, tên, handle, niche, tier, follower, trạng thái.
- Chart follower 90 ngày.
- Chart view median + ER 90 ngày.
- Bảng bài đăng: ngày, caption, view, like, comment, share, save, ER.
- Tab booking history.
- Tab notes.
- Nút refresh/backfill (admin).

### 5.6. FR-06 — Booking

- Campaign: tên, sản phẩm, mục tiêu, ngân sách, thời gian.
- Booking: KOL, campaign, trạng thái, giá quote, deliverable, ngày bắt đầu/kết thúc.
- Pipeline kanban: Prospect, Contacted, Negotiating, Booked, Completed, Cancelled.
- Kết quả sau campaign: view thực tế, engagement thực tế, ghi chú.
- Audit log mọi thay đổi trạng thái/giá.

### 5.7. FR-07 — Alert

- Follower giảm > 3% trong 7 ngày.
- ER median giảm > 30% so với 30 ngày trước.
- Không có bài mới > 14 ngày (với KOL active).
- Bài mới bị deleted/private.
- Watchlist entry fail ≥ 2 lần.
- Sync lag > 2h.
- Kênh: in-app, email, Telegram webhook (chọn 1–2).

### 5.8. FR-08 — Export

- CSV KOL list theo filter hiện tại.
- CSV bài đăng của một KOL hoặc campaign.
- CSV snapshot daily theo khoảng thời gian.
- Không export raw payload.

### 5.9. FR-09 — Auth & phân quyền

- Đăng nhập email/password.
- Role: Admin (toàn quyền), Analyst (đọc + export + booking note), Viewer (chỉ đọc).
- Session: access token 15 phút + refresh token httpOnly 7 ngày.
- Audit log cho thao tác ghi.

## 6. Yêu cầu phi chức năng

| ID | Yêu cầu |
|---|---|
| NFR-01 | Chạy trên laptop Linux 4 vCPU / 8 GB RAM / 30 GB trống (tối thiểu) |
| NFR-02 | Dashboard p95 < 2s với 50 KOL, 12 tháng dữ liệu |
| NFR-03 | API p95 < 500ms cho query thường |
| NFR-04 | Sync idempotent, có thể chạy lại không nhân đôi dữ liệu |
| NFR-05 | Backup Postgres nightly, giữ 14 bản; test restore mỗi tháng |
| NFR-06 | Không lộ API key/proxy credential trong log |
| NFR-07 | DB app dùng role riêng; DB dtk chỉ đọc |
| NFR-08 | UI tiếng Việt, timezone `Asia/Ho_Chi_Minh`, số format `1.2K/1.5M` |
| NFR-09 | Responsive desktop-first; mobile chỉ đọc |
| NFR-10 | Có healthcheck và trang sync status |

## 7. Acceptance criteria

### 7.1. Data pipeline

- [ ] Thêm 50 KOL từ CSV; ≥ 48 resolve thành công; 2 lỗi hiển thị lý do.
- [ ] Sau 24h, mỗi KOL có ít nhất 1 snapshot follower và 1 snapshot cho mỗi bài mới.
- [ ] Snapshot view/like của 1 bài tăng theo thời gian và khớp với TikTok tại thời điểm kiểm tra (sai số < 1%).
- [ ] Sync chạy lại 3 lần không tạo duplicate daily row.
- [ ] Xóa một KOL khỏi watchlist không xóa dữ liệu đã lưu.

### 7.2. Metrics

- [ ] ER của 10 bài spot-check khớp công thức `(like+comment+share)/view`.
- [ ] Median views 30 bài khớp tính tay.
- [ ] Growth 7 ngày khớp `(follower_t - follower_t-7)/follower_t-7`.
- [ ] KOL không có đủ dữ liệu hiển thị `N/A`, không hiển thị 0 sai.

### 7.3. UI

- [ ] Dashboard load < 2s với 50 KOL.
- [ ] KOL list filter theo niche/follower/ER/growth/status.
- [ ] KOL detail chart 90 ngày render đúng, có tooltip.
- [ ] Booking kanban kéo thả đổi trạng thái, có audit.
- [ ] Export CSV mở được bằng Excel, UTF-8 có BOM.

### 7.4. Vận hành

- [ ] Sync fail 3 lần → alert.
- [ ] Watchlist entry fail → hiển thị trong trang Data Health.
- [ ] Backup restore thành công trên máy staging.
- [ ] Không có secret trong repo/log.

## 8. Ngoài phạm vi

- Nhân khẩu học audience, reach thật, fake follower detection chính xác.
- TikTok Shop, attribution doanh số, mã giảm giá.
- Tự động liên hệ/đàm phán.
- Đăng bài, comment, follow, nhắn tin.
- Tải media.
- Đa nền tảng.
- Mobile app native.

## 9. Rủi ro sản phẩm

| Rủi ro | Giảm thiểu |
|---|---|
| Dữ liệu không đủ tin để book | Kết hợp score với đánh giá thủ công và kết quả campaign |
| KOL thay đổi handle/nội dung | Theo dõi `secUid`, không dùng handle làm khóa |
| TikTok chặn | Proxy + identity + backoff; chấp nhận gián đoạn |
| Team không cập nhật booking result | Bắt buộc trường kết quả khi chuyển Completed |
| Scope creep sang đa nền tảng | Giữ MVP TikTok 8–12 tuần |
