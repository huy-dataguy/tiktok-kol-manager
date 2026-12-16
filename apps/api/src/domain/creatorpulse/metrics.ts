import type {
  CollaborationFormat,
  CreatorComputedSummary,
  CreatorProfileSnapshot,
  CreatorRecord,
  CreatorTier,
  ProductRecord,
  SimilarCreatorMatch,
  VideoRecord,
} from './types';
const CATEGORY_LABELS_VI: Record<string, string> = {
  'Beauty & Skincare': 'Làm đẹp & Chăm sóc da',
  'Tech & Gadgets': 'Công nghệ & Phụ kiện',
  'Fashion & Style': 'Thời trang & Phong cách',
  'Fashion & Apparel': 'Thời trang & Phụ kiện',
  'Food & Kitchen': 'Ẩm thực & Bếp núc',
  'Food & Beverage': 'Ẩm thực & Đồ uống',
  'Fitness & Wellness': 'Thể hình & Sức khỏe',
  'Health & Wellness': 'Sức khỏe & Thể hình',
  'Home & Living': 'Nhà cửa & Đời sống',
  'Home & Kitchen': 'Nhà cửa & Đời sống',
  'Mom & Baby': 'Mẹ & Bé',
  'Lifestyle': 'Đời sống',
  'General': 'Tổng hợp',
};
function translateCategory(category: string | null | undefined): string {
  if (!category) return 'Chưa phân loại';
  return CATEGORY_LABELS_VI[category] ?? category;
}

/**
 * Central Metric Definitions
 *
 * Every metric explicitly distinguishes null (missing / unavailable / division-by-zero)
 * from 0 (actual observed zero). Never fabricate missing values.
 */

export interface MetricDefinitionDoc {
  id: string;
  name: string;
  sourceType: 'source_provided' | 'calculated';
  formula: string;
  unit: string;
  missingBehavior: string;
}

