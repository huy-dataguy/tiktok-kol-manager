import { Kysely, sql } from 'kysely';

export const statements = [
  // CreatorPulse metadata on existing kol/video/campaign tables.
  `ALTER TABLE kol ADD COLUMN IF NOT EXISTS language text`,
  `ALTER TABLE kol ADD COLUMN IF NOT EXISTS mcn_agency text`,
  `ALTER TABLE kol ADD COLUMN IF NOT EXISTS contact_email text`,
  `ALTER TABLE kol ADD COLUMN IF NOT EXISTS hashtags text[] NOT NULL DEFAULT '{}'`,
  `ALTER TABLE kol ADD COLUMN IF NOT EXISTS secondary_categories text[] NOT NULL DEFAULT '{}'`,
  `ALTER TABLE kol ADD COLUMN IF NOT EXISTS source_platform text NOT NULL DEFAULT 'tiktok'`,
  `ALTER TABLE kol ADD COLUMN IF NOT EXISTS source_id text`,
  `ALTER TABLE kol ADD COLUMN IF NOT EXISTS data_status text NOT NULL DEFAULT 'available'`,
  `ALTER TABLE video ADD COLUMN IF NOT EXISTS thumbnail_tone text NOT NULL DEFAULT '#1E293B'`,
  `ALTER TABLE video ADD COLUMN IF NOT EXISTS is_shop_video boolean NOT NULL DEFAULT false`,
  `ALTER TABLE video ADD COLUMN IF NOT EXISTS estimated_video_gmv_usd numeric(14,2)`,
  `ALTER TABLE video ADD COLUMN IF NOT EXISTS collected_at timestamptz`,
  `ALTER TABLE campaign ADD COLUMN IF NOT EXISTS target_category text`,

  // Commerce metrics (TikTok Shop / manual verified sources only; null when not collected).
  `CREATE TABLE IF NOT EXISTS creator_commerce (
    kol_id uuid PRIMARY KEY REFERENCES kol(id) ON DELETE CASCADE,
    availability text NOT NULL DEFAULT 'not_collected',
    gmv_30d_usd numeric(14,2),
    items_sold_30d bigint,
    overall_gpm_usd numeric(12,2),
    video_gpm_usd numeric(12,2),
    live_gpm_usd numeric(12,2),
    primary_revenue_source text,
    sales_channel_split jsonb,
    category_gmv_breakdown jsonb,
    booking_rate_usd numeric(14,2),
    booking_rate_source text,
    booking_rate_verified boolean NOT NULL DEFAULT false,
    collected_at timestamptz
  )`,

  // Audience demographics (authorized analytics only; never inferred).
  `CREATE TABLE IF NOT EXISTS creator_audience (
    kol_id uuid PRIMARY KEY REFERENCES kol(id) ON DELETE CASCADE,
    availability text NOT NULL DEFAULT 'not_collected',
    collected_at timestamptz,
    age_distribution jsonb,
    gender_distribution jsonb,
    geo_distribution jsonb
  )`,

  // TikTok Shop catalogue fixtures / manually imported commerce data.
  `CREATE TABLE IF NOT EXISTS store (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    store_name text NOT NULL,
    brand_name text NOT NULL,
    category text NOT NULL,
    rating numeric(3,2),
    country text NOT NULL DEFAULT 'VN',
    logo_initials text NOT NULL DEFAULT '',
    collected_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS product (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    image_url text,
    category text NOT NULL,
    price_usd numeric(12,2) NOT NULL DEFAULT 0,
    sales_volume_30d bigint,
    commission_rate_pct numeric(6,2),
    store_id uuid REFERENCES store(id) ON DELETE SET NULL,
    brand_name text NOT NULL,
    availability text NOT NULL DEFAULT 'available',
    collected_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS product_creator (
    product_id uuid NOT NULL REFERENCES product(id) ON DELETE CASCADE,
    kol_id uuid NOT NULL REFERENCES kol(id) ON DELETE CASCADE,
    PRIMARY KEY (product_id, kol_id)
  )`,
  `CREATE TABLE IF NOT EXISTS product_video (
    product_id uuid NOT NULL REFERENCES product(id) ON DELETE CASCADE,
    video_id uuid NOT NULL REFERENCES video(id) ON DELETE CASCADE,
    PRIMARY KEY (product_id, video_id)
  )`,
  `CREATE INDEX IF NOT EXISTS ix_product_creator_kol ON product_creator(kol_id)`,
  `CREATE INDEX IF NOT EXISTS ix_product_video_video ON product_video(video_id)`,

  // Named shortlists with per-creator notes.
  `CREATE TABLE IF NOT EXISTS shortlist (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    description text NOT NULL DEFAULT '',
    niche text NOT NULL DEFAULT 'General',
    created_by uuid REFERENCES app_user(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS shortlist_entry (
    shortlist_id uuid NOT NULL REFERENCES shortlist(id) ON DELETE CASCADE,
    kol_id uuid NOT NULL REFERENCES kol(id) ON DELETE CASCADE,
    note text NOT NULL DEFAULT '',
    added_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (shortlist_id, kol_id)
  )`,

  // Campaign roster with deliverable type / negotiated fee.
  `CREATE TABLE IF NOT EXISTS campaign_creator (
    campaign_id uuid NOT NULL REFERENCES campaign(id) ON DELETE CASCADE,
    kol_id uuid NOT NULL REFERENCES kol(id) ON DELETE CASCADE,
    status text NOT NULL DEFAULT 'shortlisted'
      CHECK (status IN ('identified','shortlisted','contacted','negotiating','confirmed','declined')),
    deliverable_type text,
    notes text NOT NULL DEFAULT '',
    estimated_fee_usd numeric(14,2),
    added_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (campaign_id, kol_id)
  )`,
  `CREATE INDEX IF NOT EXISTS ix_campaign_creator_campaign ON campaign_creator(campaign_id)`,
];

export async function up(db: Kysely<unknown>): Promise<void> {
  for (const statement of statements) {
    await sql.raw(statement).execute(db);
  }
}
