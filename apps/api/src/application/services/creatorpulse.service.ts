import { Inject, Injectable } from '@nestjs/common';
import { Kysely, sql } from 'kysely';
import { APP_DB } from '../../infrastructure/database/database.module';
import { AppDatabase } from '../../infrastructure/database/schema';
import { env } from '../../config/env';
import { localDay } from '../../common/dates';
import { badRequest, conflict, notFound } from '../../common/errors';
import {
  calculateEstimatedCpm,
  calculateSimilarCreators,
  calculateVideoEngagementRate,
  classifyCreatorTier,
  deriveCollaborationFormat,
  escapeCsvCell,
  formatCompactNumber,
  formatPercent,
  formatShortDate,
  formatVnd,
  isLiveCommerceReady,
  roundTo,
} from '../../domain/creatorpulse/metrics';
import type {
  Campaign,
  CampaignCreatorStatus,
  CampaignDeliverableType,
  CapabilityAuditItem,
  CollaborationFormat,
  CreatorAudienceDemographics,
  CreatorCommerceMetrics,
  CreatorComputedSummary,
  CreatorProfileSnapshot,
  CreatorRecord,
  CreatorTier,
  OverviewResponse,
  PaginatedResponse,
  ProductRecord,
  RevenueSource,
  Shortlist,
  StoreCollaborationSummary,
  StoreRecord,
  TierBenchmarkRow,
  VideoWithComputed,
} from '../../domain/creatorpulse/types';

type Row = Record<string, unknown>;

function n(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function iso(value: unknown, fallback = new Date().toISOString()): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string' || typeof value === 'number') {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return date.toISOString();
  }
  return fallback;
}

function str(value: unknown, fallback = ''): string {
  return value === null || value === undefined ? fallback : String(value);
}

function bool(value: unknown): boolean {
  return value === true || value === 't' || value === 'true' || value === 1;
}

function stringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => String(item)).filter(Boolean);
  return [];
}

function jsonObject<T>(value: unknown): T | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') {
    try {
      return JSON.parse(value) as T;
    } catch {
      return null;
    }
  }
  return value as T;
}

const CATEGORY_BY_NICHE: Record<string, string> = {
  beauty: 'Beauty & Skincare',
  skincare: 'Beauty & Skincare',
  makeup: 'Beauty & Skincare',
  hair: 'Beauty & Skincare',
  perfume: 'Beauty & Skincare',
  'beauty-review': 'Beauty & Skincare',
  'beauty & skincare': 'Beauty & Skincare',
  food: 'Food & Kitchen',
  'food-review': 'Food & Kitchen',
  'food & kitchen': 'Food & Kitchen',
  'food & beverage': 'Food & Kitchen',
  fashion: 'Fashion & Style',
  'fashion & style': 'Fashion & Style',
  'fashion & apparel': 'Fashion & Style',
  fitness: 'Fitness & Wellness',
  'fitness & wellness': 'Fitness & Wellness',
  'health & wellness': 'Fitness & Wellness',
  tech: 'Tech & Gadgets',
  'tech & gadgets': 'Tech & Gadgets',
  home: 'Home & Living',
  'home & living': 'Home & Living',
  'home & kitchen': 'Home & Living',
  'mom & baby': 'Mom & Baby',
  life: 'Lifestyle',
  lifestyle: 'Lifestyle',
  'đời sống': 'Lifestyle',
  general: 'General',
  'tổng hợp': 'General',
};

const KNOWN_CATEGORIES = new Set([
  'Beauty & Skincare',
  'Tech & Gadgets',
  'Fashion & Style',
  'Fashion & Apparel',
  'Food & Kitchen',
  'Food & Beverage',
  'Fitness & Wellness',
  'Health & Wellness',
  'Home & Living',
  'Home & Kitchen',
  'Mom & Baby',
  'Lifestyle',
  'General',
]);

function mapCategory(niche: string | null | undefined): string {
  if (!niche) return 'Lifestyle';
  if (KNOWN_CATEGORIES.has(niche)) return niche;
  return CATEGORY_BY_NICHE[niche.trim().toLowerCase()] ?? 'Lifestyle';
}

const TIER_ORDER: CreatorTier[] = ['mega', 'macro', 'mid', 'micro', 'nano'];

const TIER_LABELS_VI: Record<CreatorTier, string> = {
  mega: 'Mega KOL',
  macro: 'Macro KOL',
  mid: 'Mid-Tier KOL/KOC',
  micro: 'Micro KOC',
  nano: 'Nano KOC',
};

const COLLAB_LABELS_VI: Record<CollaborationFormat, string> = {
  live_commerce: 'Chuyên LIVE bán hàng',
  video_ads: 'Video quảng cáo & Gắn giỏ',
  multi_channel: 'Đa kênh Video + LIVE',
  brand_seeding: 'Seeding & Phủ thương hiệu',
};

function defaultCommerce(): CreatorCommerceMetrics {
  return {
    availability: 'not_collected',
    gmv30dUsd: null,
    itemsSold30d: null,
    overallGpmUsd: null,
    videoGpmUsd: null,
    liveGpmUsd: null,
    primaryRevenueSource: null,
    salesChannelSplit: null,
    categoryGmvBreakdown: null,
    referenceBookingRateUsd: null,
  };
}

function defaultAudience(): CreatorAudienceDemographics {
  return {
    availability: 'not_collected',
    collectedAt: null,
    ageDistribution: null,
    genderDistribution: null,
    geoDistribution: null,
  };
}

function parseRowDate(value: unknown): string | null {
  if (!value) return null;
  const isoDate = iso(value, '');
  return isoDate || null;
}

function freshnessOf(isoDate: string): 'fresh' | 'recent' | 'stale' {
  const ageDays = (Date.now() - new Date(isoDate).getTime()) / 86_400_000;
  if (ageDays <= 3) return 'fresh';
  if (ageDays <= 14) return 'recent';
  return 'stale';
}

interface VideoAggregate {
  collected_video_count: number;
  average_views: number | null;
  median_views: number | null;
  average_likes: number | null;
  median_likes: number | null;
  median_comments: number | null;
  median_shares: number | null;
  average_video_er: number | null;
  median_video_er: number | null;
  aggregate_er: number | null;
  first_video_at: unknown;
  last_video_at: unknown;
  videos_28d: number;
}

export interface CreatorQueryParams {
  search?: string;
  category?: string;
  country?: string;
  tier?: CreatorTier | 'all' | '';
  collaborationFormat?: CollaborationFormat | 'all' | '';
  liveOnly?: boolean;
  maxBookingFeeUsd?: number;
  minFollowers?: number;
  maxFollowers?: number;
  minLikes?: number;
  minEr?: number;
  maxEr?: number;
  minGmv?: number;
  maxGmv?: number;
  revenueSource?: RevenueSource | '';
  commerceOnly?: boolean;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export interface VideoQueryParams {
  creatorId?: string;
  search?: string;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  minViews?: number;
  shopOnly?: boolean;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  pageSize?: number;
}

@Injectable()
export class CreatorPulseService {
  private summariesCache:
    | { at: number; items: CreatorComputedSummary[]; byId: Map<string, CreatorComputedSummary> }
    | null = null;

  constructor(@Inject(APP_DB) private readonly db: Kysely<AppDatabase>) {}

  private invalidateSummaries(): void {
    this.summariesCache = null;
  }

  /* ------------------------------------------------------------------ */
  /* Dataset loading                                                     */
  /* ------------------------------------------------------------------ */

