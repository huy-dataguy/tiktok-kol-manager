export interface ApiEnvelope<T> {
  data: T;
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    requestId?: string;
  };
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface User {
  id: string;
  email: string;
  displayName: string;
  role: 'admin' | 'analyst' | 'viewer';
}

export interface KolSummary {
  id: string;
  handle: string | null;
  nickname: string;
  avatarUrl: string | null;
  niche: string | null;
  tier: string | null;
  status: string;
  followers: number | null;
  growth7d: number | null;
  growth30d: number | null;
  medianViews30: number | null;
  erMedian30: number | null;
  consistency30: number | null;
  postingFreq28: number | null;
  score: number | null;
  lastSeenAt: string | null;
  firstSeenAt: string | null;
  shortlisted: boolean;
  newVideos7d: number;
  openAlerts: number;
}

export interface KolMetricPoint {
  day: string;
  followers: number | null;
  growth7d: number | null;
  growth30d: number | null;
  medianViews30: number | null;
  meanViews30: number | null;
  erMedian30: number | null;
  commentRate30: number | null;
  saveRate30: number | null;
  consistency30: number | null;
  outlierRatio30: number | null;
  postingFreq28: number | null;
  score: number | null;
  rankNiche: number | null;
}

export interface KolDetail extends KolSummary {
  secUid: string;
  authorUid: string | null;
  bio: string | null;
  webUrl: string | null;
  verified: boolean;
  region: string | null;
  contactName: string | null;
  contactChannel: string | null;
  contactValue: string | null;
  rateQuote: number | null;
  currency: string;
  watchlistId: string | null;
  syncEnabled: boolean;
  tags: string[];
  metrics: KolMetricPoint | null;
  notes: string | null;
}

export interface Video {
  id: string;
  videoId: string;
  description: string | null;
  createdAt: string | null;
  durationMs: number | null;
  coverUrl: string | null;
  webUrl: string;
  musicTitle: string | null;
  hashtags: string[];
  availability: string;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  er: number | null;
  day: string | null;
  kolId?: string;
  kolNickname?: string;
  kolHandle?: string | null;
}

export interface KolAnalytics {
  growth: {
    series: Array<{ day: string; followers: number | null; ma7: number | null; ma30: number | null }>;
    growth7d: number | null;
    growth30d: number | null;
    growth90d: number | null;
    avgDailyGrowth30: number | null;
    positiveDays30: number;
    volatility30: number | null;
    trend: 'up' | 'flat' | 'down';
    startDay: string | null;
    endDay: string | null;
  };
  cadence: {
    posts7d: number;
    posts30d: number;
    posts90d: number;
    postsPerWeek30: number;
    avgGapDays30: number | null;
    maxGapDays30: number | null;
    lastPostAt: string | null;
    daysSinceLastPost: number | null;
    weekly: Array<{ week: string; posts: number }>;
  };
  durability: {
    sampleVideos: number;
    halfLifeDays: number | null;
    day1Share: number | null;
    day3Share: number | null;
    day7Share: number | null;
    curve: Array<{ day: number; share: number }>;
  };
  consistency: {
    viewCv30: number | null;
    erCv30: number | null;
    score: number | null;
  };
  breakout: {
    sampleVideos: number;
    medianViews: number | null;
    breakout3x: number;
    breakout3xRatio: number | null;
    breakout10x: number;
    breakout10xRatio: number | null;
    topVideoViews: number | null;
  };
  performance: {
    series: Array<{ day: string; medianViews30: number | null; erMedian30: number | null }>;
    medianViewsTrend: 'up' | 'flat' | 'down';
    erTrend: 'up' | 'flat' | 'down';
  };
}

export interface KolInsights {
  totalVideos: number;
  topByViews: Video[];
  topByEr: Video[];
  hashtags: Array<{ tag: string; count: number }>;
  heatmap: Array<{ weekday: number; hour: number; count: number }>;
}

export interface DashboardSummary {
  totalKols: number;
  activeKols: number;
  totalFollowers: number;
  avgEr: number | null;
  newVideos7d: number;
  openAlerts: number;
  lastSyncAt: string | null;
}

export interface TopMover {
  kolId: string;
  nickname: string;
  handle: string | null;
  value: number | null;
  delta: number | null;
}

export interface Alert {
  id: string;
  type: string;
  severity: 'info' | 'warning' | 'critical';
  kol_id: string | null;
  video_id: string | null;
  message: string;
  payload: unknown;
  status: 'open' | 'acknowledged' | 'resolved';
  created_at: string;
  resolved_at: string | null;
}

export interface Campaign {
  id: string;
  name: string;
  product: string | null;
  objective: string | null;
  budget: string | null;
  currency: string;
  start_date: string | null;
  end_date: string | null;
  status: 'draft' | 'active' | 'completed' | 'cancelled';
  created_at: string;
  updated_at: string;
}

export interface Booking {
  id: string;
  campaign_id: string | null;
  kol_id: string;
  status: 'prospect' | 'contacted' | 'negotiating' | 'booked' | 'completed' | 'cancelled';
  contact_channel: string | null;
  quoted_price: string | null;
  currency: string;
  deliverables: string | null;
  start_date: string | null;
  end_date: string | null;
  result_views: number | null;
  result_engagement: number | null;
  result_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface SyncStatus {
  snapshots: SyncState | null;
  archive: SyncState | null;
  metrics: SyncState | null;
  alerts: SyncState | null;
  dtkDatabase: string;
  watchlist: {
    total: number;
    failing: number;
    entries: Array<{
      id: string;
      targetId: string;
      label: string | null;
      lastError: string | null;
      consecutiveFailures: number;
    }>;
  };
  lagSeconds: number | null;
}

export interface SyncState {
  source: string;
  watermark_ts: string | null;
  last_run_at: string | null;
  last_ok_at: string | null;
  status: string;
  error: string | null;
}

export interface DiscoveryLocalItem extends KolSummary {
  source: 'local';
  tracked: true;
}

export interface DiscoveryExternalItem {
  source: 'tiktok';
  uid: string;
  secUid: string;
  handle: string | null;
  nickname: string;
  avatarUrl: string | null;
  bio: string | null;
  followers: number | null;
  totalLikes: number | null;
  verified: boolean;
  webUrl: string | null;
  tracked: boolean;
  kolId: string | null;
}

export interface DiscoveryResponse {
  query: string;
  local: DiscoveryLocalItem[];
  tiktok: DiscoveryExternalItem[];
  warnings: string[];
}
