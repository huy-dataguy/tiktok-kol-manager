import { Kysely, sql } from 'kysely';

export const statements = [
  `CREATE TABLE IF NOT EXISTS campaign (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    product text,
    objective text,
    budget numeric(14,2),
    currency text NOT NULL DEFAULT 'VND',
    start_date date,
    end_date date,
    status text NOT NULL DEFAULT 'draft'
      CHECK (status IN ('draft','active','completed','cancelled')),
    created_by uuid REFERENCES app_user(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS booking (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id uuid REFERENCES campaign(id) ON DELETE SET NULL,
    kol_id uuid NOT NULL REFERENCES kol(id),
    status text NOT NULL DEFAULT 'prospect'
      CHECK (status IN ('prospect','contacted','negotiating','booked','completed','cancelled')),
    contact_channel text,
    quoted_price numeric(14,2),
    currency text NOT NULL DEFAULT 'VND',
    deliverables text,
    start_date date,
    end_date date,
    result_views bigint,
    result_engagement bigint,
    result_notes text,
    created_by uuid REFERENCES app_user(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS ix_booking_kol ON booking(kol_id)`,
  `CREATE INDEX IF NOT EXISTS ix_booking_campaign ON booking(campaign_id)`,
  `CREATE INDEX IF NOT EXISTS ix_booking_status ON booking(status)`,
  `CREATE TABLE IF NOT EXISTS alert (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    type text NOT NULL,
    severity text NOT NULL CHECK (severity IN ('info','warning','critical')),
    kol_id uuid REFERENCES kol(id) ON DELETE CASCADE,
    video_id uuid REFERENCES video(id) ON DELETE CASCADE,
    message text NOT NULL,
    payload jsonb,
    status text NOT NULL DEFAULT 'open'
      CHECK (status IN ('open','acknowledged','resolved')),
    created_at timestamptz NOT NULL DEFAULT now(),
    resolved_at timestamptz
  )`,
  `CREATE INDEX IF NOT EXISTS ix_alert_open ON alert(status, created_at DESC)`,
];

export async function up(db: Kysely<unknown>): Promise<void> {
  for (const statement of statements) {
    await sql.raw(statement).execute(db);
  }
}
