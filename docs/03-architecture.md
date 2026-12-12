# 03 — Kiến trúc hệ thống

## 1. System context

```text
┌──────────────┐        ┌─────────────────────┐        ┌──────────────┐
│ Marketing /  │ HTTPS  │  KOL App (React +   │  HTTP  │  App API     │
│ KOL Exec /   │───────▶│  Vite, static)      │───────▶│  (NestJS)    │
│ Analyst      │        └─────────────────────┘        └──────┬───────┘
└──────────────┘                                              │
                                                              │ SQL (read)
                                                              ▼
┌─────────────────────┐   REST (admin/data)   ┌──────────────────────────┐
│  App Worker         │──────────────────────▶│  dtk API (FastAPI)       │
│  (BullMQ, sync,     │                       │  /api/v1/...             │
│   metrics, alerts)  │                       └────────────┬─────────────┘
└─────────┬───────────┘                                    │
          │ SQL (read/write)                               │
          ▼                                                ▼
┌─────────────────────┐                       ┌──────────────────────────┐
│  App DB (Postgres)  │                       │  dtk Postgres/Timescale  │
│  kolapp             │                       │  content_snapshots,      │
│  kol, video, ...    │                       │  archived_*, watchlist   │
└─────────────────────┘                       └──────────────────────────┘
                                                          ▲
                                                          │ fetch
                                                ┌─────────┴──────────┐
                                                │ dtk Worker          │
                                                │ + identity pool     │
                                                │ + proxies           │
                                                └─────────┬──────────┘
                                                          │
                                                          ▼
                                                       TikTok
```

## 2. Thành phần

| Thành phần | Vai trò | Công nghệ |
|---|---|---|
| `dtk-api` | REST/MCP, console, auth, archive read | Python FastAPI (repo) |
| `dtk-worker` | Fetch, parse, snapshot, watchlist | Python (repo) |
| `dtk-postgres` | Archive + Timescale snapshots | PostgreSQL + TimescaleDB |
| `dtk-redis` | Queue, lease, rate limit bucket | Redis |
| `kolapp-api` | API cho UI, auth, use case | NestJS + Fastify |
| `kolapp-worker` | Sync dtk → app DB, metrics, alert | NestJS + BullMQ |
| `kolapp-web` | React SPA | React + Vite, serve bằng Nginx/Caddy |
| `caddy` | Reverse proxy, TLS nội bộ | Caddy |
| `backup` | pg_dump định kỳ | cron + script |

## 3. Clean Architecture

### 3.1. Nguyên tắc

- Domain không phụ thuộc framework, DB, HTTP.
- Application chỉ phụ thuộc domain + port interfaces.
- Infrastructure implement port.
- Interface (HTTP/controller) chỉ chuyển đổi request/response.
- Dependency rule: ngoài → trong. Không import ngược.

```text
src/
├── domain/                 # entities, value objects, domain services
│   ├── kol/
│   ├── video/
│   ├── metrics/
│   ├── booking/
│   └── shared/
├── application/            # use cases, DTO, ports
│   ├── use-cases/
│   │   ├── add-kol.ts
│   │   ├── sync-snapshots.ts
│   │   ├── compute-daily-metrics.ts
│   │   ├── get-kol-dashboard.ts
│   │   └── create-booking.ts
│   └── ports/
│       ├── dtk-admin-client.ts
│       ├── dtk-read-repository.ts
│       ├── app-repository.ts
│       ├── clock.ts
│       └── notifier.ts
├── infrastructure/         # adapters
│   ├── dtk/
│   │   ├── dtk-admin.client.ts
│   │   └── dtk-read.repository.ts
│   ├── persistence/
│   │   ├── app.repository.ts
│   │   ├── migrations/
│   │   └── kysely.ts
│   ├── queue/
│   ├── auth/
│   └── config/
└── interface/              # HTTP, presenters, guards, cron
    ├── http/
    │   ├── controllers/
    │   ├── presenters/
    │   └── dto/
    └── jobs/
```

### 3.2. Module map

| Module | Trách nhiệm |
|---|---|
| `identity` | User, role, login, refresh token |
| `kol` | CRUD KOL, resolve profile, watchlist sync |
| `tracking` | Sync snapshots/archive, daily rollup |
| `analytics` | Metrics, scoring, ranking, compare |
| `booking` | Campaign, booking pipeline, result |
| `alerting` | Rule evaluation, notification |
| `admin` | Sync status, settings, audit |

### 3.3. Ports/adapters

| Port | Adapter | Ghi chú |
|---|---|---|
| `DtkAdminClient` | HTTP tới dtk `/api/v1` | Add/update watchlist, resolve profile, backfill |
| `DtkReadRepository` | SQL read-only tới `dtk` DB | Snapshots, archive, watchlist |
| `AppRepository` | SQL read/write tới `kolapp` | Domain persistence |
| `Notifier` | Email/Telegram | Alert |
| `Clock` | System clock | Testable |

## 4. Luồng dữ liệu

