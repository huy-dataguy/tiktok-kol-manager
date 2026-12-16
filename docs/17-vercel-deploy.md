# 17 — Deploy lên Vercel (web + api)

Cập nhật: **2026-12-12**

## 1. Kiến trúc trên Vercel

Một project duy nhất, cùng domain (không CORS, cookie first-party):

```
https://tiktok-kol-intel.vercel.app
├── /                      → SPA tĩnh build từ apps/web (Vite, output apps/web/dist)
├── /kols, /dashboard/...  → rewrite về /index.html (client-side routing)
└── /api/*                 → serverless function api/index.js
                             └── NestJS + Fastify (apps/api/dist/serverless.js)
                                  └── Neon Postgres (ap-southeast-1)
```

- Function tự khởi tạo Nest **một lần** cho mỗi lambda instance rồi tái sử dụng
  (xem `apps/api/src/serverless.ts`).
- `ScheduleModule` tắt trên serverless (`ENABLE_SCHEDULER=false`), vì cron
  trong lambda không đáng tin cậy.
- Pool Postgres mặc định 3 connection (`DB_POOL_MAX`) và đi qua pooler của Neon.
- `@fastify/middie` bị bỏ qua (`skipMiddie: true`) vì runtime Node của Vercel
  không `require()` được `path-to-regexp` ESM-only. App không dùng
  Express-style middleware nên an toàn.

## 2. Biến môi trường (Vercel → Project Settings → Environment Variables)

| Tên | Ghi chú |
|---|---|
| `DATABASE_URL` | Neon pooled connection string, `?sslmode=require` |
| `JWT_SECRET` | chuỗi random ≥ 32 ký tự (khác mọi secret local) |
| `JWT_ACCESS_TTL_SECONDS` | `900` |
| `JWT_REFRESH_TTL_SECONDS` | `604800` |
| `CORS_ORIGIN` | domain production (cùng origin nên ít tác dụng) |
| `REPORT_TIMEZONE` | `Asia/Ho_Chi_Minh` |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | chỉ dùng khi seed admin |
| `ENABLE_SCHEDULER` | `false` |
| `DB_POOL_MAX` | `3` |
| `LOG_LEVEL` | `info` |

Không đặt `NODE_ENV=production` như env var của Vercel: nó làm `npm ci` bỏ
devDependencies và build thiếu `tsc`. Vercel tự set `NODE_ENV` ở runtime.

`DTK_BASE_URL` / `DTK_DATABASE_URL` cố tình **không** cấu hình: dtk chạy local,
nên `/api/health` sẽ báo `dtkApi: down` và các endpoint sync/discovery-external
sẽ lỗi. Đây là hành vi mong đợi.

## 3. Database (Neon)

Project Neon: `tiktok-kol-intel` (AWS ap-southeast-1, Postgres 18, branch `main`,
database `kolapp`).

Chạy migration/seed vào DB production từ máy local:

```bash
export DATABASE_URL='postgresql://...@ep-...-pooler...neon.tech/kolapp?sslmode=require'
npm run migrate        # apps/api migration (Kysely)
npm run seed           # admin user + tags + settings
npm run seed:demo      # dữ liệu demo (5 KOL, video, metrics, bookings, alerts)
```

Production chạy dữ liệu CreatorPulse (144 KOC beauty mock + 24 fixture CreatorPulse + 73 KOL crawl thật dtk):

```bash
DATABASE_URL='postgresql://...' npm run migrate
DATABASE_URL='postgresql://...' npm run seed:beauty
```

`seed:beauty` chạy `scripts/seed-beauty.mjs` (reset workspace + 144 KOC beauty: 180 ngày
snapshot/metrics, 12 video/KOC, 3 campaign, 30 booking, 18 tín hiệu) rồi
`scripts/seed-creatorpulse.mjs` (import `data/creatorpulse-fixture.json` + real dtk export
`data/dtk-real-export.json`, mapping shortlist/campaign, products/stores/commerce/audience).
Xem chi tiết tại [`18-creatorpulse-migration-and-dtk-capability.md`](18-creatorpulse-migration-and-dtk-capability.md).

Muốn xoá dữ liệu demo cũ: `npm run seed:demo -- --cleanup` với cùng `DATABASE_URL`.

## 4. Deploy

CLI (đang dùng):

```bash
vercel --prod --yes          # build + deploy + alias https://tiktok-kol-intel.vercel.app
vercel logs https://tiktok-kol-intel.vercel.app --json
vercel env list production
```

`vercel.json` ở root điều khiển: install (`npm ci --include=dev`), build
(`npm run build`), output (`apps/web/dist`), function (`api/index.js`) và rewrite
`/api/*`.

Lưu ý: `vercel` CLI upload code từ máy local — `.vercelignore` chặn `.env`,
`dtk/`, `data/`, `node_modules`, `dist`, log. Không bỏ file này.

### Git integration (CI/CD)

Repo: https://github.com/huy-dataguy/tiktok-kol-intel (private).

`vercel git connect` đang lỗi *"Failed to connect … repository"* vì Vercel
GitHub App chưa được cấp quyền cho repo mới. Cần vào
GitHub → Settings → Applications → Vercel → Grant access cho repo này, sau đó:

```bash
vercel git connect https://github.com/huy-dataguy/tiktok-kol-intel
```

Khi đã kết nối, mỗi push lên `main` sẽ tự deploy production; branch khác tạo
preview. Nhớ thêm env vars cho môi trường **Preview** (hiện chỉ có Production +
Development).

## 5. Giới hạn đã biết

| Vấn đề | Hệ quả |
|---|---|
| dtk (TimescaleDB, Redis, browser-rpc) không deploy | Không crawl/sync thật; discovery chỉ tìm trong DB local |
| Cron tắt | Metrics không tự tính; dữ liệu demo là tĩnh |
| Data production là mock deterministic từ CSV beauty | Số liệu minh họa cho demo; muốn số thật phải chạy dtk rồi sync |
| Serverless cold start | Request đầu tiên sau idle chậm vài trăm ms–vài giây |
| Neon free tier | Compute auto-suspend; request đầu sau suspend chậm hơn |

Muốn có dtk production: dựng trên VPS riêng (Docker compose + TimescaleDB +
Redis + browser), rồi trỏ `DTK_BASE_URL`/`DTK_DATABASE_URL` của Vercel vào đó.
