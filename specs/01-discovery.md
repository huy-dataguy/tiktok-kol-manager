# 01 — Discovery

## Mục tiêu

Cho phép brand/agency gõ một từ khoá (sản phẩm, ngành hàng, handle) và thấy:
1. KOL đã track khớp trong DB.
2. Tài khoản TikTok mới khớp qua dtk.

Từ kết quả, thêm KOL vào watchlist để bắt đầu tracking.

## Non-goals

- Không search posts (cần TikTok login identity).
- Không phân trang quá 10 kết quả TikTok/keyword (guest limit).
- Không product/shop reverse discovery.

## API

`GET /api/discovery/search?q=<keyword>&limit=20`

- `q`: 2–100 ký tự.
- `limit`: 1–20, mặc định 20 (áp cho local).
- Auth: mọi user đã đăng nhập.

Response:

```json
{
  "data": {
    "query": "beauty",
    "local": [
      { "id": "...", "handle": "...", "nickname": "...", "followers": 758100,
        "medianViews30": 22950, "erMedian30": 0.017, "score": 27.4,
        "firstSeenAt": "2026-12-11T...", "shortlisted": false }
    ],
    "tiktok": [
      { "source": "tiktok", "uid": "...", "secUid": "...", "handle": "...",
        "nickname": "...", "followers": 58300, "totalLikes": 152675,
        "tracked": false, "kolId": null }
    ],
    "warnings": []
  }
}
```

## Hành vi

- Local search: nickname, handle, bio, mô tả video; ILIKE, limit.
- External: `dtk.searchAuthors(keyword)`; tối đa 10.
- Dedupe theo `sec_uid`; nếu đã track → `tracked=true`, `kolId`.
- dtk lỗi → trả local + `warnings`, HTTP 200.

## UI

- Trang `/discovery`, nav “Khám phá”.
- Search + gợi ý từ khoá.
- Khu local: card metric + link hồ sơ.
- Khu TikTok: card follower/tổng tim + nút “Thêm & theo dõi”.
- Thêm: `POST /api/kols` với `input=@handle`, `autoWatch=true`, `backfillPages=0`.

## Acceptance

- `q=beauty` trả ≥1 local và 10 TikTok trên stack thật.
- Thêm `@diep.lez` từ UI → có trong KOL list.
- dtk lỗi không làm hỏng trang.