### 4.1. Thêm KOL

```text
UI POST /kols
  -> AddKolUseCase
     -> DtkAdminClient.resolveProfile(handleOrUrl)
        -> GET /api/v1/tiktok/user?url=...&wait=15
     -> AppRepository.upsertKol(sec_uid, author_uid, unique_id, profile)
     -> DtkAdminClient.addWatchlist(sec_uid, interval=86400)
     -> (optional) DtkAdminClient.backfill(sec_uid, pages=5)
  -> trả kol
```

### 4.2. Sync hằng ngày

```text
kolapp-worker (mỗi 15 phút)
  -> DtkReadRepository.readSnapshots(watermark)
  -> AppRepository.upsertVideoSnapshotDaily()
  -> AppRepository.upsertKolSnapshotDaily()
  -> update sync_state
```

### 4.3. Tính metrics

```text
kolapp-worker (04:15 local)
  -> đọc daily rows 90 ngày
  -> tính ER, median, growth, consistency, score
  -> upsert kol_metrics_daily
  -> evaluate alerts
```

### 4.4. Đọc dashboard

```text
UI GET /dashboard/summary
  -> GetDashboardUseCase
     -> AppRepository.querySummary()
     -> trả JSON
```

## 5. Stack

### 5.1. Backend

| Thành phần | Chọn | Lý do |
|---|---|---|
| Runtime | Node 22+ LTS (khuyến nghị; máy có Node 26) | Ổn định, ecosystem |
| Framework | NestJS 11 + Fastify adapter | Module/DI quen thuộc, Clean Architecture dễ enforce |
| Validation | Zod + nestjs-zod | Type-safe, DTO rõ |
| DB access | Kysely | SQL rõ, type-safe, phù hợp analytics |
| Migration | Kysely migrator | Đơn giản, versioned |
| Queue | BullMQ + Redis DB 1 | Sync/metrics/alert jobs |
| Auth | `@nestjs/jwt` + argon2 | Access + refresh token |
| Logging | pino | Structured log |
| Testing | Vitest + Testcontainers | Unit + integration |

### 5.2. Frontend

| Thành phần | Chọn |
|---|---|
| Build | Vite 7 + React 19 + TypeScript |
| Router | React Router 7 |
| Data fetching | TanStack Query v5 |
| Table | TanStack Table v8 |
| Chart | Recharts |
| UI | Tailwind CSS 4 + shadcn/ui |
| Form | React Hook Form + Zod |
| State | TanStack Query + URL state; không cần Redux |

### 5.3. Database

- Một instance PostgreSQL 17 + TimescaleDB (của dtk).
- Database `dtk`: do dtk quản lý, app chỉ đọc.
- Database `kolapp`: app ghi.
- Role:
  - `dtk_app_reader`: `CONNECT dtk`, `USAGE schema public`, `SELECT` trên các bảng/view cần thiết.
  - `kolapp_app`: owner `kolapp`.
- Không dùng chung user `postgres`.

## 6. Tích hợp dtk

### 6.1. REST cho hành động

| Hành động | Endpoint | Scope cần |
|---|---|---|
| Resolve profile | `GET /api/v1/tiktok/user?url=...&wait=15` | `tiktok:read` |
| Thêm watchlist | `POST /api/v1/admin/watchlist` | `identity:manage` + role operator |
| Sửa watchlist | `PATCH /api/v1/admin/watchlist/{id}` | `identity:manage` |
| Xóa watchlist | `DELETE /api/v1/admin/watchlist/{id}` | `identity:manage` |
| Backfill | `POST /api/v1/archive/backfill` | `tiktok:read` |
| Task status | `GET /api/v1/tasks/{id}` | key scope |

### 6.2. SQL read-only cho dữ liệu

Bảng/view app được đọc:

| Nguồn | Dùng cho |
|---|---|
| `content_snapshots` | Time series video + author |
| `archived_contents` | Metadata bài đăng |
| `archived_authors` | Profile hiện tại |
| `watchlist` | Trạng thái theo dõi, lỗi, interval |

Nên tạo view ổn định trong schema `dtk_read` (hoặc `public`) để app không phụ thuộc trực tiếp tên cột:

```sql
CREATE SCHEMA IF NOT EXISTS app_read;

CREATE OR REPLACE VIEW app_read.v_content_snapshot AS
SELECT ts, platform, content_type, content_id,
       play_count, digg_count, comment_count, share_count, collect_count,
       follower_count
FROM public.content_snapshots
WHERE platform = 'tiktok';

CREATE OR REPLACE VIEW app_read.v_archived_content AS
SELECT platform, content_id, kind, web_url, title, description,
       platform_created_at, duration_ms, author_uid, author_nickname,
       music_id, music_title, tags, cover_url, availability,
       first_seen_at, last_seen_at
FROM public.archived_contents
WHERE platform = 'tiktok';

CREATE OR REPLACE VIEW app_read.v_archived_author AS
SELECT platform, uid, unique_id, nickname, signature, avatar_url, web_url,
       verified, follower_count, following_count, content_count, total_digg,
       first_seen_at, last_seen_at
FROM public.archived_authors
WHERE platform = 'tiktok';
```