export const METRIC_DEFINITIONS: Record<string, MetricDefinitionDoc> = {
  video_er: {
    id: 'video_er',
    name: 'Tỷ lệ tương tác Video (Video ER)',
    sourceType: 'calculated',
    formula: '(Lượt thích + Bình luận + Chia sẻ) / Lượt xem × 100',
    unit: '%',
    missingBehavior: 'Trả về rỗng (null) khi thiếu lượt xem, lượt xem ≤ 0 hoặc thiếu dữ liệu tương tác.',
  },
  average_video_er: {
    id: 'average_video_er',
    name: 'ER trung bình mỗi video',
    sourceType: 'calculated',
    formula: 'Trung bình cộng ER của từng video đã thu thập có đủ lượt xem và tương tác',
    unit: '%',
    missingBehavior: 'Trả về rỗng nếu không có video nào đủ dữ liệu để tính ER.',
  },
  median_video_er: {
    id: 'median_video_er',
    name: 'ER trung vị mỗi video',
    sourceType: 'calculated',
    formula: 'Giá trị ở giữa khi sắp xếp ER các video (ít bị nhiễu bởi một video viral đột biến)',
    unit: '%',
    missingBehavior: 'Trả về rỗng nếu không có video nào đủ dữ liệu để tính ER.',
  },
  aggregate_er: {
    id: 'aggregate_er',
    name: 'Tỷ lệ tương tác tổng hợp (ER tổng hợp)',
    sourceType: 'calculated',
    formula: 'Tổng (Lượt thích + Bình luận + Chia sẻ) / Tổng lượt xem × 100 trên các video hợp lệ',
    unit: '%',
    missingBehavior: 'Trả về rỗng khi tổng lượt xem của các video hợp lệ ≤ 0.',
  },
  average_views: {
    id: 'average_views',
    name: 'Lượt xem trung bình',
    sourceType: 'calculated',
    formula: 'Tổng lượt xem / Số video đã ghi nhận lượt xem',
    unit: 'lượt xem',
    missingBehavior: 'Trả về rỗng khi chưa có video nào ghi nhận lượt xem.',
  },
  median_views: {
    id: 'median_views',
    name: 'Lượt xem trung vị',
    sourceType: 'calculated',
    formula: 'Giá trị ở giữa của phân phối lượt xem video (phản ánh mức view ổn định)',
    unit: 'lượt xem',
    missingBehavior: 'Trả về rỗng khi chưa có video nào ghi nhận lượt xem.',
  },
  follower_growth: {
    id: 'follower_growth',
    name: 'Tăng trưởng Follower (theo kỳ)',
    sourceType: 'calculated',
    formula: 'Follower bản ghi mới nhất − Follower bản ghi sớm nhất trong kỳ',
    unit: 'follower',
    missingBehavior: 'Trả về rỗng khi có ít hơn 2 bản ghi lịch sử.',
  },
  follower_growth_rate: {
    id: 'follower_growth_rate',
    name: 'Tốc độ tăng trưởng Follower',
    sourceType: 'calculated',
    formula: '(Follower mới nhất − Follower sớm nhất) / Follower sớm nhất × 100',
    unit: '%',
    missingBehavior: 'Trả về rỗng khi có ít hơn 2 bản ghi hoặc follower ban đầu ≤ 0.',
  },
  gmv_30d: {
    id: 'gmv_30d',
    name: 'GMV 30 ngày',
    sourceType: 'source_provided',
    formula: 'Tổng doanh thu trực tiếp từ dữ liệu TikTok Shop (không bao giờ suy đoán từ lượt xem hay lượt thích)',
    unit: 'USD',
    missingBehavior: 'Hiển thị "Chưa thu thập" khi nhà sáng tạo chưa có dữ liệu thương mại.',
  },
  gpm: {
    id: 'gpm',
    name: 'GPM (Doanh thu trên mỗi 1.000 lượt xem)',
    sourceType: 'source_provided',
    formula: 'GMV từ dữ liệu thương mại trên mỗi 1.000 lượt hiển thị video/LIVE',
    unit: 'VNĐ / 1k lượt xem',
    missingBehavior: 'Hiển thị "Chưa khả dụng" khi chưa có dữ liệu kết nối thương mại.',
  },
  creator_tier: {
    id: 'creator_tier',
    name: 'Phân hạng KOL/KOC (Level)',
    sourceType: 'calculated',
    formula: 'Mega KOL (≥1M) · Macro KOL (500K–1M) · Mid-Tier (200K–500K) · Micro KOC (50K–200K) · Nano KOC (<50K)',
    unit: 'cấp độ',
    missingBehavior: 'Luôn xác định trực tiếp từ số follower ghi nhận mới nhất.',
  },
  cpm_reference: {
    id: 'cpm_reference',
    name: 'CPM tham khảo (Chi phí / 1.000 lượt xem)',
    sourceType: 'calculated',
    formula: 'Giá booking tham khảo xác thực / Lượt xem trung bình × 1.000',
    unit: 'VNĐ / 1k lượt xem',
    missingBehavior: 'Trả về rỗng nếu thiếu báo giá xác thực hoặc lượt xem trung bình ≤ 0.',
  },
};

export const USD_TO_VND = 25_000;

/**
 * Deterministic KOL/KOC tier classification for Vietnamese TikTok campaigns.
 */
export function classifyCreatorTier(followers: number): CreatorTier {
  if (followers >= 1_000_000) return 'mega';
  if (followers >= 500_000) return 'macro';
  if (followers >= 200_000) return 'mid';
  if (followers >= 50_000) return 'micro';
  return 'nano';
}

/**
 * Determines whether a creator has verified LIVE selling performance.
 */
export function isLiveCommerceReady(creator: CreatorRecord): boolean {
  if (creator.commerce.availability !== 'available') return false;
  if (creator.commerce.primaryRevenueSource === 'live' || creator.commerce.primaryRevenueSource === 'mixed') {
    return true;
  }
  if (creator.commerce.liveGpmUsd !== null && creator.commerce.liveGpmUsd > 0) {
    return true;
  }
  if (creator.commerce.salesChannelSplit && creator.commerce.salesChannelSplit.livePct >= 25) {
    return true;
  }
  return false;
}

