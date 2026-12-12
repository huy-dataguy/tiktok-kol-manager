export interface DtkSnapshotRow {
  ts: Date;
  platform: string;
  content_type: 'video' | 'user';
  content_id: string;
  play_count: number | null;
  digg_count: number | null;
  comment_count: number | null;
  share_count: number | null;
  collect_count: number | null;
  follower_count: number | null;
  raw: unknown;
}

export interface DtkArchivedContentRow {
  platform: string;
  content_id: string;
  kind: string;
  web_url: string;
  title: string;
  description: string;
  platform_created_at: Date | null;
  duration_ms: number | null;
  author_uid: string;
  author_nickname: string | null;
  music_id: string | null;
  music_title: string | null;
  tags: string[];
  cover_url: string | null;
  availability: 'live' | 'deleted' | 'private' | 'unknown';
  first_seen_at: Date;
  last_seen_at: Date;
}

export interface DtkArchivedAuthorRow {
  platform: string;
  uid: string;
  unique_id: string | null;
  nickname: string;
  signature: string | null;
  avatar_url: string | null;
  web_url: string | null;
  verified: boolean;
  follower_count: number | null;
  following_count: number | null;
  content_count: number | null;
  total_digg: number | null;
  first_seen_at: Date;
  last_seen_at: Date;
}

export interface DtkWatchlistRow {
  id: string;
  platform: string;
  kind: string;
  target_id: string;
  label: string | null;
  interval_seconds: number;
  enabled: boolean;
  pages: number;
  next_run_at: Date;
  last_run_at: Date | null;
  last_task_id: string | null;
  last_error: string | null;
  consecutive_failures: number;
}

export interface DtkDatabase {
  content_snapshots: DtkSnapshotRow;
  archived_contents: DtkArchivedContentRow;
  archived_authors: DtkArchivedAuthorRow;
  watchlist: DtkWatchlistRow;
}
