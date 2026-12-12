import { ColumnType, Generated, Insertable, Selectable, Updateable } from 'kysely';

export type Role = 'admin' | 'analyst' | 'viewer';
export type KolStatus = 'active' | 'paused' | 'archived' | 'pending_resolve';
export type Tier = 'nano' | 'micro' | 'mid' | 'macro' | 'mega';
export type BookingStatus =
  | 'prospect'
  | 'contacted'
  | 'negotiating'
  | 'booked'
  | 'completed'
  | 'cancelled';

type Timestamp = ColumnType<Date, Date | string | undefined, Date | string>;
type NullableTimestamp = ColumnType<
  Date | null,
  Date | string | null | undefined,
  Date | string | null
>;
type DateOnly = ColumnType<string, string | undefined, string>;
type NullableDateOnly = ColumnType<string | null, string | null | undefined, string | null>;
type Numeric = ColumnType<string, string | number | undefined, string | number>;
type NullableNumeric = ColumnType<
  string | null,
  string | number | null | undefined,
  string | number | null
>;

export interface AppUserTable {
  id: Generated<string>;
  email: string;
  password_hash: string;
  display_name: string;
  role: Role;
  is_active: Generated<boolean>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface RefreshTokenTable {
  id: Generated<string>;
  user_id: string;
  token_hash: string;
  expires_at: Timestamp;
  revoked_at: NullableTimestamp;
  created_at: Generated<Date>;
}

export interface KolTable {
  id: Generated<string>;
  platform: Generated<string>;
  sec_uid: string;
  author_uid: string | null;
  unique_id: string | null;
  nickname: string;
  bio: string | null;
  avatar_url: string | null;
  web_url: string | null;
  verified: Generated<boolean>;
  region: string | null;
  niche: string | null;
  tier: Tier | null;
  status: Generated<KolStatus>;
  contact_name: string | null;
  contact_channel: string | null;
  contact_value: string | null;
  rate_quote: NullableNumeric;
  currency: Generated<string>;
  watchlist_id: string | null;
  sync_enabled: Generated<boolean>;
  first_seen_at: Generated<Date>;
  last_seen_at: NullableTimestamp;
  shortlisted_at: NullableTimestamp;
  notes: string | null;
  created_by: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface TagTable {
  id: Generated<string>;
  name: string;
  color: string | null;
}

export interface KolTagTable {
  kol_id: string;
  tag_id: string;
}

export interface KolSnapshotDailyTable {
  kol_id: string;
  day: DateOnly;
  followers: number | null;
  following: number | null;
  total_likes: number | null;
  video_count: number | null;
  source_ts: Timestamp;
}

export interface VideoTable {
  id: Generated<string>;
  kol_id: string;
  platform: Generated<string>;
  video_id: string;
  description: string | null;
  created_at: NullableTimestamp;
  duration_ms: number | null;
  cover_url: string | null;
  web_url: string;
  music_title: string | null;
  hashtags: Generated<string[]>;
  is_pinned: Generated<boolean>;
  availability: Generated<'live' | 'deleted' | 'private' | 'unknown'>;
  first_seen_at: Generated<Date>;
  last_seen_at: NullableTimestamp;
}

export interface VideoSnapshotDailyTable {
  video_id: string;
  day: DateOnly;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  source_ts: Timestamp;
}

export interface KolMetricsDailyTable {
  kol_id: string;
  day: DateOnly;
  followers: number | null;
  growth_7d: NullableNumeric;
  growth_30d: NullableNumeric;
  median_views_30: number | null;
  mean_views_30: number | null;
  er_median_30: NullableNumeric;
  comment_rate_30: NullableNumeric;
  save_rate_30: NullableNumeric;
  consistency_30: NullableNumeric;
  outlier_ratio_30: NullableNumeric;
  posting_freq_28: NullableNumeric;
  score: NullableNumeric;
  rank_niche: number | null;
}

export interface CampaignTable {
  id: Generated<string>;
  name: string;
  product: string | null;
  objective: string | null;
  budget: NullableNumeric;
  currency: Generated<string>;
  start_date: NullableDateOnly;
  end_date: NullableDateOnly;
  status: Generated<'draft' | 'active' | 'completed' | 'cancelled'>;
  created_by: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface BookingTable {
  id: Generated<string>;
  campaign_id: string | null;
  kol_id: string;
  status: Generated<BookingStatus>;
  contact_channel: string | null;
  quoted_price: NullableNumeric;
  currency: Generated<string>;
  deliverables: string | null;
  start_date: NullableDateOnly;
  end_date: NullableDateOnly;
  result_views: number | null;
  result_engagement: number | null;
  result_notes: string | null;
  created_by: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface AlertTable {
  id: Generated<string>;
  type: string;
  severity: 'info' | 'warning' | 'critical';
  kol_id: string | null;
  video_id: string | null;
  message: string;
  payload: unknown;
  status: Generated<'open' | 'acknowledged' | 'resolved'>;
  created_at: Generated<Date>;
  resolved_at: NullableTimestamp;
}

export interface SyncStateTable {
  source: string;
  watermark_ts: NullableTimestamp;
  last_run_at: NullableTimestamp;
  last_ok_at: NullableTimestamp;
  status: Generated<'idle' | 'running' | 'ok' | 'failed'>;
  error: string | null;
  updated_at: Generated<Date>;
}

export interface AuditLogTable {
  id: Generated<string>;
  actor_id: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  before: unknown;
  after: unknown;
  created_at: Generated<Date>;
}

export interface SettingTable {
  key: string;
  value: unknown;
  updated_by: string | null;
  updated_at: Generated<Date>;
}

export interface AppDatabase {
  app_user: AppUserTable;
  refresh_token: RefreshTokenTable;
  kol: KolTable;
  tag: TagTable;
  kol_tag: KolTagTable;
  kol_snapshot_daily: KolSnapshotDailyTable;
  video: VideoTable;
  video_snapshot_daily: VideoSnapshotDailyTable;
  kol_metrics_daily: KolMetricsDailyTable;
  campaign: CampaignTable;
  booking: BookingTable;
  alert: AlertTable;
  sync_state: SyncStateTable;
  audit_log: AuditLogTable;
  setting: SettingTable;
}

export type AppUser = Selectable<AppUserTable>;
export type NewAppUser = Insertable<AppUserTable>;
export type Kol = Selectable<KolTable>;
export type NewKol = Insertable<KolTable>;
export type KolUpdate = Updateable<KolTable>;
export type Video = Selectable<VideoTable>;
export type VideoSnapshotDaily = Selectable<VideoSnapshotDailyTable>;
export type KolSnapshotDaily = Selectable<KolSnapshotDailyTable>;
export type KolMetricsDaily = Selectable<KolMetricsDailyTable>;
export type Booking = Selectable<BookingTable>;
export type Campaign = Selectable<CampaignTable>;
export type Alert = Selectable<AlertTable>;