/**
 * Derives primary enterprise collaboration role strictly from observed commerce signals.
 */
export function deriveCollaborationFormat(creator: CreatorRecord): CollaborationFormat {
  if (creator.commerce.availability !== 'available' || creator.commerce.gmv30dUsd === null) {
    return 'brand_seeding';
  }
  const src = creator.commerce.primaryRevenueSource;
  const livePct = creator.commerce.salesChannelSplit?.livePct ?? 0;
  if (src === 'live' || livePct >= 45) return 'live_commerce';
  if (src === 'mixed' || (livePct >= 25 && livePct < 45)) return 'multi_channel';
  return 'video_ads';
}

/**
 * Reference Cost Per 1,000 Views (CPM) strictly from verified booking rate and observed average views.
 */
export function calculateEstimatedCpm(
  bookingRateUsd: number | null | undefined,
  averageViews: number | null | undefined
): number | null {
  if (
    bookingRateUsd === null ||
    bookingRateUsd === undefined ||
    averageViews === null ||
    averageViews === undefined ||
    bookingRateUsd <= 0 ||
    averageViews <= 0
  ) {
    return null;
  }
  return roundTo((bookingRateUsd / averageViews) * 1000, 2);
}

export function roundTo(value: number, decimals = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

export function calculateMedian(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid];
  }
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

export function calculateMean(values: number[]): number | null {
  if (values.length === 0) return null;
  const total = values.reduce((acc, v) => acc + v, 0);
  return total / values.length;
}

/**
 * Video ER = (Likes + Comments + Shares) / Views * 100
 * Returns null if any required input is null/undefined or Views <= 0.
 */
export function calculateVideoEngagementRate(video: {
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
}): number | null {
  if (
    video.views === null ||
    video.likes === null ||
    video.comments === null ||
    video.shares === null ||
    video.views <= 0
  ) {
    return null;
  }
  const interactions = video.likes + video.comments + video.shares;
  return roundTo((interactions / video.views) * 100, 2);
}

/**
 * Average Video ER: mean of individual valid video ERs
 */
export function calculateAverageVideoER(videos: VideoRecord[]): number | null {
  const ers = videos
    .map((v) => calculateVideoEngagementRate(v))
    .filter((er): er is number => er !== null);
  const mean = calculateMean(ers);
  return mean === null ? null : roundTo(mean, 2);
}

/**
 * Median Video ER: median of individual valid video ERs
 */
export function calculateMedianVideoER(videos: VideoRecord[]): number | null {
  const ers = videos
    .map((v) => calculateVideoEngagementRate(v))
    .filter((er): er is number => er !== null);
  const median = calculateMedian(ers);
  return median === null ? null : roundTo(median, 2);
}

/**
 * Aggregate ER: sum(likes + comments + shares) / sum(views) * 100
 */
export function calculateAggregateER(videos: VideoRecord[]): number | null {
  let totalViews = 0;
  let totalInteractions = 0;
  let validCount = 0;

  for (const v of videos) {
    if (
      v.views !== null &&
      v.likes !== null &&
      v.comments !== null &&
      v.shares !== null &&
      v.views > 0
    ) {
      totalViews += v.views;
      totalInteractions += v.likes + v.comments + v.shares;
      validCount += 1;
    }
  }

  if (validCount === 0 || totalViews <= 0) return null;
  return roundTo((totalInteractions / totalViews) * 100, 2);
}

export function calculateFollowerGrowth(
  snapshots: CreatorProfileSnapshot[]
): { absolute: number | null; ratePct: number | null } {
  if (snapshots.length < 2) {
    return { absolute: null, ratePct: null };
  }
  const sorted = [...snapshots].sort(
    (a, b) => new Date(a.capturedAt).getTime() - new Date(b.capturedAt).getTime()
  );
  const earliest = sorted[0];
  const latest = sorted[sorted.length - 1];
  const absolute = latest.followers - earliest.followers;
  if (earliest.followers <= 0) {
    return { absolute, ratePct: null };
  }
  const ratePct = roundTo((absolute / earliest.followers) * 100, 2);
  return { absolute, ratePct };
}