  private async loadSummaries(force = false): Promise<{
    items: CreatorComputedSummary[];
    byId: Map<string, CreatorComputedSummary>;
  }> {
    if (!force && this.summariesCache && Date.now() - this.summariesCache.at < 15_000) {
      return { items: this.summariesCache.items, byId: this.summariesCache.byId };
    }

    const [creatorRows, videoAggRows, productCountRows, earliestSnapshotRows] = await Promise.all([
      sql<Row>`
        SELECT k.id, k.unique_id, k.nickname, k.avatar_url, k.bio, k.verified, k.region, k.niche,
               k.language, k.mcn_agency, k.contact_email, k.hashtags, k.secondary_categories,
               k.source_platform, k.source_id, k.author_uid, k.sec_uid, k.web_url,
               k.first_seen_at, k.last_seen_at,
               c.availability AS c_availability, c.gmv_30d_usd, c.items_sold_30d,
               c.overall_gpm_usd, c.video_gpm_usd, c.live_gpm_usd,
               c.primary_revenue_source, c.sales_channel_split, c.category_gmv_breakdown,
               c.booking_rate_usd, c.booking_rate_source, c.booking_rate_verified,
               c.collected_at AS commerce_collected_at,
               a.availability AS a_availability, a.collected_at AS audience_collected_at,
               a.age_distribution, a.gender_distribution, a.geo_distribution,
               s.followers, s.following, s.total_likes, s.video_count,
               s.day AS snapshot_day, s.source_ts AS snapshot_ts,
               (SELECT count(*)::int FROM kol_snapshot_daily ks WHERE ks.kol_id = k.id) AS snapshot_count,
               m.growth_30d, m.posting_freq_28
        FROM kol k
        LEFT JOIN creator_commerce c ON c.kol_id = k.id
        LEFT JOIN creator_audience a ON a.kol_id = k.id
        LEFT JOIN LATERAL (
          SELECT * FROM kol_snapshot_daily ks WHERE ks.kol_id = k.id
          ORDER BY ks.day DESC, ks.source_ts DESC LIMIT 1
        ) s ON true
        LEFT JOIN LATERAL (
          SELECT * FROM kol_metrics_daily km WHERE km.kol_id = k.id
          ORDER BY km.day DESC LIMIT 1
        ) m ON true
        WHERE k.platform = 'tiktok' AND k.status <> 'archived'
        ORDER BY k.created_at ASC
      `.execute(this.db),
      sql<Row>`
        WITH latest_video AS (
          SELECT v.id, v.kol_id, v.created_at,
                 vs.views, vs.likes, vs.comments, vs.shares,
                 CASE
                   WHEN vs.views IS NOT NULL AND vs.views > 0
                    AND vs.likes IS NOT NULL AND vs.comments IS NOT NULL AND vs.shares IS NOT NULL
                   THEN (vs.likes + vs.comments + vs.shares)::numeric * 100.0 / vs.views
                 END AS er
          FROM video v
          LEFT JOIN LATERAL (
            SELECT * FROM video_snapshot_daily vd WHERE vd.video_id = v.id
            ORDER BY vd.day DESC, vd.source_ts DESC LIMIT 1
          ) vs ON true
          WHERE v.platform = 'tiktok'
        )
        SELECT kol_id,
               COUNT(*)::int AS collected_video_count,
               AVG(views) AS average_views,
               PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY views) AS median_views,
               AVG(likes) AS average_likes,
               PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY likes) AS median_likes,
               PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY comments) AS median_comments,
               PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY shares) AS median_shares,
               AVG(er) AS average_video_er,
               PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY er) AS median_video_er,
               CASE
                 WHEN SUM(CASE WHEN er IS NOT NULL THEN views ELSE 0 END) > 0
                 THEN SUM(CASE WHEN er IS NOT NULL THEN likes + comments + shares ELSE 0 END)::numeric * 100.0
                      / SUM(CASE WHEN er IS NOT NULL THEN views ELSE 0 END)
               END AS aggregate_er,
               MIN(created_at) AS first_video_at,
               MAX(created_at) AS last_video_at,
               COUNT(*) FILTER (WHERE created_at >= now() - interval '28 days')::int AS videos_28d
        FROM latest_video
        GROUP BY kol_id
      `.execute(this.db),
      sql<Row>`
        SELECT pc.kol_id,
               COUNT(DISTINCT p.id)::int AS product_count,
               COUNT(DISTINCT p.store_id)::int AS store_count
        FROM product_creator pc
        JOIN product p ON p.id = pc.product_id
        GROUP BY pc.kol_id
      `.execute(this.db),
      sql<Row>`
        SELECT kol_id, (array_agg(followers ORDER BY day ASC))[1] AS earliest_followers
        FROM kol_snapshot_daily
        GROUP BY kol_id
      `.execute(this.db),
    ]);

    const videoAggByKol = new Map<string, VideoAggregate>();
    for (const row of videoAggRows.rows) {
      videoAggByKol.set(str(row.kol_id), row as unknown as VideoAggregate);
    }
    const productCountByKol = new Map<string, { products: number; stores: number }>();
    for (const row of productCountRows.rows) {
      productCountByKol.set(str(row.kol_id), {
        products: n(row.product_count) ?? 0,
        stores: n(row.store_count) ?? 0,
      });
    }
    const earliestFollowersByKol = new Map<string, number | null>();
    for (const row of earliestSnapshotRows.rows) {
      earliestFollowersByKol.set(str(row.kol_id), n(row.earliest_followers));
    }

    const items: CreatorComputedSummary[] = [];
    for (const row of creatorRows.rows) {
      const id = str(row.id);
      const followers = n(row.followers) ?? 0;
      const totalLikes = n(row.total_likes) ?? 0;
      const following = n(row.following) ?? 0;
      const agg = videoAggByKol.get(id);
      const productCounts = productCountByKol.get(id) ?? { products: 0, stores: 0 };

      const commerceRaw = row.c_availability
        ? ({
            availability: str(row.c_availability, 'not_collected'),
            gmv30dUsd: n(row.gmv_30d_usd),
            itemsSold30d: n(row.items_sold_30d),
            overallGpmUsd: n(row.overall_gpm_usd),
            videoGpmUsd: n(row.video_gpm_usd),
            liveGpmUsd: n(row.live_gpm_usd),
            primaryRevenueSource: (row.primary_revenue_source as RevenueSource | null) ?? null,
            salesChannelSplit: jsonObject<CreatorCommerceMetrics['salesChannelSplit']>(row.sales_channel_split),
            categoryGmvBreakdown: jsonObject<CreatorCommerceMetrics['categoryGmvBreakdown']>(
              row.category_gmv_breakdown,
            ),
            referenceBookingRateUsd:
              n(row.booking_rate_usd) !== null
                ? {
                    amount: n(row.booking_rate_usd) as number,
                    source: str(row.booking_rate_source, 'Dữ liệu thủ công'),
                    verified: bool(row.booking_rate_verified),
                  }
                : null,
          } as CreatorCommerceMetrics)
        : defaultCommerce();

      const audience = row.a_availability
        ? ({
            availability: str(row.a_availability, 'not_collected'),
            collectedAt: parseRowDate(row.audience_collected_at),
            ageDistribution: jsonObject<CreatorAudienceDemographics['ageDistribution']>(row.age_distribution),
            genderDistribution: jsonObject<CreatorAudienceDemographics['genderDistribution']>(
              row.gender_distribution,
            ),
            geoDistribution: jsonObject<CreatorAudienceDemographics['geoDistribution']>(row.geo_distribution),
          } as CreatorAudienceDemographics)
        : defaultAudience();

      const mainCategory = mapCategory(row.niche ? String(row.niche) : null);
      const hashtags = stringArray(row.hashtags);

      const record: CreatorRecord = {
        id,
        tiktokCreatorId: str(row.author_uid ?? row.sec_uid ?? row.source_id ?? id),
        username: str(row.unique_id ?? row.source_id ?? id.slice(0, 8)),
        displayName: str(row.nickname, str(row.unique_id ?? 'Creator')),
        avatarUrl: row.avatar_url ? str(row.avatar_url) : null,
        bio: str(row.bio),
        verified: bool(row.verified),
        country: str(row.region, 'VN') || 'VN',
        language: str(row.language, 'vi') || 'vi',
        mainCategory,
        secondaryCategories: stringArray(row.secondary_categories),
        followers,
        following,
        totalLikes,
        videoCount: n(row.video_count) ?? agg?.collected_video_count ?? 0,
        profileUrl: str(row.web_url) || `https://www.tiktok.com/@${str(row.unique_id ?? '')}`,
        mcnAgency: row.mcn_agency ? str(row.mcn_agency) : null,
        contactEmail: row.contact_email ? str(row.contact_email) : null,
        hashtags,
        commerce: commerceRaw,
        audience,
        provenance: {
          sourcePlatform:
            str(row.source_platform, 'tiktok') === 'manual_import'
              ? 'manual_import'
              : str(row.source_platform) === 'tiktok_shop_connector'
                ? 'tiktok_shop_connector'
                : 'tiktok',
          sourceId: str(row.source_id ?? row.author_uid ?? row.sec_uid ?? id),
          collectedAt: iso(row.first_seen_at),
          lastUpdatedAt: (() => {
            const candidates = [
              parseRowDate(row.snapshot_ts),
              parseRowDate(row.last_seen_at),
              parseRowDate(row.commerce_collected_at),
              parseRowDate(row.audience_collected_at),
            ].filter((value): value is string => Boolean(value));
            if (candidates.length === 0) return iso(row.first_seen_at);
            return candidates.sort().at(-1) as string;
          })(),
          freshness: 'fresh',
          status: (str(row.data_status, 'available') as CreatorRecord['provenance']['status']) || 'available',
        },
      };
      record.provenance.freshness = freshnessOf(record.provenance.lastUpdatedAt);

      const snapshotCount = n(row.snapshot_count) ?? 0;
      const growthRatio = n(row.growth_30d);
      let followerGrowth30d: number | null = null;
      let followerGrowthRate30d: number | null = null;
      if (growthRatio !== null && followers >= 0) {
        followerGrowthRate30d = roundTo(growthRatio * 100, 2);
        followerGrowth30d = Math.round(followers - followers / (1 + growthRatio));
      } else if (snapshotCount >= 2 && n(row.followers) !== null && growthRatio === null) {
        // Best-effort fallback: derive from earliest/latest available snapshot.
        const earliest = earliestFollowersByKol.get(id) ?? null;
        if (earliest !== null && earliest > 0) {
          followerGrowth30d = followers - earliest;
          followerGrowthRate30d = roundTo(((followers - earliest) / earliest) * 100, 2);
        }
      }

      let postingFrequency: number | null = n(row.posting_freq_28);
      if (postingFrequency === null && agg) {
        if ((agg.videos_28d ?? 0) > 0) {
          postingFrequency = roundTo(agg.videos_28d / 4, 1);
        } else {
          const first = parseRowDate(agg.first_video_at);
          const last = parseRowDate(agg.last_video_at);
          if (first && last && agg.collected_video_count >= 2) {
            const spanDays = (new Date(last).getTime() - new Date(first).getTime()) / 86_400_000;
            if (spanDays > 0) {
              postingFrequency = roundTo(agg.collected_video_count / Math.max(spanDays / 7, 1), 1);
            }
          }
        }
      }

      const averageViews = agg?.average_views !== null && agg?.average_views !== undefined
        ? Math.round(n(agg.average_views) ?? 0)
        : null;
      const bookingAmount = record.commerce.referenceBookingRateUsd?.amount ?? null;

      const computed: CreatorComputedSummary['computed'] = {
        tier: classifyCreatorTier(followers),
        collaborationFormat: deriveCollaborationFormat(record),
        liveReady: isLiveCommerceReady(record),
        estimatedCpmUsd: calculateEstimatedCpm(bookingAmount, averageViews),
        collectedVideoCount: agg?.collected_video_count ?? 0,
        averageViews,
        medianViews: agg?.median_views !== null && agg?.median_views !== undefined
          ? Math.round(n(agg.median_views) ?? 0)
          : null,
        averageLikes: agg?.average_likes !== null && agg?.average_likes !== undefined
          ? Math.round(n(agg.average_likes) ?? 0)
          : null,
        medianLikes: agg?.median_likes !== null && agg?.median_likes !== undefined
          ? Math.round(n(agg.median_likes) ?? 0)
          : null,
        medianComments: agg?.median_comments !== null && agg?.median_comments !== undefined
          ? Math.round(n(agg.median_comments) ?? 0)
          : null,
        medianShares: agg?.median_shares !== null && agg?.median_shares !== undefined
          ? Math.round(n(agg.median_shares) ?? 0)
          : null,
        averageVideoEr:
          agg?.average_video_er !== null && agg?.average_video_er !== undefined
            ? roundTo(n(agg.average_video_er) ?? 0, 2)
            : null,
        medianVideoEr:
          agg?.median_video_er !== null && agg?.median_video_er !== undefined
            ? roundTo(n(agg.median_video_er) ?? 0, 2)
            : null,
        aggregateEr:
          agg?.aggregate_er !== null && agg?.aggregate_er !== undefined
            ? roundTo(n(agg.aggregate_er) ?? 0, 2)
            : null,
        followerGrowth30d,
        followerGrowthRate30d,
        postingFrequencyPerWeek: postingFrequency,
        promotedProductCount: productCounts.products,
        collaboratingStoreCount: productCounts.stores,
        snapshotCount,
      };

      items.push({ ...record, computed });
    }

    const byId = new Map(items.map((item) => [item.id, item]));
    this.summariesCache = { at: Date.now(), items, byId };
    return { items, byId };
  }

