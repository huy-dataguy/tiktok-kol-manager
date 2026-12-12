import { Kysely, sql } from 'kysely';

export const statements = [
  `CREATE EXTENSION IF NOT EXISTS pgcrypto`,
  `CREATE TABLE IF NOT EXISTS app_user (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email text NOT NULL UNIQUE,
    password_hash text NOT NULL,
    display_name text NOT NULL,
    role text NOT NULL CHECK (role IN ('admin','analyst','viewer')),
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS refresh_token (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    token_hash text NOT NULL UNIQUE,
    expires_at timestamptz NOT NULL,
    revoked_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS ix_refresh_token_user ON refresh_token(user_id)`,
  `CREATE TABLE IF NOT EXISTS kol (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    platform text NOT NULL DEFAULT 'tiktok',
    sec_uid text NOT NULL,
    author_uid text,
    unique_id text,
    nickname text NOT NULL,
    bio text,
    avatar_url text,
    web_url text,
    verified boolean NOT NULL DEFAULT false,
    region text,
    niche text,
    tier text CHECK (tier IN ('nano','micro','mid','macro','mega')),
    status text NOT NULL DEFAULT 'active'
      CHECK (status IN ('active','paused','archived','pending_resolve')),
    contact_name text,
    contact_channel text,
    contact_value text,
    rate_quote numeric(14,2),
    currency text NOT NULL DEFAULT 'VND',
    watchlist_id uuid,
    sync_enabled boolean NOT NULL DEFAULT true,
    first_seen_at timestamptz NOT NULL DEFAULT now(),
    last_seen_at timestamptz,
    notes text,
    created_by uuid REFERENCES app_user(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (platform, sec_uid)
  )`,
  `CREATE INDEX IF NOT EXISTS ix_kol_status ON kol(status)`,
  `CREATE INDEX IF NOT EXISTS ix_kol_niche ON kol(niche)`,
  `CREATE INDEX IF NOT EXISTS ix_kol_author_uid ON kol(platform, author_uid)`,
  `CREATE INDEX IF NOT EXISTS ix_kol_unique_id ON kol(platform, unique_id)`,
  `CREATE TABLE IF NOT EXISTS tag (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL UNIQUE,
    color text
  )`,
  `CREATE TABLE IF NOT EXISTS kol_tag (
    kol_id uuid NOT NULL REFERENCES kol(id) ON DELETE CASCADE,
    tag_id uuid NOT NULL REFERENCES tag(id) ON DELETE CASCADE,
    PRIMARY KEY (kol_id, tag_id)
  )`,
  `CREATE TABLE IF NOT EXISTS kol_snapshot_daily (
    kol_id uuid NOT NULL REFERENCES kol(id) ON DELETE CASCADE,
    day date NOT NULL,
    followers bigint,
    following bigint,
    total_likes bigint,
    video_count bigint,
    source_ts timestamptz NOT NULL,
    PRIMARY KEY (kol_id, day)
  )`,
  `CREATE INDEX IF NOT EXISTS ix_kol_snapshot_day ON kol_snapshot_daily(day)`,
  `CREATE TABLE IF NOT EXISTS video (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    kol_id uuid NOT NULL REFERENCES kol(id) ON DELETE CASCADE,
    platform text NOT NULL DEFAULT 'tiktok',
    video_id text NOT NULL,
    description text,
    created_at timestamptz,
    duration_ms integer,
    cover_url text,
    web_url text NOT NULL,
    music_title text,
    hashtags text[] NOT NULL DEFAULT '{}',
    is_pinned boolean NOT NULL DEFAULT false,
    availability text NOT NULL DEFAULT 'live'
      CHECK (availability IN ('live','deleted','private','unknown')),
    first_seen_at timestamptz NOT NULL DEFAULT now(),
    last_seen_at timestamptz,
    UNIQUE (platform, video_id)
  )`,
  `CREATE INDEX IF NOT EXISTS ix_video_kol_created ON video(kol_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS ix_video_created ON video(created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS video_snapshot_daily (
    video_id uuid NOT NULL REFERENCES video(id) ON DELETE CASCADE,
    day date NOT NULL,
    views bigint,
    likes bigint,
    comments bigint,
    shares bigint,
    saves bigint,
    source_ts timestamptz NOT NULL,
    PRIMARY KEY (video_id, day)
  )`,
  `CREATE INDEX IF NOT EXISTS ix_video_snapshot_day ON video_snapshot_daily(day)`,
  `CREATE TABLE IF NOT EXISTS kol_metrics_daily (
    kol_id uuid NOT NULL REFERENCES kol(id) ON DELETE CASCADE,
    day date NOT NULL,
    followers bigint,
    growth_7d numeric(10,6),
    growth_30d numeric(10,6),
    median_views_30 bigint,
    mean_views_30 bigint,
    er_median_30 numeric(10,6),
    comment_rate_30 numeric(10,6),
    save_rate_30 numeric(10,6),
    consistency_30 numeric(10,6),
    outlier_ratio_30 numeric(10,6),
    posting_freq_28 numeric(10,2),
    score numeric(6,2),
    rank_niche integer,
    PRIMARY KEY (kol_id, day)
  )`,
  `CREATE INDEX IF NOT EXISTS ix_kol_metrics_day ON kol_metrics_daily(day)`,
  `CREATE INDEX IF NOT EXISTS ix_kol_metrics_score ON kol_metrics_daily(day, score DESC)`,
  `CREATE TABLE IF NOT EXISTS sync_state (
    source text PRIMARY KEY,
    watermark_ts timestamptz,
    last_run_at timestamptz,
    last_ok_at timestamptz,
    status text NOT NULL DEFAULT 'idle'
      CHECK (status IN ('idle','running','ok','failed')),
    error text,
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `INSERT INTO sync_state (source) VALUES ('snapshots'), ('archive'), ('metrics'), ('alerts')
   ON CONFLICT (source) DO NOTHING`,
  `CREATE TABLE IF NOT EXISTS audit_log (
    id bigserial PRIMARY KEY,
    actor_id uuid REFERENCES app_user(id),
    action text NOT NULL,
    entity text NOT NULL,
    entity_id text,
    before jsonb,
    after jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS ix_audit_entity ON audit_log(entity, entity_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS setting (
    key text PRIMARY KEY,
    value jsonb NOT NULL,
    updated_by uuid REFERENCES app_user(id),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
];

export async function up(db: Kysely<unknown>): Promise<void> {
  for (const statement of statements) {
    await sql.raw(statement).execute(db);
  }
}
