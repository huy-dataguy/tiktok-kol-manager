# 2026-12-12 — Exploratory analytics UI (correction)

## Bối cảnh

Bản UI trước đó đi theo hướng “decision-first”: dashboard hỏi “Hôm nay nên làm gì?”,
verdict “Nên book”, checklist đúng/sai. Hướng này **sai với cách brand làm việc**:
họ tự quyết theo sản phẩm, ngân sách, quy mô chiến dịch; web không nên áp đặt.

## Hướng đúng

Web là **công cụ dữ liệu trực quan để brand tự đánh giá, lọc, so sánh**:
- Không verdict “nên book”.
- Không action “hôm nay nên làm gì”.
- Tập trung vào phân bố, tương quan, xếp hạng theo metric, giá cast, views/1Mđ,
  mô phỏng ngân sách.

## Đã thay đổi

### Dashboard — Market Explorer

- Bộ lọc: ngành, tier, ngân sách tối đa/KOL, ER tối thiểu.
- KPI: số KOL, follower portfolio, ER trung vị, giá cast trung vị.
- **Scatter**: ER (%) × median views, bong bóng = follower, màu theo ngành.
- **Phân bố follower** và **phân bố giá cast**.
- **Xếp hạng theo chỉ số**: median views / ER / followers / growth / giá thấp.
- **Mô phỏng ngân sách**: số KOL phù hợp, số bài, reach, engagement, CPM thực tế,
  bảng KOL theo views/1Mđ.
- Top tăng follower + bài mới 48h (dữ liệu tham khảo).

### Danh sách KOC

- Bỏ cột verdict “Nên book”.
- Cột: followers, median views, ER, growth, giá ước tính, **views/1Mđ**.
- Filter ngân sách tối đa/KOL.
- Tick 2–5 KOL để so sánh.
- Banner: “Dữ liệu để bạn tự đánh giá”.

### KOL detail

- Bỏ panel “KẾT LUẬN ĐỂ BOOK”.
- **Signal strip**: giá cast, ER, median views, followers.
- Chart **view 12 bài gần nhất**.
- Pie **cơ cấu tương tác** (like/comment/share/save).
- **Mô phỏng ngân sách**: ngân sách/bài, tổng ngân sách → số bài, reach,
  engagement, cost/1K views.
- Giữ chart 180 ngày, insights, booking.

### Compare

- Bỏ banner “Nên chọn”.
- Card từng KOL + metric bars (ER, median views, followers, giá).
- Bảng số đầy đủ, thêm giá ước tính.

### Campaigns

- Banner tổng booking/hoàn thành/views/giá trị.
- Cột bookings, hoàn thành, views.

## Verify

- Typecheck + build pass.
- Playwright:
  - Dashboard “Thị trường KOC”, scatter + 2 bar chart + budget simulator.
  - KOL list 20 dòng, price + views/1M, compare bar.
  - Compare 2 card, 4 metric bars, không “Nên chọn”.
  - Detail signal strip, bar + pie, budget simulator, không “KẾT LUẬN”.

## Việc tiếp theo

1. Thêm filter theo dải follower/giá dạng range.
2. Chart so sánh phân bố view giữa các KOL.
3. Export báo cáo PDF/CSV theo bộ lọc.
4. Tooltip glossary metric.