  private async getSummaryOrThrow(id: string): Promise<CreatorComputedSummary> {
    // Validate UUID-ish ids early to avoid Postgres cast errors.
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw notFound('Không tìm thấy nhà sáng tạo', { id });
    const { byId } = await this.loadSummaries();
    const found = byId.get(id);
    if (!found) throw notFound('Không tìm thấy nhà sáng tạo', { id });
    return found;
  }

  /* ------------------------------------------------------------------ */
  /* Creators discovery                                                  */
  /* ------------------------------------------------------------------ */

  async getFilterOptions(): Promise<{ categories: string[]; revenueSources: RevenueSource[] }> {
    const { items } = await this.loadSummaries();
    const categories = Array.from(new Set(items.map((item) => item.mainCategory))).sort();
    return { categories, revenueSources: ['video', 'live', 'showcase', 'mixed'] };
  }

  async queryCreators(params: CreatorQueryParams): Promise<PaginatedResponse<CreatorComputedSummary>> {
    const { items } = await this.loadSummaries();
    let list = [...items];

    if (params.search && params.search.trim()) {
      const q = params.search.trim().toLowerCase();
      list = list.filter(
        (c) =>
          c.username.toLowerCase().includes(q) ||
          c.displayName.toLowerCase().includes(q) ||
          c.tiktokCreatorId.toLowerCase().includes(q) ||
          c.mainCategory.toLowerCase().includes(q) ||
          c.hashtags.some((h) => h.toLowerCase().includes(q)),
      );
    }
    if (params.category && params.category !== 'all') {
      list = list.filter((c) => c.mainCategory === params.category);
    }
    if (params.country && params.country !== 'all') {
      list = list.filter((c) => c.country === params.country);
    }
    if (params.tier && params.tier !== 'all') {
      list = list.filter((c) => c.computed.tier === params.tier);
    }
    if (params.collaborationFormat && params.collaborationFormat !== 'all') {
      list = list.filter((c) => c.computed.collaborationFormat === params.collaborationFormat);
    }
    if (params.liveOnly) {
      list = list.filter((c) => c.computed.liveReady);
    }
    if (params.maxBookingFeeUsd !== undefined && Number.isFinite(params.maxBookingFeeUsd)) {
      list = list.filter(
        (c) =>
          c.commerce.referenceBookingRateUsd !== null &&
          c.commerce.referenceBookingRateUsd.amount <= (params.maxBookingFeeUsd as number),
      );
    }
    if (params.minFollowers !== undefined && Number.isFinite(params.minFollowers)) {
      list = list.filter((c) => c.followers >= (params.minFollowers as number));
    }
    if (params.maxFollowers !== undefined && Number.isFinite(params.maxFollowers)) {
      list = list.filter((c) => c.followers <= (params.maxFollowers as number));
    }
    if (params.minLikes !== undefined && Number.isFinite(params.minLikes)) {
      list = list.filter((c) => c.totalLikes >= (params.minLikes as number));
    }
    if (params.minEr !== undefined && Number.isFinite(params.minEr)) {
      list = list.filter((c) => c.computed.aggregateEr !== null && c.computed.aggregateEr >= (params.minEr as number));
    }
    if (params.maxEr !== undefined && Number.isFinite(params.maxEr)) {
      list = list.filter((c) => c.computed.aggregateEr !== null && c.computed.aggregateEr <= (params.maxEr as number));
    }
    if (params.commerceOnly) {
      list = list.filter((c) => c.commerce.availability === 'available' && c.commerce.gmv30dUsd !== null);
    }
    if (params.minGmv !== undefined && Number.isFinite(params.minGmv)) {
      list = list.filter((c) => c.commerce.gmv30dUsd !== null && c.commerce.gmv30dUsd >= (params.minGmv as number));
    }
    if (params.maxGmv !== undefined && Number.isFinite(params.maxGmv)) {
      list = list.filter((c) => c.commerce.gmv30dUsd !== null && c.commerce.gmv30dUsd <= (params.maxGmv as number));
    }
    if (params.revenueSource) {
      list = list.filter((c) => c.commerce.primaryRevenueSource === params.revenueSource);
    }

    const sortBy = params.sortBy ?? 'followers';
    const dir = (params.sortDir ?? 'desc') === 'asc' ? 1 : -1;
    const getVal = (item: CreatorComputedSummary): number | null => {
      switch (sortBy) {
        case 'followers':
          return item.followers;
        case 'totalLikes':
          return item.totalLikes;
        case 'averageViews':
          return item.computed.averageViews;
        case 'medianViews':
          return item.computed.medianViews;
        case 'aggregateEr':
          return item.computed.aggregateEr;
        case 'gmv30dUsd':
          return item.commerce.gmv30dUsd;
        case 'estimatedCpmUsd':
          return item.computed.estimatedCpmUsd;
        case 'followerGrowthRate30d':
          return item.computed.followerGrowthRate30d;
        case 'lastUpdatedAt':
          return new Date(item.provenance.lastUpdatedAt).getTime();
        default:
          return item.followers;
      }
    };
    list.sort((a, b) => {
      const va = getVal(a);
      const vb = getVal(b);
      if (va === null && vb === null) return 0;
      if (va === null) return 1;
      if (vb === null) return -1;
      return (va - vb) * dir;
    });

    const pageSize = Math.max(1, Math.min(50, params.pageSize ?? 10));
    const total = list.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.max(1, Math.min(totalPages, params.page ?? 1));
    const start = (page - 1) * pageSize;
    return { items: list.slice(start, start + pageSize), total, page, pageSize, totalPages };
  }

  async getCreatorById(id: string): Promise<CreatorComputedSummary> {
    return this.getSummaryOrThrow(id);
  }

  /* ------------------------------------------------------------------ */
  /* Videos                                                              */
  /* ------------------------------------------------------------------ */

  async queryVideos(params: VideoQueryParams): Promise<PaginatedResponse<VideoWithComputed>> {
    const conditions = [sql`v.platform = 'tiktok'`, sql`k.status <> 'archived'`];
    if (params.creatorId) {
      if (!/^[0-9a-f-]{36}$/i.test(params.creatorId)) {
        throw notFound('Không tìm thấy nhà sáng tạo', { id: params.creatorId });
      }
      conditions.push(sql`v.kol_id = ${params.creatorId}::uuid`);
    }
    if (params.search && params.search.trim()) {
      const like = `%${params.search.trim()}%`;
      conditions.push(sql`(
        coalesce(v.description, '') ILIKE ${like}
        OR coalesce(k.unique_id, '') ILIKE ${like}
        OR array_to_string(v.hashtags, ' ') ILIKE ${like}
      )`);
    }
    if (params.minViews !== undefined && Number.isFinite(params.minViews)) {
      conditions.push(sql`vs.views >= ${params.minViews}`);
    }
    if (params.shopOnly) {
      conditions.push(sql`v.is_shop_video = true`);
    }
    if (params.dateFrom) {
      conditions.push(sql`v.created_at >= ${params.dateFrom}::date`);
    }
    if (params.dateTo) {
      conditions.push(sql`v.created_at < (${params.dateTo}::date + interval '1 day')`);
    }

    const where = sql.join(conditions, sql` AND `);
    const sortMap: Record<string, string> = {
      views: 'vs.views',
      likes: 'vs.likes',
      shares: 'vs.shares',
      publishedAt: 'v.created_at',
      engagementRate:
        "CASE WHEN vs.views > 0 AND vs.likes IS NOT NULL AND vs.comments IS NOT NULL AND vs.shares IS NOT NULL THEN (vs.likes + vs.comments + vs.shares)::numeric / vs.views END",
    };
    const orderExpr = sortMap[params.sortBy ?? 'views'] ?? 'vs.views';
    const dirSql = params.sortDir === 'asc' ? sql`ASC` : sql`DESC`;

    const pageSize = Math.max(1, Math.min(100, params.pageSize ?? 12));
    const requestedPage = Math.max(1, params.page ?? 1);
    const offset = (requestedPage - 1) * pageSize;

    const [countResult, rowsResult] = await Promise.all([
      sql<Row>`
        SELECT count(*)::int AS total
        FROM video v
        JOIN kol k ON k.id = v.kol_id
        LEFT JOIN LATERAL (
          SELECT * FROM video_snapshot_daily vd WHERE vd.video_id = v.id
          ORDER BY vd.day DESC, vd.source_ts DESC LIMIT 1
        ) vs ON true
        WHERE ${where}
      `.execute(this.db),
      sql<Row>`
        SELECT v.id, v.kol_id, v.video_id, v.description, v.created_at, v.duration_ms,
               v.web_url, v.music_title, v.hashtags, v.is_shop_video,
               v.estimated_video_gmv_usd, v.collected_at, v.first_seen_at, v.last_seen_at,
               v.thumbnail_tone, k.unique_id AS creator_username, k.nickname AS creator_display_name,
               k.niche AS creator_niche,
               vs.views, vs.likes, vs.comments, vs.shares,
               COALESCE((
                 SELECT array_agg(p.id::text)
                 FROM product_video pv JOIN product p ON p.id = pv.product_id
                 WHERE pv.video_id = v.id
               ), '{}') AS associated_product_ids,
               COALESCE((
                 SELECT json_agg(json_build_object(
                   'id', p.id::text, 'name', p.name,
                   'priceUsd', p.price_usd::float8, 'category', p.category
                 ) ORDER BY p.name)
                 FROM product_video pv JOIN product p ON p.id = pv.product_id
                 WHERE pv.video_id = v.id
               ), '[]'::json) AS associated_products
        FROM video v
        JOIN kol k ON k.id = v.kol_id
        LEFT JOIN LATERAL (
          SELECT * FROM video_snapshot_daily vd WHERE vd.video_id = v.id
          ORDER BY vd.day DESC, vd.source_ts DESC LIMIT 1
        ) vs ON true
        WHERE ${where}
        ORDER BY ${sql.raw(orderExpr)} ${dirSql} NULLS LAST, v.created_at DESC NULLS LAST
        LIMIT ${pageSize} OFFSET ${offset}
      `.execute(this.db),
    ]);

    const items: VideoWithComputed[] = rowsResult.rows.map((row) => {
      const video = {
        id: str(row.id),
        creatorId: str(row.kol_id),
        caption: str(row.description),
        publishedAt: iso(row.created_at ?? row.first_seen_at),
        durationSec: Math.round((n(row.duration_ms) ?? 0) / 1000),
        views: n(row.views),
        likes: n(row.likes),
        comments: n(row.comments),
        shares: n(row.shares),
        hashtags: stringArray(row.hashtags),
        musicTitle: row.music_title ? str(row.music_title) : null,
        associatedProductIds: stringArray(row.associated_product_ids),
        isShopVideo: bool(row.is_shop_video),
        estimatedVideoGmvUsd: n(row.estimated_video_gmv_usd),
        collectedAt: iso(row.collected_at ?? row.last_seen_at ?? row.first_seen_at),
        thumbnailTone: str(row.thumbnail_tone, '#1E293B') || '#1E293B',
      };
      return {
        ...video,
        engagementRate: calculateVideoEngagementRate(video),
        creatorUsername: str(row.creator_username),
        creatorDisplayName: str(row.creator_display_name),
        creatorCategory: mapCategory(row.creator_niche ? String(row.creator_niche) : null),
        associatedProducts: (jsonObject<Array<{ id: string; name: string; priceUsd: number; category: string }>>(
          row.associated_products,
        ) ?? []).map((p) => ({ ...p, priceUsd: Number(p.priceUsd) })),
      };
    });

    const total = n(countResult.rows[0]?.total) ?? 0;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.max(1, Math.min(totalPages, requestedPage));
    return { items, total, page, pageSize, totalPages };
  }

