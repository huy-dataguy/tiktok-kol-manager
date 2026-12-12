# 07 — Frontend spec

## 1. Nguyên tắc UX

- Desktop-first (min 1280px), mobile chỉ đọc.
- Tiếng Việt, số format `1.2K`, `1.5M`, `1.2 tỷ`.
- Ngày giờ theo `Asia/Ho_Chi_Minh`, tooltip hiển thị giờ cụ thể.
- Mọi chart có empty state và loading skeleton.
- Không hiển thị `0` khi dữ liệu là `NULL`; hiển thị `—` hoặc `N/A`.
- Filter lưu trên URL để share link.
- Thao tác ghi có confirm + toast; lỗi có message cụ thể.

## 2. Information architecture

```text
Login
└── App shell
    ├── Dashboard
    ├── KOLs
    │   ├── List
    │   ├── Detail
    │   └── Compare
    ├── Campaigns
    │   └── Booking pipeline
    ├── Alerts
    └── Settings
        ├── Tags & scoring
        ├── Sync status
        └── Users
```

## 3. App shell

- Sidebar trái: logo, nav, trạng thái sync (dot xanh/đỏ), user menu.
- Topbar: page title, global search (nickname/handle), notification bell, nút "Thêm KOL".
- Content area: max-width 1440, padding 24.
- Màu trạng thái:
  - Xanh: active/ok.
  - Vàng: warning/pending.
  - Đỏ: fail/risk.
  - Xám: paused/archived.

## 4. Login

- Card giữa màn hình, email + password, nút đăng nhập.
- Lỗi sai mật khẩu: message chung, không tiết lộ email tồn tại.
- Sau login: redirect `/dashboard`.

## 5. Dashboard

### 5.1. KPI cards (hàng đầu)

| Card | Nội dung | So sánh |
|---|---|---|
| Tổng KOL | 50 | +3 trong 30 ngày |
| Follower portfolio | 12.5M | +2.1% / 7 ngày |
| ER trung bình | 7.2% | +0.4pp / 7 ngày |
| Bài mới 7 ngày | 210 | +12% |
| Alert mở | 3 | đỏ nếu > 0 |

### 5.2. Charts

- **Portfolio follower growth**: line chart 90 ngày, tổng follower của các KOL active.
- **ER distribution**: histogram theo niche hoặc tier.
- **Top movers**: bảng 5 tăng/5 giảm follower 7 ngày.

### 5.3. Bài mới

- List 10 bài mới nhất: thumbnail, KOL, caption, view/like/ER, thời gian đăng.
- Click mở KOL detail hoặc TikTok.

### 5.4. Alerts

- 5 alert mới nhất, severity badge, link tới KOL.

## 6. KOL list

### 6.1. Bộ lọc

| Filter | Kiểu |
|---|---|
| Search | text (nickname/handle) |
| Niche | multi-select |
| Tier | multi-select |
| Status | multi-select |
| Followers | range |
| ER | range |
| Growth 7d | range |
| Có alert | toggle |
| Sync enabled | toggle |

### 6.2. Cột bảng

| Cột | Nội dung | Sort |
|---|---|---|
| KOL | avatar + nickname + handle | ✅ |
| Niche | badge | |
| Tier | badge | |
| Followers | số + growth 7d | ✅ |
| Median views 30 | số | ✅ |
| ER 30 | % | ✅ |
| Score | 0–100 + màu | ✅ |
| Bài mới 7d | số | ✅ |
| Last sync | relative time | ✅ |
| Status | badge | |
| Actions | xem, refresh, pause | |

### 6.3. Hành vi

- Row click → detail.
- Checkbox chọn nhiều → bulk tag, pause, export.
- Sticky header, pagination 20/50/100.
- Empty state: "Chưa có KOL. Thêm KOL đầu tiên."
- Error state: retry.

## 7. Thêm KOL

### 7.1. Modal 2 bước

**Bước 1 — Nhập:**

- Input: handle/link/secUid.
- Niche, tags, tier (optional).
- Checkbox "Backfill 5 pages" (default on).
- Nút "Kiểm tra".

**Bước 2 — Preview:**

- Avatar, nickname, handle, follower, verified.
- Cảnh báo nếu đã tồn tại.
- Nút "Thêm và theo dõi".

### 7.2. Trạng thái

- Resolving: spinner + text.
- Resolve fail: message + input giữ nguyên.
- Thêm thành công: toast + link tới KOL.
- Watchlist fail: KOL vẫn tạo, badge "Chưa theo dõi", nút retry.

## 8. KOL detail

### 8.1. Header

- Avatar, nickname, handle, verified, niche, tier, status.
- Follower, following, total likes, video count.
- Nút: Refresh, Backfill (admin), Edit, Pause, Book.
- Badge alert nếu có.

### 8.2. Tabs

| Tab | Nội dung |
|---|---|
| Overview | Charts + metrics chính |
| Videos | Bảng bài đăng |
| Booking | Lịch sử booking |
| Notes | Ghi chú nội bộ |
| Data | Snapshot gần nhất, watchlist status |

### 8.3. Overview charts

- **Followers**: line/area 90 ngày, có marker ngày đăng bài (optional).
- **Median views 30 + ER 30**: dual-axis hoặc 2 chart nhỏ.
- **Posting cadence**: bar chart số bài/tuần 12 tuần.
- **Top videos**: 5 bài view cao nhất 90 ngày.

