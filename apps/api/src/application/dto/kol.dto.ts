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
  lastSeenAt: Date | null;
  firstSeenAt: Date | null;
  shortlisted: boolean;
  newVideos7d: number;
  openAlerts: number;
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

export interface VideoDto {
  id: string;
  videoId: string;
  description: string | null;
  createdAt: Date | null;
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

export interface KolInsights {
  totalVideos: number;
  topByViews: VideoDto[];
  topByEr: VideoDto[];
  hashtags: Array<{ tag: string; count: number }>;
  heatmap: Array<{ weekday: number; hour: number; count: number }>;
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
    lastPostAt: Date | null;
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

export interface VideoSeriesPoint {
  day: string;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
}
