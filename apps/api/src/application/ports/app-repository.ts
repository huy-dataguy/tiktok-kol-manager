import {
  Alert,
  AppUser,
  Booking,
  Campaign,
  Kol,
  KolMetricsDaily,
  KolSnapshotDaily,
  KolUpdate,
  NewKol,
  NewAppUser,
  Video,
  VideoSnapshotDaily,
} from '../../infrastructure/database/schema';
import { KolMetricPoint, KolSummary, VideoDto } from '../dto/kol.dto';

export interface KolListQuery {
  q?: string;
  niche?: string;
  tier?: string;
  status?: string;
  minFollowers?: number;
  maxFollowers?: number;
  minEr?: number;
  minGrowth7d?: number;
  minMedianViews?: number;
  maxPrice?: number;
  minScore?: number;
  shortlisted?: boolean;
  sort?: 'followers' | 'er' | 'growth7d' | 'medianViews' | 'score' | 'lastSeen';
  order?: 'asc' | 'desc';
  page: number;
  limit: number;
}

export interface KolListResult {
  items: KolSummary[];
  total: number;
}

export interface VideoListQuery {
  from?: Date;
  to?: Date;
  sort?: 'createdAt' | 'views' | 'er';
  order?: 'asc' | 'desc';
  page: number;
  limit: number;
}

export interface VideoListResult {
  items: VideoDto[];
  total: number;
}

export interface BookingListQuery {
  campaignId?: string;
  kolId?: string;
  status?: string;
  page?: number;
  limit?: number;
}

export interface CreateBookingInput {
  campaignId?: string | null;
  kolId: string;
  status?: string;
  contactChannel?: string | null;
  quotedPrice?: number | null;
  currency?: string;
  deliverables?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  createdBy?: string | null;
}

export interface UpdateBookingInput {
  campaignId?: string | null;
  status?: string;
  contactChannel?: string | null;
  quotedPrice?: number | null;
  currency?: string;
  deliverables?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  resultViews?: number | null;
  resultEngagement?: number | null;
  resultNotes?: string | null;
}

export interface CampaignInput {
  name?: string;
  product?: string | null;
  objective?: string | null;
  budget?: number | null;
  currency?: string;
  startDate?: string | null;
  endDate?: string | null;
  status?: 'draft' | 'active' | 'completed' | 'cancelled';
  createdBy?: string | null;
}

export interface InsertAlertInput {
  type: string;
  severity: 'info' | 'warning' | 'critical';
  kolId?: string | null;
  videoId?: string | null;
  message: string;
  payload?: unknown;
}

export interface SyncState {
  source: string;
  watermark_ts: Date | null;
  last_run_at: Date | null;
  last_ok_at: Date | null;
  status: string;
  error: string | null;
}

export interface AuditInput {
  actorId?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
}