### 8.4. Metric cards

| Metric | Value |
|---|---|
| Followers | 125K (+3.2% / 7d) |
| Median views 30 | 45K |
| ER 30 | 8.1% |
| Consistency | 73% |
| Outlier ratio | 3.4× |
| Posting freq | 4.2 bài/tuần |
| Score | 78.5 |

- Tooltip giải thích công thức.
- Nếu < 10 bài: hiển thị "Cần thêm dữ liệu".

### 8.5. Videos table

| Cột | Nội dung |
|---|---|
| Ngày đăng | format dd/MM/yyyy HH:mm |
| Caption | truncate 60 ký tự, tooltip full |
| Views | số |
| Likes | số |
| Comments | số |
| Shares | số |
| Saves | số |
| ER | % |
| Pinned | badge |
| Link | mở TikTok |

- Sort mặc định: mới nhất.
- Filter: 7/30/90 ngày, có pinned/không.
- Row expand: snapshot chart 30 ngày của bài.

## 9. Compare

- Chọn 2–5 KOL từ list.
- Bảng so sánh: follower, median views, ER, growth, consistency, score.
- Chart overlay follower growth (normalized 100 = ngày bắt đầu).
- Chart ER median theo tuần.

## 10. Booking pipeline

### 10.1. Kanban

Cột: Prospect, Contacted, Negotiating, Booked, Completed, Cancelled.

Card:

- Avatar + nickname.
- Campaign name.
- Giá quote.
- Ngày bắt đầu/kết thúc.
- Badge overdue nếu quá `end_date` mà chưa Completed.

### 10.2. Kéo thả

- Kéo card đổi status → gọi PATCH.
- Nếu Completed thiếu result → mở modal bắt buộc nhập.
- Optimistic update + rollback nếu lỗi.

### 10.3. Modal booking

- Campaign (select).
- KOL (preselected nếu từ detail).
- Status.
- Giá quote + currency.
- Deliverables (textarea).
- Start/end date.
- Kết quả (chỉ khi Completed): views, engagement, notes.

## 11. Campaigns

- List campaign: tên, sản phẩm, budget, thời gian, số KOL, trạng thái.
- Detail: KPI (booked, completed, total cost, total views), bảng booking.
- Tạo campaign: form đơn giản.

## 12. Alerts

- List: severity, type, KOL, message, thời gian, trạng thái.
- Filter: open/resolved, severity, type.
- Action: acknowledge, resolve, mở KOL.
- Badge trên bell theo số open.

## 13. Settings

### 13.1. Tags & scoring

- CRUD tag.
- Scoring weights (slider/tổng 100%).
- Min views để tính score.

### 13.2. Sync status

- Bảng: job, status, last run, lag, error.
- Nút "Chạy lại" (admin).
- Watchlist failures list + retry.

### 13.3. Users (admin)

- List user, role, active.
- Invite/create, reset password, deactivate.

## 14. Components

| Component | Ghi chú |
|---|---|
| `KpiCard` | value, delta, trend, tooltip |
| `MetricBadge` | ER/score với màu |
| `KolAvatar` | fallback initials |
| `GrowthCell` | số + arrow + màu |
| `TimeSeriesChart` | Recharts, responsive |
| `DataTable` | TanStack Table, sticky header |
| `FilterBar` | URL state |
| `EmptyState` | icon + text + action |
| `ErrorState` | message + retry |
| `ConfirmDialog` | cho thao tác xóa/pause |
| `Toast` | success/error |
| `SyncStatusDot` | xanh/vàng/đỏ |

## 15. Data fetching

- TanStack Query:
  - `kols` key theo filter.
  - `kol/:id` staleTime 5 phút.
  - `metrics` staleTime 10 phút.
  - `syncStatus` refetch 60s.
- Không cache dữ liệu nhạy cảm quá 15 phút.
- Prefetch KOL detail khi hover row.

## 16. Formatting

| Loại | Format |
|---|---|
| Số lượng | `1.2K`, `1.5M`, `1.2B` |
| % | 1 chữ số thập phân (`8.1%`) |
| Tiền | `5.000.000 ₫` |
| Ngày | `dd/MM/yyyy` |
| Thời gian tương đối | `2 giờ trước` |
| Null | `—` |

## 17. Accessibility & responsive

- Contrast tối thiểu AA.
- Keyboard navigation cho table/modal.
- Focus trap trong modal.
- Chart có text alternative (bảng số liệu).
- < 1024px: sidebar thu gọn, bảng horizontal scroll.
- < 768px: chỉ đọc, ẩn thao tác ghi.

## 18. Empty/error states

| Tình huống | UI |
|---|---|
| Chưa có KOL | CTA thêm KOL |
| KOL chưa đủ 10 bài | "Cần thêm dữ liệu để tính score" |
| Sync lỗi | Banner đỏ + link Settings |
| dtk down | Banner "Data engine không phản hồi" |
| Không có alert | "Không có cảnh báo" |
| Chart không có dữ liệu | "Chưa có snapshot trong khoảng này" |

## 19. Analytics events (optional)

- `kol_added`, `kol_viewed`, `compare_opened`, `booking_created`, `export_clicked`.
- Không gửi PII.