### 6.3. Mapping `secUid` ↔ `uid`

- `watchlist.target_id` = `secUid`.
- `content_snapshots.content_id` (author) = numeric `uid`.
- `kol` lưu cả 3: `sec_uid`, `author_uid`, `unique_id`.
- Khi sync author snapshot: join `content_snapshots.content_id = kol.author_uid`.
- Khi sync video: join `archived_contents.author_uid = kol.author_uid`.

### 6.4. Không gọi API cho mọi thứ

- Không gọi `GET /tiktok/user/posts` định kỳ từ app; để watchlist làm.
- Không gọi `GET /tiktok/video` cho tất cả bài; chỉ khi cần refresh sâu.
- Không gọi comment trừ khi phân tích cụ thể.

## 7. Deployment

### 7.1. Docker Compose

```text
dtk/                    # clone repo, chạy theo hướng dẫn
  docker/compose.yml    # api, worker, postgres, redis, migrate
kolapp/
  docker-compose.yml    # api, worker, web, caddy
```

- App join network `dtk_edge` (để gọi `api:8000`) và `dtk_data` (để đọc `postgres:5432`).
- Không publish port Postgres/Redis ra host.
- Chỉ publish Caddy `80/443` (hoặc bind LAN IP).
- Nếu dùng Tailscale: bind Caddy vào `127.0.0.1` và dùng `tailscale serve`.

### 7.2. Resource sizing

| Thành phần | RAM | Disk |
|---|---:|---:|
| dtk api | 512 MB | 1 GB |
| dtk worker | 512 MB–1 GB | 1 GB |
| Postgres + Timescale | 1–2 GB | 20 GB+ |
| Redis | 256 MB | 1 GB |
| App api | 256–512 MB | 512 MB |
| App worker | 256–512 MB | 512 MB |
| Web/Caddy | 128 MB | 256 MB |
| **Tổng** | **~4–6 GB** | **~30 GB** |

Không bật browser container nếu không cần; signing native là mặc định.

### 7.3. Backup

```bash
# nightly
pg_dump -Fc -d dtk    > /backup/dtk-$(date +%F).dump
pg_dump -Fc -d kolapp > /backup/kolapp-$(date +%F).dump
```

- Giữ 14 daily + 8 weekly.
- Lưu ngoài ổ C: (ổ D: hoặc NAS).
- Test restore mỗi tháng.
- Không backup media (không dùng).

## 8. Security

- Mạng nội bộ/Tailscale; không public internet.
- Caddy basic auth hoặc app login; không expose dtk console ra ngoài.
- API key dtk lưu trong secret/env, không commit.
- Proxy credential mã hóa bởi dtk; app không cần biết.
- App DB role tách biệt; dtk reader chỉ SELECT.
- Rate limit app API (ví dụ 300 req/phút/user).
- Audit log cho thao tác ghi.
- PII: contact KOL là dữ liệu kinh doanh; giới hạn role; retention 24 tháng.

## 9. Observability

| Tín hiệu | Nguồn | Alert |
|---|---|---|
| Sync lag | `sync_state.last_run_at` | > 2h |
| Watchlist fail | `watchlist.consecutive_failures` | ≥ 2 |
| Empty response rate | dtk request log / task result | > 10% |
| 429/risk | dtk identity events | tăng đột biến |
| Queue depth | BullMQ | > 100 |
| DB size | pg_database_size | > 80% disk |
| App error rate | pino/HTTP | > 1% |

## 10. Quyết định kiến trúc

| ID | Quyết định | Trade-off |
|---|---|---|
| ADR-01 | Không fork dtk | Phụ thuộc schema/behavior; bù bằng view + test |
| ADR-02 | Đọc snapshot trực tiếp Postgres | Nhanh, nhưng coupling DB; bù bằng `app_read` view |
| ADR-03 | App DB riêng | Cô lập, nhưng cần sync job |
| ADR-04 | NestJS + Kysely | Structure tốt, ít magic ORM; viết SQL nhiều hơn |
| ADR-05 | BullMQ dùng Redis DB 1 | Tận dụng Redis sẵn có; tránh key collision |
| ADR-06 | Không tải media | Tiết kiệm proxy/disk; đổi lại không có file cục bộ |

## 11. Sơ đồ triển khai

```text
Laptop Linux
├── Docker network dtk_edge
│   ├── dtk-api:8000
│   └── kolapp-api:3000
├── Docker network dtk_data
│   ├── dtk-postgres:5432
│   ├── dtk-redis:6379
│   ├── dtk-worker
│   └── kolapp-worker
├── kolapp-web (static)
└── caddy:443 -> kolapp-web / kolapp-api

Tailscale (optional) -> caddy
Backup cron -> /backup (ổ D: hoặc NAS)
```