  /* ------------------------------------------------------------------ */
  /* Overview & Analytics                                                */
  /* ------------------------------------------------------------------ */

  private computeTierDistribution(allCreators: CreatorComputedSummary[]): TierBenchmarkRow[] {
    return TIER_ORDER.map((tier) => {
      const items = allCreators.filter((c) => c.computed.tier === tier);
      const ers = items.map((i) => i.computed.aggregateEr).filter((v): v is number => v !== null);
      const views = items.map((i) => i.computed.averageViews).filter((v): v is number => v !== null);
      const gmvs = items.map((i) => i.commerce.gmv30dUsd).filter((v): v is number => v !== null);
      const fees = items
        .map((i) => i.commerce.referenceBookingRateUsd?.amount ?? null)
        .filter((v): v is number => v !== null);
      const cpms = items.map((i) => i.computed.estimatedCpmUsd).filter((v): v is number => v !== null);
      const mean = (arr: number[], decimals = 2): number | null =>
        arr.length > 0 ? roundTo(arr.reduce((a, b) => a + b, 0) / arr.length, decimals) : null;
      return {
        tier,
        creatorCount: items.length,
        liveReadyCount: items.filter((i) => i.computed.liveReady).length,
        avgEr: mean(ers, 2),
        avgViews: mean(views, 0),
        avgGmv30dUsd: mean(gmvs, 0),
        avgBookingRateUsd: mean(fees, 0),
        avgCpmUsd: mean(cpms, 2),
        totalFollowers: items.reduce((sum, i) => sum + i.followers, 0),
      };
    });
  }

  private buildCategoryDistribution(allCreators: CreatorComputedSummary[]): OverviewResponse['categoryDistribution'] {
    const categoryMap = new Map<string, CreatorComputedSummary[]>();
    for (const creator of allCreators) {
      const bucket = categoryMap.get(creator.mainCategory) ?? [];
      bucket.push(creator);
      categoryMap.set(creator.mainCategory, bucket);
    }
    return Array.from(categoryMap.entries())
      .map(([category, items]) => {
        const ers = items
          .map((item) => item.computed.aggregateEr)
          .filter((value): value is number => value !== null);
        return {
          category,
          creatorCount: items.length,
          avgEr: ers.length > 0 ? roundTo(ers.reduce((a, b) => a + b, 0) / ers.length, 2) : null,
          totalFollowers: items.reduce((sum, item) => sum + item.followers, 0),
        };
      })
      .sort((a, b) => b.creatorCount - a.creatorCount);
  }

  async getOverview(): Promise<OverviewResponse> {
    const { items } = await this.loadSummaries(true);
    const [countsRow, timelineRows, topVideos] = await Promise.all([
      sql<Row>`
        SELECT
          (SELECT count(*)::int FROM video v JOIN kol k ON k.id = v.kol_id WHERE v.platform='tiktok' AND k.status <> 'archived') AS videos,
          (SELECT count(*)::int FROM product) AS products,
          (SELECT count(*)::int FROM store) AS stores,
          (SELECT count(*)::int FROM kol_snapshot_daily ks JOIN kol k ON k.id = ks.kol_id WHERE k.status <> 'archived') AS snapshots,
          (SELECT max(source_ts) FROM kol_snapshot_daily) AS latest_collection
      `.execute(this.db),
      sql<Row>`
        SELECT to_char(day, 'YYYY-MM-DD') AS date,
               count(*)::int AS snapshots_recorded,
               COALESCE(sum(followers), 0)::bigint AS total_tracked_followers
        FROM kol_snapshot_daily
        GROUP BY day
        ORDER BY day ASC
      `.execute(this.db),
      this.queryVideos({ sortBy: 'views', sortDir: 'desc', page: 1, pageSize: 5 }),
    ]);

    const latestCollectionAt =
      parseRowDate(countsRow.rows[0]?.latest_collection) ??
      items.reduce(
        (latest, c) => (c.provenance.lastUpdatedAt > latest ? c.provenance.lastUpdatedAt : latest),
        items[0]?.provenance.lastUpdatedAt ?? new Date().toISOString(),
      );

    return {
      totals: {
        creators: items.length,
        videos: n(countsRow.rows[0]?.videos) ?? 0,
        products: n(countsRow.rows[0]?.products) ?? 0,
        stores: n(countsRow.rows[0]?.stores) ?? 0,
        snapshots: n(countsRow.rows[0]?.snapshots) ?? 0,
        commerceEnabledCreators: items.filter((c) => c.commerce.availability === 'available').length,
        demographicsEnabledCreators: items.filter((c) => c.audience.availability === 'available').length,
        liveReadyCreators: items.filter((c) => c.computed.liveReady).length,
      },
      freshness: {
        latestCollectionAt,
        freshCreators: items.filter((c) => c.provenance.freshness === 'fresh').length,
        recentCreators: items.filter((c) => c.provenance.freshness === 'recent').length,
        staleCreators: items.filter((c) => c.provenance.freshness === 'stale').length,
      },
      topCreatorsByFollowers: [...items].sort((a, b) => b.followers - a.followers).slice(0, 5),
      topCreatorsByEngagement: [...items]
        .filter((c) => c.computed.aggregateEr !== null)
        .sort((a, b) => (b.computed.aggregateEr ?? 0) - (a.computed.aggregateEr ?? 0))
        .slice(0, 5),
      recentlyUpdatedCreators: [...items]
        .sort(
          (a, b) =>
            new Date(b.provenance.lastUpdatedAt).getTime() -
            new Date(a.provenance.lastUpdatedAt).getTime(),
        )
        .slice(0, 5),
      topVideosByViews: topVideos.items,
      categoryDistribution: this.buildCategoryDistribution(items),
      tierDistribution: this.computeTierDistribution(items),
      collectionTimeline: timelineRows.rows.map((row) => ({
        date: str(row.date),
        snapshotsRecorded: n(row.snapshots_recorded) ?? 0,
        totalTrackedFollowers: n(row.total_tracked_followers) ?? 0,
      })),
    };
  }

  async getAnalyticsCreators() {
    const { items } = await this.loadSummaries();
    const overview = await this.getOverview();
    return {
      categoryDistribution: overview.categoryDistribution,
      tierDistribution: overview.tierDistribution,
      creators: items,
    };
  }

  async getAnalyticsProducts(params: {
    search?: string;
    category?: string;
    sortBy?: string;
    sortDir?: 'asc' | 'desc';
  }) {
    const conditions = [sql`true`];
    if (params.search?.trim()) {
      const like = `%${params.search.trim()}%`;
      conditions.push(sql`(
        p.name ILIKE ${like} OR p.brand_name ILIKE ${like}
        OR coalesce(s.store_name, '') ILIKE ${like} OR p.category ILIKE ${like}
      )`);
    }
    if (params.category && params.category !== 'all') {
      conditions.push(sql`p.category = ${params.category}`);
    }
    const sortMap: Record<string, string> = {
      salesVolume30d: 'p.sales_volume_30d',
      priceUsd: 'p.price_usd',
      commissionRatePct: 'p.commission_rate_pct',
      videoCount: 'video_count',
    };
    const orderExpr = sortMap[params.sortBy ?? 'salesVolume30d'] ?? 'p.sales_volume_30d';
    const dirSql = params.sortDir === 'asc' ? sql`ASC` : sql`DESC`;
    const where = sql.join(conditions, sql` AND `);

    const [productRows, storeRows] = await Promise.all([
      sql<Row>`
        SELECT p.*, s.store_name, s.rating AS store_rating,
          COALESCE((
            SELECT array_agg(pc.kol_id::text) FROM product_creator pc WHERE pc.product_id = p.id
          ), '{}') AS creator_ids,
          COALESCE((
            SELECT array_agg(pv.video_id::text) FROM product_video pv WHERE pv.product_id = p.id
          ), '{}') AS video_ids,
          (SELECT count(*)::int FROM product_video pv WHERE pv.product_id = p.id) AS video_count,
          COALESCE((
            SELECT json_agg(json_build_object(
              'id', k.id::text, 'username', coalesce(k.unique_id, ''), 'displayName', k.nickname
            ) ORDER BY k.nickname)
            FROM product_creator pc JOIN kol k ON k.id = pc.kol_id
            WHERE pc.product_id = p.id
          ), '[]'::json) AS associated_creators
        FROM product p
        LEFT JOIN store s ON s.id = p.store_id
        WHERE ${where}
        ORDER BY ${sql.raw(orderExpr)} ${dirSql} NULLS LAST, p.name ASC
      `.execute(this.db),
      sql<Row>`
        SELECT s.*,
          (SELECT count(*)::int FROM product p WHERE p.store_id = s.id) AS product_count,
          (SELECT count(DISTINCT pc.kol_id)::int FROM product p JOIN product_creator pc ON pc.product_id = p.id WHERE p.store_id = s.id) AS creator_count,
          (SELECT count(DISTINCT pv.video_id)::int FROM product p JOIN product_video pv ON pv.product_id = p.id WHERE p.store_id = s.id) AS video_count
        FROM store s
        ORDER BY s.store_name ASC
      `.execute(this.db),
    ]);

    return {
      products: productRows.rows.map((row) => ({
        id: str(row.id),
        name: str(row.name),
        imageUrl: row.image_url ? str(row.image_url) : null,
        category: str(row.category),
        priceUsd: n(row.price_usd) ?? 0,
        salesVolume30d: n(row.sales_volume_30d),
        commissionRatePct: n(row.commission_rate_pct),
        storeId: str(row.store_id),
        brandName: str(row.brand_name),
        associatedCreatorIds: stringArray(row.creator_ids),
        associatedVideoIds: stringArray(row.video_ids),
        availability: (str(row.availability, 'available') as ProductRecord['availability']) || 'available',
        collectedAt: iso(row.collected_at),
        storeName: str(row.store_name ?? row.brand_name),
        storeRating: n(row.store_rating),
        associatedCreators: (jsonObject<Array<{ id: string; username: string; displayName: string }>>(
          row.associated_creators,
        ) ?? []),
        videoCount: n(row.video_count) ?? 0,
      })),
      stores: storeRows.rows.map((row) => ({
        id: str(row.id),
        storeName: str(row.store_name),
        brandName: str(row.brand_name),
        category: str(row.category),
        rating: n(row.rating),
        country: str(row.country, 'VN'),
        logoInitials: str(row.logo_initials),
        collectedAt: iso(row.collected_at),
        productCount: n(row.product_count) ?? 0,
        creatorCount: n(row.creator_count) ?? 0,
        videoCount: n(row.video_count) ?? 0,
      })),
    };
  }