export abstract class AppRepository {
  abstract findUserByEmail(email: string): Promise<AppUser | null>;
  abstract findUserById(id: string): Promise<AppUser | null>;
  abstract createUser(input: NewAppUser): Promise<AppUser>;
  abstract countUsers(): Promise<number>;
  abstract insertRefreshToken(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void>;
  abstract findRefreshToken(
    tokenHash: string,
  ): Promise<{ id: string; user_id: string; expires_at: Date; revoked_at: Date | null } | null>;
  abstract revokeRefreshToken(id: string): Promise<void>;
  abstract revokeAllRefreshTokens(userId: string): Promise<void>;

  abstract listKols(query: KolListQuery): Promise<KolListResult>;
  abstract searchKolsByText(query: string, limit: number): Promise<Kol[]>;
  abstract getKolById(id: string): Promise<Kol | null>;
  abstract getKolBySecUid(secUid: string): Promise<Kol | null>;
  abstract getKolByAuthorUid(authorUid: string): Promise<Kol | null>;
  abstract createKol(input: NewKol): Promise<Kol>;
  abstract updateKol(id: string, patch: KolUpdate): Promise<Kol>;
  abstract listActiveKols(): Promise<Kol[]>;
  abstract countKols(): Promise<number>;
  abstract getLatestMetrics(kolId: string): Promise<KolMetricPoint | null>;
  abstract getMetricsSeries(kolId: string, from: string, to: string): Promise<KolMetricPoint[]>;
  abstract getLatestMetricsForKols(kolIds: string[]): Promise<Map<string, KolMetricPoint>>;
  abstract listKolTags(kolId: string): Promise<string[]>;
  abstract setKolTags(kolId: string, tagIds: string[]): Promise<void>;

  abstract listTags(): Promise<Array<{ id: string; name: string; color: string | null }>>;
  abstract createTag(name: string, color?: string | null): Promise<{ id: string; name: string; color: string | null }>;
  abstract deleteTag(id: string): Promise<void>;

  abstract upsertVideo(input: {
    kolId: string;
    platform: string;
    videoId: string;
    description: string | null;
    createdAt: Date | null;
    durationMs: number | null;
    coverUrl: string | null;
    webUrl: string;
    musicTitle: string | null;
    hashtags: string[];
    availability: string;
    lastSeenAt: Date;
  }): Promise<Video>;
  abstract getVideoById(id: string): Promise<Video | null>;
  abstract getVideoByPlatformId(videoId: string): Promise<Video | null>;
  abstract listVideosByKol(kolId: string, query: VideoListQuery): Promise<VideoListResult>;
  abstract listVideosForMetrics(kolId: string, limit: number): Promise<Array<{
    id: string;
    createdAt: Date | null;
    views: number | null;
    likes: number | null;
    comments: number | null;
    shares: number | null;
    saves: number | null;
  }>>;
  abstract listNewVideos(hours: number, limit: number): Promise<VideoDto[]>;
  abstract countVideosSince(since: Date): Promise<number>;
  abstract countNewVideosByKol(kolId: string, since: Date): Promise<number>;
  abstract getLatestVideoDaily(videoId: string): Promise<VideoSnapshotDaily | null>;
  abstract getVideoSeries(videoId: string, from: string, to: string): Promise<VideoSnapshotDaily[]>;

  abstract upsertKolDaily(input: {
    kolId: string;
    day: string;
    followers: number | null;
    following: number | null;
    totalLikes: number | null;
    videoCount: number | null;
    sourceTs: Date;
  }): Promise<void>;
  abstract upsertVideoDaily(input: {
    videoId: string;
    day: string;
    views: number | null;
    likes: number | null;
    comments: number | null;
    shares: number | null;
    saves: number | null;
    sourceTs: Date;
  }): Promise<void>;
  abstract getKolDailySeries(kolId: string, from: string, to: string): Promise<KolSnapshotDaily[]>;
  abstract getVideoSnapshotSamples(kolId: string, limit: number): Promise<Array<{
    videoId: string;
    createdAt: Date | null;
    day: string;
    views: number | null;
  }>>;
  abstract getFollowerSeries(kolId: string, from: string, to: string): Promise<Array<{ day: string; followers: number }>>;

  abstract upsertMetrics(input: {
    kolId: string;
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
  }): Promise<void>;
  abstract getMetricsNear(kolId: string, day: string, offsetDays: number): Promise<KolMetricsDaily | null>;

  abstract getDashboardSummary(): Promise<{
    totalKols: number;
    activeKols: number;
    totalFollowers: number;
    avgEr: number | null;
    newVideos7d: number;
    openAlerts: number;
    lastSyncAt: Date | null;
  }>;
  abstract getTopMovers(
    metric: 'followers' | 'er' | 'medianViews',
    window: '7d' | '30d',
    limit: number,
  ): Promise<Array<{ kolId: string; nickname: string; handle: string | null; value: number | null; delta: number | null }>>;

  abstract listCampaigns(): Promise<Campaign[]>;
  abstract getCampaign(id: string): Promise<Campaign | null>;
  abstract createCampaign(input: CampaignInput & { name: string }): Promise<Campaign>;
  abstract updateCampaign(id: string, patch: CampaignInput): Promise<Campaign>;
  abstract deleteCampaign(id: string): Promise<void>;
  abstract listBookings(query: BookingListQuery): Promise<{ items: Booking[]; total: number }>;
  abstract getBooking(id: string): Promise<Booking | null>;
  abstract createBooking(input: CreateBookingInput): Promise<Booking>;
  abstract updateBooking(id: string, patch: UpdateBookingInput): Promise<Booking>;
  abstract getPipeline(): Promise<Record<string, Booking[]>>;

  abstract insertAlert(input: InsertAlertInput): Promise<Alert>;
  abstract findOpenAlert(type: string, kolId: string | null): Promise<Alert | null>;
  abstract listAlerts(status?: string, severity?: string, limit?: number): Promise<Alert[]>;
  abstract countOpenAlertsByKol(kolId: string): Promise<number>;
  abstract updateAlertStatus(id: string, status: 'acknowledged' | 'resolved'): Promise<Alert>;
  abstract countOpenAlerts(): Promise<number>;

  abstract getSyncState(source: string): Promise<SyncState | null>;
  abstract updateSyncState(
    source: string,
    patch: Partial<{
      watermarkTs: Date | null;
      lastRunAt: Date | null;
      lastOkAt: Date | null;
      status: string;
      error: string | null;
    }>,
  ): Promise<void>;

  abstract getSetting<T>(key: string): Promise<T | null>;
  abstract setSetting(key: string, value: unknown, userId?: string | null): Promise<void>;

  abstract insertAudit(input: AuditInput): Promise<void>;
}