export function calculatePostingFrequencyPerWeek(videos: VideoRecord[]): number | null {
  if (videos.length < 2) return null;
  const timestamps = videos
    .map((v) => new Date(v.publishedAt).getTime())
    .filter((t) => Number.isFinite(t))
    .sort((a, b) => a - b);

  if (timestamps.length < 2) return null;
  const spanDays = (timestamps[timestamps.length - 1] - timestamps[0]) / (1000 * 60 * 60 * 24);
  if (spanDays <= 0) return null;
  const weeks = Math.max(spanDays / 7, 1);
  return roundTo(timestamps.length / weeks, 1);
}

export function computeCreatorSummary(
  creator: CreatorRecord,
  videos: VideoRecord[],
  snapshots: CreatorProfileSnapshot[],
  products: ProductRecord[]
): CreatorComputedSummary {
  const validViews = videos.map((v) => v.views).filter((n): n is number => n !== null);
  const validLikes = videos.map((v) => v.likes).filter((n): n is number => n !== null);
  const validComments = videos.map((v) => v.comments).filter((n): n is number => n !== null);
  const validShares = videos.map((v) => v.shares).filter((n): n is number => n !== null);

  const avgViews = calculateMean(validViews);
  const medianViews = calculateMedian(validViews);
  const avgLikes = calculateMean(validLikes);
  const medianLikes = calculateMedian(validLikes);
  const medianComments = calculateMedian(validComments);
  const medianShares = calculateMedian(validShares);

  const growth = calculateFollowerGrowth(snapshots);
  const creatorProducts = products.filter((p) => p.associatedCreatorIds.includes(creator.id));
  const storeIds = new Set(creatorProducts.map((p) => p.storeId));

  const avgViewsRounded = avgViews === null ? null : Math.round(avgViews);
  const bookingAmount = creator.commerce.referenceBookingRateUsd?.amount ?? null;

  return {
    ...creator,
    computed: {
      tier: classifyCreatorTier(creator.followers),
      collaborationFormat: deriveCollaborationFormat(creator),
      liveReady: isLiveCommerceReady(creator),
      estimatedCpmUsd: calculateEstimatedCpm(bookingAmount, avgViewsRounded),
      collectedVideoCount: videos.length,
      averageViews: avgViewsRounded,
      medianViews: medianViews === null ? null : Math.round(medianViews),
      averageLikes: avgLikes === null ? null : Math.round(avgLikes),
      medianLikes: medianLikes === null ? null : Math.round(medianLikes),
      medianComments: medianComments === null ? null : Math.round(medianComments),
      medianShares: medianShares === null ? null : Math.round(medianShares),
      averageVideoEr: calculateAverageVideoER(videos),
      medianVideoEr: calculateMedianVideoER(videos),
      aggregateEr: calculateAggregateER(videos),
      followerGrowth30d: growth.absolute,
      followerGrowthRate30d: growth.ratePct,
      postingFrequencyPerWeek: calculatePostingFrequencyPerWeek(videos),
      promotedProductCount: creatorProducts.length,
      collaboratingStoreCount: storeIds.size,
      snapshotCount: snapshots.length,
    },
  };
}

/**
 * Transparent, explainable creator similarity calculation based solely on collected data.
 */