  async getAnalyticsGrowth() {
    const { items } = await this.loadSummaries();
    const withHistory = items.filter((c) => c.computed.followerGrowthRate30d !== null);
    const topGrowing = [...withHistory]
      .sort((a, b) => (b.computed.followerGrowthRate30d ?? -999) - (a.computed.followerGrowthRate30d ?? -999))
      .slice(0, 8);
    const timelineRows = await sql<Row>`
      SELECT to_char(day, 'YYYY-MM-DD') AS date,
             COALESCE(sum(followers), 0)::bigint AS total_followers,
             COALESCE(sum(total_likes), 0)::bigint AS total_likes,
             count(*)::int AS creator_count
      FROM kol_snapshot_daily
      GROUP BY day
      ORDER BY day ASC
    `.execute(this.db);
    return {
      trackedWithHistoryCount: withHistory.length,
      insufficientHistoryCount: items.length - withHistory.length,
      topGrowingCreators: topGrowing,
      aggregateTimeline: timelineRows.rows.map((row) => ({
        date: str(row.date),
        totalFollowers: n(row.total_followers) ?? 0,
        totalLikes: n(row.total_likes) ?? 0,
        creatorCount: n(row.creator_count) ?? 0,
      })),
    };
  }

  /* ------------------------------------------------------------------ */
  /* Creator detail tabs                                                 */
  /* ------------------------------------------------------------------ */

  async getCreatorSnapshots(creatorId: string): Promise<CreatorProfileSnapshot[]> {
    const rows = await sql<Row>`
      SELECT s.day, s.followers, s.following, s.total_likes, s.video_count, s.source_ts,
             m.median_views_30
      FROM kol_snapshot_daily s
      LEFT JOIN kol_metrics_daily m ON m.kol_id = s.kol_id AND m.day = s.day
      WHERE s.kol_id = ${creatorId}::uuid
      ORDER BY s.day ASC
    `.execute(this.db);
    return rows.rows.map((row) => ({
      id: `${creatorId}-${str(row.day)}`,
      creatorId,
      capturedAt: iso(row.source_ts),
      followers: n(row.followers) ?? 0,
      following: n(row.following) ?? 0,
      totalLikes: n(row.total_likes) ?? 0,
      videoCount: n(row.video_count) ?? 0,
      avgViews30d: n(row.median_views_30),
    }));
  }

  async getCreatorMetrics(creatorId: string) {
    const creator = await this.getSummaryOrThrow(creatorId);
    const snapshots = await this.getCreatorSnapshots(creatorId);
    return {
      creatorId,
      commerce: creator.commerce,
      computed: creator.computed,
      snapshots,
    };
  }

  async getCreatorAudience(creatorId: string) {
    const creator = await this.getSummaryOrThrow(creatorId);
    const snapshots = await this.getCreatorSnapshots(creatorId);
    return {
      creatorId,
      audience: creator.audience,
      snapshots,
      engagementSummary: {
        medianViews: creator.computed.medianViews,
        medianLikes: creator.computed.medianLikes,
        medianComments: creator.computed.medianComments,
        medianShares: creator.computed.medianShares,
        averageVideoEr: creator.computed.averageVideoEr,
        medianVideoEr: creator.computed.medianVideoEr,
        aggregateEr: creator.computed.aggregateEr,
      },
    };
  }

  async getCreatorProducts(creatorId: string) {
    await this.getSummaryOrThrow(creatorId);
    const productRows = await sql<Row>`
      SELECT p.*, s.store_name, s.rating AS store_rating
      FROM product p
      JOIN product_creator pc ON pc.product_id = p.id AND pc.kol_id = ${creatorId}::uuid
      LEFT JOIN store s ON s.id = p.store_id
      ORDER BY p.sales_volume_30d DESC NULLS LAST, p.name ASC
    `.execute(this.db);
    const storeIds = Array.from(new Set(productRows.rows.map((row) => str(row.store_id)).filter(Boolean)));
    const [storeRows, collabRows] = await Promise.all([
      storeIds.length > 0
        ? sql<Row>`
            SELECT * FROM store WHERE id = ANY(ARRAY[${sql.join(storeIds.map((id) => sql`${id}::uuid`), sql`, `)}])
          `.execute(this.db)
        : Promise.resolve({ rows: [] as Row[] }),
      sql<Row>`
        SELECT p.store_id,
               (SELECT count(DISTINCT pv.video_id)::int
                FROM product_video pv JOIN video v ON v.id = pv.video_id
                WHERE pv.product_id = p.id AND v.kol_id = ${creatorId}::uuid) AS video_count,
               (SELECT max(v.created_at)
                FROM product_video pv JOIN video v ON v.id = pv.video_id
                WHERE pv.product_id = p.id AND v.kol_id = ${creatorId}::uuid) AS latest_at
        FROM product p
        JOIN product_creator pc ON pc.product_id = p.id AND pc.kol_id = ${creatorId}::uuid
        GROUP BY p.id, p.store_id
      `.execute(this.db),
    ]);

    const storeMap = new Map(storeRows.rows.map((row) => [str(row.id), row]));
    const products = productRows.rows.map((row) => ({
      id: str(row.id),
      name: str(row.name),
      imageUrl: row.image_url ? str(row.image_url) : null,
      category: str(row.category),
      priceUsd: n(row.price_usd) ?? 0,
      salesVolume30d: n(row.sales_volume_30d),
      commissionRatePct: n(row.commission_rate_pct),
      storeId: str(row.store_id),
      brandName: str(row.brand_name),
      associatedCreatorIds: [creatorId],
      associatedVideoIds: [] as string[],
      availability: (str(row.availability, 'available') as ProductRecord['availability']) || 'available',
      collectedAt: iso(row.collected_at),
      storeName: str(row.store_name ?? row.brand_name),
      storeRating: n(row.store_rating),
    }));

    const collabAgg = new Map<string, { videoCount: number; latestAt: string | null }>();
    for (const row of collabRows.rows) {
      const storeId = str(row.store_id);
      if (!storeId) continue;
      const current = collabAgg.get(storeId) ?? { videoCount: 0, latestAt: null };
      current.videoCount += n(row.video_count) ?? 0;
      const latest = parseRowDate(row.latest_at);
      if (latest && (!current.latestAt || latest > current.latestAt)) current.latestAt = latest;
      collabAgg.set(storeId, current);
    }

    const grouped = new Map<string, typeof products>();
    for (const product of products) {
      const list = grouped.get(product.storeId) ?? [];
      list.push(product);
      grouped.set(product.storeId, list);
    }

    const collaborations: StoreCollaborationSummary[] = [];
    for (const [storeId, storeProducts] of grouped.entries()) {
      const storeRow = storeMap.get(storeId);
      if (!storeRow) continue;
      const store: StoreRecord = {
        id: str(storeRow.id),
        storeName: str(storeRow.store_name),
        brandName: str(storeRow.brand_name),
        category: str(storeRow.category),
        rating: n(storeRow.rating),
        country: str(storeRow.country, 'VN'),
        logoInitials: str(storeRow.logo_initials),
        collectedAt: iso(storeRow.collected_at),
      };
      const agg = collabAgg.get(storeId) ?? { videoCount: 0, latestAt: null };
      collaborations.push({
        store,
        associatedVideoCount: agg.videoCount,
        associatedProductCount: storeProducts.length,
        mostRecentCollaborationAt: agg.latestAt,
        products: storeProducts.map((p) => ({
          id: p.id,
          name: p.name,
          priceUsd: p.priceUsd,
          salesVolume30d: p.salesVolume30d,
          commissionRatePct: p.commissionRatePct,
        })),
      });
    }
    collaborations.sort((a, b) => b.associatedVideoCount - a.associatedVideoCount);

    return { creatorId, products, collaborations };
  }

  async getSimilarCreators(creatorId: string, limit = 5) {
    const { items } = await this.loadSummaries();
    const target = items.find((item) => item.id === creatorId);
    if (!target) throw notFound('Không tìm thấy nhà sáng tạo', { id: creatorId });
    return {
      creatorId,
      methodology:
        'Tính toán độ tương đồng dựa trên ngành hàng, quy mô follower theo thang logarit, độ gần tỷ lệ tương tác ER tổng hợp và hashtag dùng chung.',
      items: calculateSimilarCreators(target, items, limit),
    };
  }

  async compareCreators(creatorIds: string[]) {
    const uniqueIds = Array.from(new Set(creatorIds)).slice(0, 5);
    const { byId } = await this.loadSummaries();
    const creators = [];
    for (const id of uniqueIds) {
      const summary = byId.get(id);
      if (!summary) continue;
      const snapshots = await this.getCreatorSnapshots(id);
      creators.push({ ...summary, snapshots });
    }
    return { creators, comparedAt: new Date().toISOString() };
  }

  /* ------------------------------------------------------------------ */
  /* Export                                                              */
  /* ------------------------------------------------------------------ */

  async exportCreatorsCsv(params: CreatorQueryParams & { creatorIds?: string[] }): Promise<string> {
    const { items } = await this.loadSummaries();
    let selected: CreatorComputedSummary[];
    if (params.creatorIds && params.creatorIds.length > 0) {
      const idSet = new Set(params.creatorIds);
      selected = items.filter((item) => idSet.has(item.id));
    } else {
      const result = await this.queryCreators({ ...params, page: 1, pageSize: 50 });
      selected = result.items;
    }

    const headers = [
      'Creator ID',
      'Username',
      'Display Name',
      'Category',
      'Followers',
      'Total Likes',
      'Average Views',
      'Median Views',
      'Aggregate ER (%)',
      'Average Video ER (%)',
      'Median Video ER (%)',
      '30D Follower Growth',
      '30D Growth Rate (%)',
      'Commerce Status',
      '30D GMV (USD)',
      '30D Items Sold',
      'Overall GPM (USD)',
      'Primary Revenue Source',
      'Last Updated',
    ];
    const rows = selected.map((c) => [
      c.tiktokCreatorId,
      `@${c.username}`,
      c.displayName,
      c.mainCategory,
      c.followers,
      c.totalLikes,
      c.computed.averageViews ?? 'Unavailable',
      c.computed.medianViews ?? 'Unavailable',
      c.computed.aggregateEr ?? 'Unavailable',
      c.computed.averageVideoEr ?? 'Unavailable',
      c.computed.medianVideoEr ?? 'Unavailable',
      c.computed.followerGrowth30d ?? 'Unavailable',
      c.computed.followerGrowthRate30d ?? 'Unavailable',
      c.commerce.availability,
      c.commerce.gmv30dUsd ?? 'Unavailable',
      c.commerce.itemsSold30d ?? 'Unavailable',
      c.commerce.overallGpmUsd ?? 'Unavailable',
      c.commerce.primaryRevenueSource ?? 'Unavailable',
      c.provenance.lastUpdatedAt,
    ]);
    return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  }

  /* ------------------------------------------------------------------ */
  /* Shortlists                                                          */
  /* ------------------------------------------------------------------ */

  private async loadShortlistById(id: string): Promise<Shortlist & { entries: Array<{ creatorId: string; addedAt: string; note: string; creator: CreatorComputedSummary | null }> } | null> {
    const shortlistRows = await sql<Row>`SELECT * FROM shortlist WHERE id = ${id}::uuid`.execute(this.db);
    const row = shortlistRows.rows[0];
    if (!row) return null;
    const entryRows = await sql<Row>`
      SELECT kol_id, note, added_at FROM shortlist_entry WHERE shortlist_id = ${id}::uuid ORDER BY added_at ASC
    `.execute(this.db);
    const { byId } = await this.loadSummaries();
    return {
      id: str(row.id),
      name: str(row.name),
      description: str(row.description),
      niche: str(row.niche, 'General'),
      createdAt: iso(row.created_at),
      updatedAt: iso(row.updated_at),
      entries: entryRows.rows.map((entry) => {
        const creatorId = str(entry.kol_id);
        return {
          creatorId,
          addedAt: iso(entry.added_at),
          note: str(entry.note),
          creator: byId.get(creatorId) ?? null,
        };
      }),
    };
  }

  async getShortlists() {
    const rows = await sql<Row>`SELECT id FROM shortlist ORDER BY updated_at DESC, created_at DESC`.execute(this.db);
    const items = [];
    for (const row of rows.rows) {
      const item = await this.loadShortlistById(str(row.id));
      if (item) items.push(item);
    }
    return { items };
  }

  async createShortlist(input: { name: string; description?: string; niche?: string }, actorId: string) {
    const name = input.name.trim();
    if (!name) throw badRequest('Tên danh sách là bắt buộc');
    const inserted = await sql<Row>`
      INSERT INTO shortlist (name, description, niche, created_by)
      VALUES (${name}, ${(input.description ?? '').trim()}, ${(input.niche ?? 'General').trim() || 'General'}, ${actorId}::uuid)
      RETURNING id
    `.execute(this.db);
    const id = str(inserted.rows[0]?.id);
    const created = await this.loadShortlistById(id);
    return created ?? undefined;
  }

  async deleteShortlist(id: string) {
    const result = await sql<Row>`DELETE FROM shortlist WHERE id = ${id}::uuid RETURNING id`.execute(this.db);
    return { deleted: result.rows.length > 0 };
  }

  async addCreatorToShortlist(shortlistId: string, creatorId: string, note = '') {
    const { byId } = await this.loadSummaries();
    if (!byId.has(creatorId)) return null;
    const listRows = await sql<Row>`SELECT id FROM shortlist WHERE id = ${shortlistId}::uuid`.execute(this.db);
    if (listRows.rows.length === 0) return null;
    await sql<Row>`
      INSERT INTO shortlist_entry (shortlist_id, kol_id, note, added_at)
      VALUES (${shortlistId}::uuid, ${creatorId}::uuid, ${note.trim()}, now())
      ON CONFLICT (shortlist_id, kol_id) DO UPDATE SET note = EXCLUDED.note
    `.execute(this.db);
    await sql`UPDATE shortlist SET updated_at = now() WHERE id = ${shortlistId}::uuid`.execute(this.db);
    await sql`UPDATE kol SET shortlisted_at = coalesce(shortlisted_at, now()) WHERE id = ${creatorId}::uuid`.execute(this.db);
    return this.loadShortlistById(shortlistId);
  }

  async updateShortlistEntryNote(shortlistId: string, creatorId: string, note: string) {
    const result = await sql<Row>`
      UPDATE shortlist_entry SET note = ${note.trim()}
      WHERE shortlist_id = ${shortlistId}::uuid AND kol_id = ${creatorId}::uuid
      RETURNING shortlist_id
    `.execute(this.db);
    if (result.rows.length === 0) return null;
    await sql`UPDATE shortlist SET updated_at = now() WHERE id = ${shortlistId}::uuid`.execute(this.db);
    return this.loadShortlistById(shortlistId);
  }

  async removeCreatorFromShortlist(shortlistId: string, creatorId: string) {
    const listRows = await sql<Row>`SELECT id FROM shortlist WHERE id = ${shortlistId}::uuid`.execute(this.db);
    if (listRows.rows.length === 0) return null;
    await sql`
      DELETE FROM shortlist_entry WHERE shortlist_id = ${shortlistId}::uuid AND kol_id = ${creatorId}::uuid
    `.execute(this.db);
    await sql`UPDATE shortlist SET updated_at = now() WHERE id = ${shortlistId}::uuid`.execute(this.db);
    return this.loadShortlistById(shortlistId);
  }

  /* ------------------------------------------------------------------ */
  /* Campaigns                                                           */
  /* ------------------------------------------------------------------ */

  private mapCampaignStatus(status: string): Campaign['status'] {
    if (status === 'draft' || status === 'planning') return 'planning';
    if (status === 'active') return 'active';
    return 'completed';
  }

  private mapCampaignRow(row: Row, creatorItems: Array<{
    creatorId: string;
    status: CampaignCreatorStatus;
    deliverableType?: CampaignDeliverableType;
    notes: string;
    estimatedFeeUsd: number | null;
    addedAt: string;
    creator: CreatorComputedSummary | null;
  }>): Campaign & { creators: typeof creatorItems } {
    return {
      id: str(row.id),
      name: str(row.name),
      objective: str(row.objective),
      targetCategory: str(row.target_category, 'All Categories') || 'All Categories',
      status: this.mapCampaignStatus(str(row.status)),
      createdAt: iso(row.created_at),
      updatedAt: iso(row.updated_at),
      creators: creatorItems,
    };
  }

  private async loadCampaignById(id: string) {
    const campaignRows = await sql<Row>`SELECT * FROM campaign WHERE id = ${id}::uuid`.execute(this.db);
    const row = campaignRows.rows[0];
    if (!row) return null;
    const memberRows = await sql<Row>`
      SELECT campaign_id, kol_id, status, deliverable_type, notes, estimated_fee_usd, added_at
      FROM campaign_creator WHERE campaign_id = ${id}::uuid ORDER BY added_at ASC
    `.execute(this.db);
    const { byId } = await this.loadSummaries();
    return this.mapCampaignRow(
      row,
      memberRows.rows.map((member) => {
        const creatorId = str(member.kol_id);
        return {
          creatorId,
          status: (str(member.status, 'shortlisted') as CampaignCreatorStatus) || 'shortlisted',
          deliverableType: member.deliverable_type
            ? (str(member.deliverable_type) as CampaignDeliverableType)
            : undefined,
          notes: str(member.notes),
          estimatedFeeUsd: n(member.estimated_fee_usd),
          addedAt: iso(member.added_at),
          creator: byId.get(creatorId) ?? null,
        };
      }),
    );
  }

  async getCampaigns() {
    const rows = await sql<Row>`SELECT id FROM campaign ORDER BY created_at DESC`.execute(this.db);
    const items = [];
    for (const row of rows.rows) {
      const item = await this.loadCampaignById(str(row.id));
      if (item) items.push(item);
    }
    return { items };
  }

  async createCampaign(
    input: { name: string; objective: string; targetCategory?: string },
    actorId: string,
  ) {
    const name = input.name.trim();
    const objective = (input.objective ?? '').trim();
    if (!name || !objective) throw badRequest('Tên chiến dịch và mục tiêu là bắt buộc');
    const inserted = await sql<Row>`
      INSERT INTO campaign (name, objective, target_category, status, created_by)
      VALUES (${name}, ${objective}, ${(input.targetCategory ?? 'All Categories').trim() || 'All Categories'}, 'draft', ${actorId}::uuid)
      RETURNING id
    `.execute(this.db);
    const id = str(inserted.rows[0]?.id);
    return this.loadCampaignById(id);
  }

  async updateCampaignStatus(id: string, status: Campaign['status']) {
    if (!['planning', 'active', 'completed'].includes(status)) {
      throw badRequest('Trạng thái chiến dịch không hợp lệ');
    }
    const dbStatus = status === 'planning' ? 'draft' : status;
    const result = await sql<Row>`
      UPDATE campaign SET status = ${dbStatus}, updated_at = now()
      WHERE id = ${id}::uuid RETURNING id
    `.execute(this.db);
    if (result.rows.length === 0) throw notFound('Không tìm thấy chiến dịch', { id });
    return this.loadCampaignById(id);
  }