export function calculateSimilarCreators(
  target: CreatorComputedSummary,
  candidates: CreatorComputedSummary[],
  limit = 5
): SimilarCreatorMatch[] {
  const targetHashtags = new Set(target.hashtags.map((h) => h.toLowerCase()));
  const targetCats = new Set([target.mainCategory, ...target.secondaryCategories]);

  const scored: SimilarCreatorMatch[] = [];

  for (const candidate of candidates) {
    if (candidate.id === target.id) continue;

    let score = 0;
    const reasons: string[] = [];

    // 1. Category alignment (up to 40 pts)
    if (candidate.mainCategory === target.mainCategory) {
      score += 40;
      reasons.push(`Cùng ngành hàng chính (${translateCategory(candidate.mainCategory)})`);
    } else {
      const candidateCats = [candidate.mainCategory, ...candidate.secondaryCategories];
      const sharedCats = candidateCats.filter((c) => targetCats.has(c));
      if (sharedCats.length > 0) {
        score += 22;
        reasons.push(`Cùng ngách nội dung (${translateCategory(sharedCats[0])})`);
      }
    }

    // 2. Audience size proximity via log10 ratio (up to 25 pts)
    if (target.followers > 0 && candidate.followers > 0) {
      const logDiff = Math.abs(Math.log10(target.followers) - Math.log10(candidate.followers));
      const sizeScore = Math.max(0, Math.round((1 - Math.min(logDiff, 1.5) / 1.5) * 25));
      score += sizeScore;
      if (sizeScore >= 18) {
        reasons.push('Quy mô follower tương đương');
      }
    }

    // 3. Engagement rate proximity (up to 20 pts)
    if (target.computed.aggregateEr !== null && candidate.computed.aggregateEr !== null) {
      const erDiff = Math.abs(target.computed.aggregateEr - candidate.computed.aggregateEr);
      const erScore = Math.max(0, Math.round((1 - Math.min(erDiff, 8) / 8) * 20));
      score += erScore;
      if (erScore >= 14) {
        reasons.push('Mức độ tương tác tương đồng');
      }
    }

    // 4. Hashtag overlap (up to 15 pts)
    const sharedHashtags = candidate.hashtags.filter((h) => targetHashtags.has(h.toLowerCase()));
    if (sharedHashtags.length > 0) {
      const hashScore = Math.min(15, sharedHashtags.length * 6);
      score += hashScore;
      reasons.push(`Dùng chung hashtag (#${sharedHashtags.slice(0, 2).join(', #')})`);
    }

    if (score > 15) {
      scored.push({
        creator: candidate,
        similarityScore: Math.min(100, score),
        source: 'calculated',
        reasons: reasons.length > 0 ? reasons : ['Chỉ số tệp khán giả tương đương'],
      });
    }
  }

  return scored.sort((a, b) => b.similarityScore - a.similarityScore).slice(0, limit);
}

export function formatCompactNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(1)}K`;
  return `${sign}${abs.toLocaleString('en-US')}`;
}

export function formatPercent(value: number | null | undefined, signed = false): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const prefix = signed && value > 0 ? '+' : '';
  return `${prefix}${value.toFixed(2)}%`;
}

export function formatCurrency(value: number | null | undefined, compact = true): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  if (!compact) {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 2,
    }).format(value);
  }
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(1)}K`;
  return `${sign}$${abs.toFixed(2)}`;
}

/**
 * Formats stored USD-base commercial values into natural Vietnamese Dong (VNĐ) for Vietnam enterprise teams.
 */
export function formatVnd(usdValue: number | null | undefined, compact = true): string {
  if (usdValue === null || usdValue === undefined || Number.isNaN(usdValue)) return '—';
  const vnd = Math.round(usdValue * USD_TO_VND);
  const abs = Math.abs(vnd);
  const sign = vnd < 0 ? '-' : '';
  if (!compact) {
    return `${sign}${abs.toLocaleString('vi-VN')} ₫`;
  }
  if (abs >= 1_000_000_000) {
    return `${sign}${(abs / 1_000_000_000).toFixed(2).replace('.', ',')} tỷ ₫`;
  }
  if (abs >= 1_000_000) {
    const millions = abs / 1_000_000;
    const formatted = millions >= 100 ? Math.round(millions).toString() : millions.toFixed(1).replace(/\.0$/, '').replace('.', ',');
    return `${sign}${formatted} tr ₫`;
  }
  if (abs >= 1_000) {
    return `${sign}${Math.round(abs / 1_000).toLocaleString('vi-VN')}K ₫`;
  }
  return `${sign}${abs.toLocaleString('vi-VN')} ₫`;
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  // Prevent CSV formula injection while quoting standard RFC-4180 special chars
  const sanitized = /^[=+\-@]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(sanitized)) {
    return `"${sanitized.replace(/"/g, '""')}"`;
  }
  return sanitized;
}