  async upsertCampaignCreator(
    campaignId: string,
    input: {
      creatorId: string;
      status?: CampaignCreatorStatus;
      deliverableType?: CampaignDeliverableType;
      notes?: string;
      estimatedFeeUsd?: number | null;
    },
  ) {
    if (!/^[0-9a-f-]{36}$/i.test(input.creatorId)) {
      throw badRequest('creatorId không hợp lệ');
    }
    const campaignRows = await sql<Row>`SELECT id FROM campaign WHERE id = ${campaignId}::uuid`.execute(this.db);
    if (campaignRows.rows.length === 0) throw notFound('Không tìm thấy chiến dịch', { id: campaignId });
    const summary = await this.getSummaryOrThrow(input.creatorId);

    const existing = await sql<Row>`
      SELECT * FROM campaign_creator WHERE campaign_id = ${campaignId}::uuid AND kol_id = ${input.creatorId}::uuid
    `.execute(this.db);

    if (existing.rows.length > 0) {
      const cur = existing.rows[0];
      const nextStatus = input.status ?? str(cur.status, 'shortlisted');
      const nextDeliverable = input.deliverableType ?? (cur.deliverable_type ? str(cur.deliverable_type) : null);
      const nextNotes = input.notes !== undefined ? input.notes.trim() : str(cur.notes);
      const nextFee = input.estimatedFeeUsd !== undefined ? input.estimatedFeeUsd : n(cur.estimated_fee_usd);
      await sql`
        UPDATE campaign_creator
        SET status = ${nextStatus}, deliverable_type = ${nextDeliverable},
            notes = ${nextNotes}, estimated_fee_usd = ${nextFee}
        WHERE campaign_id = ${campaignId}::uuid AND kol_id = ${input.creatorId}::uuid
      `.execute(this.db);
    } else {
      const defaultDeliverable: CampaignDeliverableType =
        summary.computed.collaborationFormat === 'live_commerce'
          ? 'live_commerce'
          : summary.computed.tier === 'nano'
            ? 'seeding_koc'
            : 'video_ads';
      const fee =
        input.estimatedFeeUsd !== undefined
          ? input.estimatedFeeUsd
          : summary.commerce.referenceBookingRateUsd?.amount ?? null;
      await sql`
        INSERT INTO campaign_creator (campaign_id, kol_id, status, deliverable_type, notes, estimated_fee_usd, added_at)
        VALUES (
          ${campaignId}::uuid, ${input.creatorId}::uuid,
          ${input.status ?? 'shortlisted'}, ${input.deliverableType ?? defaultDeliverable},
          ${(input.notes ?? '').trim()}, ${fee}, now()
        )
      `.execute(this.db);
    }
    await sql`UPDATE campaign SET updated_at = now() WHERE id = ${campaignId}::uuid`.execute(this.db);
    return this.loadCampaignById(campaignId);
  }

  async removeCampaignCreator(campaignId: string, creatorId: string) {
    const campaignRows = await sql<Row>`SELECT id FROM campaign WHERE id = ${campaignId}::uuid`.execute(this.db);
    if (campaignRows.rows.length === 0) throw notFound('Không tìm thấy chiến dịch', { id: campaignId });
    await sql`
      DELETE FROM campaign_creator WHERE campaign_id = ${campaignId}::uuid AND kol_id = ${creatorId}::uuid
    `.execute(this.db);
    await sql`UPDATE campaign SET updated_at = now() WHERE id = ${campaignId}::uuid`.execute(this.db);
    return this.loadCampaignById(campaignId);
  }

  /* ------------------------------------------------------------------ */
  /* Data management & capability audit                                  */
  /* ------------------------------------------------------------------ */

  async getCapabilities(): Promise<{ capabilities: CapabilityAuditItem[]; overview: OverviewResponse }> {
    const { items } = await this.loadSummaries(true);
    const overview = await this.getOverview();
    const total = Math.max(1, items.length);
    const commerceCount = items.filter((c) => c.commerce.availability === 'available').length;
    const demoCount = items.filter((c) => c.audience.availability === 'available').length;
    const bookingCount = items.filter((c) => c.commerce.referenceBookingRateUsd !== null).length;
    const historyCount = items.filter((c) => c.computed.snapshotCount >= 2).length;
    const realCount = items.filter((c) => c.provenance.sourcePlatform === 'tiktok').length;
    const videoCount = items.filter((c) => c.computed.collectedVideoCount > 0).length;
    const pct = (count: number) => Math.round((count / total) * 100);

    const capabilities: CapabilityAuditItem[] = [
      {
        feature: 'Hồ sơ & danh mục khám phá nhà sáng tạo',
        status: 'available',
        coveragePct: 100,
        backingSource: 'dtk archived_authors + hồ sơ nhập tay/mẫu',
        notes: 'dtk crawl được uid, handle, nickname, bio, avatar, verified, follower, following, số bài và tổng lượt thích.',
      },
      {
        feature: 'Phân tích hiệu suất video & tương tác',
        status: videoCount === total ? 'available' : 'partial',
        coveragePct: pct(videoCount),
        backingSource: 'dtk archived_contents + content_snapshots (views/likes/comments/shares/saves)',
        notes: 'ER video, ER trung bình/trung vị và ER tổng hợp được tính từ dữ liệu thật; thiếu chỉ số nào sẽ trả null thay vì 0.',
      },
      {
        feature: 'Lịch sử tăng trưởng Follower theo mốc thời gian',
        status: historyCount === total ? 'available' : 'partial',
        coveragePct: pct(historyCount),
        backingSource: 'kol_snapshot_daily (lịch sử crawl dtk + dữ liệu mẫu 6 tháng)',
        notes: 'Kênh có dưới 2 bản ghi sẽ báo "Chưa đủ lịch sử" thay vì hiển thị tăng trưởng 0%.',
      },
      {
        feature: 'Dữ liệu crawl thật từ dtk (profile + video + snapshots)',
        status: realCount > 0 ? 'available' : 'requires_collection',
        coveragePct: pct(realCount),
        backingSource: 'dtk archived_authors / archived_contents / content_snapshots',
        notes: `${realCount} kênh có nguồn Tiktok thật từ dtk; phần còn lại là bộ dữ liệu mẫu beauty phục vụ demo.`,
      },
      {
        feature: 'Thương mại TikTok Shop (GMV, GPM, Lượt bán)',
        status: commerceCount > 0 ? 'partial' : 'requires_collection',
        coveragePct: pct(commerceCount),
        backingSource: 'Fixture thương mại nhập tay (dtk KHÔNG crawl được GMV/GPM/Shop)',
        notes: 'Chỉ kênh có dữ liệu thương mại nhập tay mới hiển thị GMV; kênh chỉ crawl từ dtk sẽ hiển thị "Chưa thu thập", không suy đoán.',
      },
      {
        feature: 'Nhân khẩu học khán giả (Độ tuổi & Giới tính)',
        status: demoCount > 0 ? 'partial' : 'requires_collection',
        coveragePct: pct(demoCount),
        backingSource: 'Fixture nhân khẩu học nhập tay (dtk KHÔNG crawl được)',
        notes: 'TikTok không trả demographics qua web công khai; chỉ hiển thị khi có nguồn ủy quyền/nhập tay.',
      },
      {
        feature: 'Bảng giá booking tham khảo',
        status: bookingCount > 0 ? 'partial' : 'requires_collection',
        coveragePct: pct(bookingCount),
        backingSource: 'Báo giá xác thực nhập tay (MCN/brand)',
        notes: 'Chỉ hiển thị khi có nguồn xác thực rõ ràng; không tự ước lượng bằng thuật toán.',
      },
      {
        feature: 'Sản phẩm / cửa hàng / hoa hồng TikTok Shop',
        status: 'partial',
        coveragePct: pct(items.filter((c) => c.computed.promotedProductCount > 0).length),
        backingSource: 'Fixture sản phẩm/cửa hàng nhập tay (dtk KHÔNG crawl được catalogue Shop)',
        notes: 'Danh mục sản phẩm & cửa hàng là dữ liệu mẫu; không lấy được từ TikTok web công khai.',
      },
      {
        feature: 'Thanh toán & ký hợp đồng booking tự động',
        status: 'unsupported',
        coveragePct: null,
        backingSource: 'Chưa tích hợp trong hệ thống thu thập',
        notes: 'Khu vực Chiến dịch phục vụ lập kế hoạch & theo dõi tiến độ; chưa hỗ trợ thanh toán trực tuyến.',
      },
    ];

    return { capabilities, overview };
  }

  async recordSnapshot(creatorId: string, followers: number, totalLikes: number) {
    const summary = await this.getSummaryOrThrow(creatorId);
    const day = localDay(new Date(), env.REPORT_TIMEZONE);
    const now = new Date();
    await sql`
      INSERT INTO kol_snapshot_daily (kol_id, day, followers, following, total_likes, video_count, source_ts)
      VALUES (
        ${creatorId}::uuid, ${day}::date, ${Math.round(followers)}, ${summary.following},
        ${Math.round(totalLikes)}, ${summary.videoCount}, ${now}
      )
      ON CONFLICT (kol_id, day) DO UPDATE SET
        followers = EXCLUDED.followers,
        total_likes = EXCLUDED.total_likes,
        source_ts = EXCLUDED.source_ts
    `.execute(this.db);
    await sql`UPDATE kol SET last_seen_at = now(), updated_at = now() WHERE id = ${creatorId}::uuid`.execute(this.db);
    this.invalidateSummaries();
    return {
      id: `${creatorId}-${day}`,
      creatorId,
      capturedAt: now.toISOString(),
      followers: Math.round(followers),
      following: summary.following,
      totalLikes: Math.round(totalLikes),
      videoCount: summary.videoCount,
      avgViews30d: null,
    };
  }

  async ingestCreator(
    input: {
      username: string;
      displayName: string;
      mainCategory: string;
      country?: string;
      followers: number;
      totalLikes: number;
      bio?: string;
      hashtags?: string[];
    },
    actorId: string,
  ) {
    const username = input.username.trim().replace(/^@/, '').toLowerCase();
    if (!username) throw badRequest('Username là bắt buộc');
    const existing = await sql<Row>`
      SELECT id FROM kol WHERE lower(unique_id) = ${username} AND platform = 'tiktok' LIMIT 1
    `.execute(this.db);
    if (existing.rows.length > 0) {
      throw conflict('Nhà sáng tạo đã tồn tại', { id: str(existing.rows[0].id), username });
    }
    const now = new Date();
    const hashtags = (input.hashtags ?? [])
      .map((tag) => tag.trim().replace(/^#/, ''))
      .filter(Boolean);
    const inserted = await sql<Row>`
      INSERT INTO kol (
        platform, sec_uid, author_uid, unique_id, nickname, bio, avatar_url, web_url, verified,
        region, niche, tier, status, rate_quote, currency, sync_enabled, first_seen_at, last_seen_at,
        language, mcn_agency, contact_email, hashtags, secondary_categories, source_platform, source_id,
        data_status, created_by
      )
      VALUES (
        'tiktok', ${`manual_${username}_${Date.now()}`}, null, ${username},
        ${input.displayName.trim()}, ${(input.bio ?? '').trim()}, null,
        ${`https://www.tiktok.com/@${username}`}, false,
        ${(input.country ?? 'VN').trim().toUpperCase() || 'VN'}, ${input.mainCategory || 'Lifestyle'},
        ${classifyCreatorTier(Math.max(0, Math.round(input.followers)))}, 'active', null, 'VND', false,
        ${now}, ${now}, 'vi', null, null, ${hashtags}, '{}',
        'manual_import', ${username}, 'partial', ${actorId}::uuid
      )
      RETURNING id
    `.execute(this.db);
    const id = str(inserted.rows[0]?.id);
    await sql`
      INSERT INTO kol_snapshot_daily (kol_id, day, followers, following, total_likes, video_count, source_ts)
      VALUES (
        ${id}::uuid, ${localDay(now, env.REPORT_TIMEZONE)}::date,
        ${Math.max(0, Math.round(input.followers))}, 0, ${Math.max(0, Math.round(input.totalLikes))}, 0, ${now}
      )
    `.execute(this.db);
    this.invalidateSummaries();
    return this.getSummaryOrThrow(id);
  }

  /* ------------------------------------------------------------------ */
  /* Grounded local assistant                                            */
  /* ------------------------------------------------------------------ */

  async queryAssistant(question: string, history: Array<{ role: string; content: string }>) {
    const { items } = await this.loadSummaries();
    const products = (await this.getAnalyticsProducts({})).products;
    const q = question.toLowerCase();

    const mentioned = new Set<string>();
    const handleRegex = /@([a-z0-9._]+)/gi;
    let match: RegExpExecArray | null;
    while ((match = handleRegex.exec(question)) !== null) {
      mentioned.add(match[1].toLowerCase());
    }
    const matchedCreators = items.filter(
      (c) =>
        mentioned.has(c.username.toLowerCase()) ||
        (c.displayName.length >= 3 && q.includes(c.displayName.toLowerCase())),
    );

    const lines: string[] = [];
    const tierName = (tier: CreatorTier) => TIER_LABELS_VI[tier];
    const describe = (c: CreatorComputedSummary) => {
      const gmv =
        c.commerce.gmv30dUsd !== null ? formatVnd(c.commerce.gmv30dUsd) : 'Chưa thu thập';
      const booking = c.commerce.referenceBookingRateUsd
        ? formatVnd(c.commerce.referenceBookingRateUsd.amount)
        : 'Chưa có';
      const growth =
        c.computed.followerGrowthRate30d !== null
          ? formatPercent(c.computed.followerGrowthRate30d, true)
          : 'Chưa đủ lịch sử';
      return `- @${c.username} (${c.displayName}) — ${tierName(c.computed.tier)} · ${c.mainCategory} · ${formatCompactNumber(c.followers)} follower · ER tổng hợp ${formatPercent(c.computed.aggregateEr)} · view TB ${formatCompactNumber(c.computed.averageViews)} · tăng trưởng 30d ${growth} · GMV 30d ${gmv} · giá booking ${booking} · ${c.computed.collectedVideoCount} video · nguồn ${c.provenance.sourcePlatform}`;
    };

    if (matchedCreators.length > 0) {
      lines.push(`Phân tích ${matchedCreators.length} nhà sáng tạo được nhắc đến trong câu hỏi:`);
      for (const creator of matchedCreators.slice(0, 4)) lines.push(describe(creator));
      if (matchedCreators.length > 1) {
        const withEr = matchedCreators.filter((c) => c.computed.aggregateEr !== null);
        if (withEr.length > 0) {
          const bestEr = [...withEr].sort(
            (a, b) => (b.computed.aggregateEr ?? 0) - (a.computed.aggregateEr ?? 0),
          )[0];
          const highestFollowers = [...matchedCreators].sort((a, b) => b.followers - a.followers)[0];
          lines.push(
            `So sánh nhanh: @${highestFollowers.username} dẫn đầu về quy mô follower; @${bestEr.username} có ER tổng hợp cao nhất (${formatPercent(bestEr.computed.aggregateEr)}).`,
          );
        }
      }
      lines.push(
        'Lưu ý minh bạch: các chỉ số GMV/GPM/booking/nhân khẩu học chỉ có ở kênh được nhập dữ liệu thương mại; kênh chỉ crawl từ dtk sẽ hiển thị "Chưa thu thập".',
      );
    } else if (/(gmv|doanh thu|bán hàng|live|shop|gpm|booking|giá)/.test(q)) {
      const commerce = items
        .filter((c) => c.commerce.gmv30dUsd !== null)
        .sort((a, b) => (b.commerce.gmv30dUsd ?? 0) - (a.commerce.gmv30dUsd ?? 0));
      lines.push('Top nhà sáng tạo theo GMV 30 ngày (chỉ tính các kênh có dữ liệu thương mại):');
      for (const c of commerce.slice(0, 6)) lines.push(describe(c));
      if (/(live)/.test(q)) {
        const live = commerce.filter((c) => c.computed.liveReady).slice(0, 5);
        lines.push('', 'Nhóm sẵn sàng LIVE bán hàng:');
        for (const c of live) lines.push(describe(c));
      }
      lines.push(
        '',
        'Nguồn dữ liệu: GMV/GPM/giá booking là fixture thương mại nhập tay (dtk không crawl được các trường này từ TikTok web công khai).',
      );
    } else if (/(er|tương tác|engagement|view)/.test(q)) {
      const ranked = items
        .filter((c) => c.computed.aggregateEr !== null)
        .sort((a, b) => (b.computed.aggregateEr ?? 0) - (a.computed.aggregateEr ?? 0));
      lines.push('Top nhà sáng tạo theo ER tổng hợp (tổng tương tác / tổng lượt xem của video đã thu thập):');
      for (const c of ranked.slice(0, 6)) lines.push(describe(c));
    } else if (/(follower|tăng trưởng|growth|phát triển)/.test(q)) {
      const ranked = items
        .filter((c) => c.computed.followerGrowthRate30d !== null)
        .sort(
          (a, b) =>
            (b.computed.followerGrowthRate30d ?? -999) - (a.computed.followerGrowthRate30d ?? -999),
        );
      lines.push('Top nhà sáng tạo tăng trưởng follower 30 ngày nhanh nhất:');
      for (const c of ranked.slice(0, 6)) lines.push(describe(c));
    } else if (/(sản phẩm|product|hoa hồng|thương hiệu|brand|cửa hàng|store)/.test(q)) {
      lines.push('Top sản phẩm theo sản lượng bán 30 ngày (dữ liệu mẫu thương mại):');
      for (const p of products.slice(0, 8)) {
        lines.push(
          `- ${p.name} (${p.brandName}) — ${formatVnd(p.priceUsd)} · bán 30d ${formatCompactNumber(p.salesVolume30d)} · hoa hồng ${p.commissionRatePct ?? 0}% · ${p.storeName} · ${p.videoCount} video · ${p.associatedCreators.length} nhà sáng tạo`,
        );
      }
      lines.push('Danh mục sản phẩm/cửa hàng là dữ liệu mẫu nhập tay; dtk không crawl được TikTok Shop catalogue.');
    } else if (/(seeding|koc|nano|micro|kế hoạch|đa tầng|chiến dịch)/.test(q)) {
      const kocs = items
        .filter((c) => ['nano', 'micro', 'mid'].includes(c.computed.tier))
        .sort((a, b) => (b.computed.aggregateEr ?? 0) - (a.computed.aggregateEr ?? 0));
      lines.push('Gợi ý đội hình KOC seeding từ dữ liệu hiện có (ưu tiên ER cao, tier Nano/Micro/Mid):');
      for (const c of kocs.slice(0, 6)) lines.push(describe(c));
      const byTier = TIER_ORDER.map((tier) => {
        const count = items.filter((c) => c.computed.tier === tier).length;
        return `${TIER_LABELS_VI[tier]}: ${count}`;
      });
      lines.push('', `Phân bổ hiện tại theo cấp độ — ${byTier.join(' · ')}.`);
    } else {
      const overview = await this.getOverview();
      const topFollowers = [...items].sort((a, b) => b.followers - a.followers).slice(0, 3);
      const topEr = items
        .filter((c) => c.computed.aggregateEr !== null)
        .sort((a, b) => (b.computed.aggregateEr ?? 0) - (a.computed.aggregateEr ?? 0))
        .slice(0, 3);
      lines.push(
        `Tổng quan tập dữ liệu: ${overview.totals.creators} nhà sáng tạo · ${overview.totals.videos} video · ${overview.totals.snapshots} bản ghi lịch sử · ${overview.totals.products} sản phẩm / ${overview.totals.stores} cửa hàng.`,
        `Kênh crawl thật từ dtk: ${items.filter((c) => c.provenance.sourcePlatform === 'tiktok').length}; kênh dữ liệu mẫu/nhập tay: ${items.filter((c) => c.provenance.sourcePlatform !== 'tiktok').length}.`,
        '',
        'Top follower:',
        ...topFollowers.map(describe),
        '',
        'Top ER tổng hợp:',
        ...topEr.map(describe),
        '',
        'Bạn có thể hỏi cụ thể hơn: so sánh các @username, top GMV/LIVE, top ER, tăng trưởng follower, sản phẩm bán chạy hoặc gợi ý đội hình seeding KOC.',
        'Minh bạch dữ liệu: dtk crawl được hồ sơ, video, lượt xem/thích/bình luận/chia sẻ và lịch sử snapshot; không crawl được GMV/GPM Shop, nhân khẩu học, catalogue sản phẩm/cửa hàng hay giá booking (các trường này là dữ liệu mẫu nhập tay hoặc để trống).',
      );
    }

    if (history.length > 0) {
      // No external LLM call — answers stay strictly grounded in collected rows.
    }
    return { answer: lines.join('\n'), model: 'creatorpulse-local-analyst' };
  }
}
