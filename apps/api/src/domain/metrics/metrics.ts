export interface VideoMetricInput {
  id: string;
  createdAt: Date | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
}

export interface FollowerPoint {
  day: string;
  followers: number;
}

export interface VideoMetrics {
  er: number | null;
  commentRate: number | null;
  saveRate: number | null;
  shareRate: number | null;
}

export interface KolMetrics {
  medianViews30: number | null;
  meanViews30: number | null;
  erMedian30: number | null;
  commentRate30: number | null;
  saveRate30: number | null;
  consistency30: number | null;
  outlierRatio30: number | null;
  postingFreq28: number;
  growth7d: number | null;
  growth30d: number | null;
  followers: number | null;
  sampleSize: number;
  lowSample: boolean;
}

export interface ScoringWeights {
  er: number;
  medianViews: number;
  growth: number;
  consistency: number;
  cadence: number;
}

export const DEFAULT_WEIGHTS: ScoringWeights = {
  er: 0.35,
  medianViews: 0.25,
  growth: 0.2,
  consistency: 0.1,
  cadence: 0.1,
};

export function safeDiv(numerator: number | null, denominator: number | null): number | null {
  if (numerator === null || denominator === null || denominator <= 0) return null;
  return numerator / denominator;
}

export function median(values: number[]): number | null {
  const clean = values.filter((value) => Number.isFinite(value));
  if (clean.length === 0) return null;
  const sorted = [...clean].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[middle];
  return (sorted[middle - 1] + sorted[middle]) / 2;
}

export function mean(values: number[]): number | null {
  const clean = values.filter((value) => Number.isFinite(value));
  if (clean.length === 0) return null;
  return clean.reduce((sum, value) => sum + value, 0) / clean.length;
}

export function computeVideoMetrics(video: VideoMetricInput): VideoMetrics {
  const er =
    video.views && video.views > 0
      ? ((video.likes ?? 0) + (video.comments ?? 0) + (video.shares ?? 0)) / video.views
      : null;
  return {
    er,
    commentRate: safeDiv(video.comments, video.views),
    saveRate: safeDiv(video.saves, video.views),
    shareRate: safeDiv(video.shares, video.views),
  };
}

function dayString(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function growthFromSeries(
  series: FollowerPoint[],
  days: number,
  now: Date,
  timeZone: string,
): number | null {
  if (series.length < 2) return null;
  const sorted = [...series].sort((a, b) => a.day.localeCompare(b.day));
  const latest = sorted[sorted.length - 1];
  const targetDay = dayString(new Date(now.getTime() - days * 86_400_000), timeZone);
  let past: FollowerPoint | null = null;
  for (const point of sorted) {
    if (point.day <= targetDay) past = point;
  }
  if (!past || past.followers <= 0) return null;
  return (latest.followers - past.followers) / past.followers;
}

export function computeKolMetrics(
  videos: VideoMetricInput[],
  followers: FollowerPoint[],
  now: Date,
  timeZone = 'Asia/Ho_Chi_Minh',
): KolMetrics {
  const recent = [...videos]
    .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0))
    .slice(0, 30);

  const validViews = recent
    .map((video) => video.views)
    .filter((value): value is number => value !== null && value > 0);

  const medianViews30 = median(validViews);
  const meanViews30 = mean(validViews);

  const ers = recent
    .map((video) => computeVideoMetrics(video).er)
    .filter((value): value is number => value !== null);

  const commentRates = recent
    .map((video) => computeVideoMetrics(video).commentRate)
    .filter((value): value is number => value !== null);

  const saveRates = recent
    .map((video) => computeVideoMetrics(video).saveRate)
    .filter((value): value is number => value !== null);

  let consistency30: number | null = null;
  if (medianViews30 !== null && validViews.length > 0) {
    const threshold = medianViews30 * 0.5;
    consistency30 = validViews.filter((value) => value >= threshold).length / validViews.length;
  }

  let outlierRatio30: number | null = null;
  if (medianViews30 !== null && medianViews30 > 0 && validViews.length > 0) {
    outlierRatio30 = Math.max(...validViews) / medianViews30;
  }

  const cutoff = new Date(now.getTime() - 28 * 86_400_000);
  const postedLast28 = recent.filter(
    (video) => video.createdAt !== null && video.createdAt >= cutoff,
  ).length;

  const sortedFollowers = [...followers].sort((a, b) => a.day.localeCompare(b.day));
  const latestFollowers =
    sortedFollowers.length > 0 ? sortedFollowers[sortedFollowers.length - 1].followers : null;

  return {
    medianViews30,
    meanViews30,
    erMedian30: median(ers),
    commentRate30: median(commentRates),
    saveRate30: median(saveRates),
    consistency30,
    outlierRatio30,
    postingFreq28: postedLast28 / 4,
    growth7d: growthFromSeries(followers, 7, now, timeZone),
    growth30d: growthFromSeries(followers, 30, now, timeZone),
    followers: latestFollowers,
    sampleSize: validViews.length,
    lowSample: validViews.length < 10,
  };
}

export function percentileRank(values: number[], value: number): number {
  if (values.length === 0) return 0.5;
  if (values.length === 1) return 0.5;
  const belowOrEqual = values.filter((item) => item <= value).length;
  return (belowOrEqual - 1) / (values.length - 1);
}

export interface ScorableKol {
  id: string;
  niche: string;
  metrics: KolMetrics;
}

export interface ScoredKol {
  id: string;
  score: number;
  rank: number;
}

export function scoreKols(items: ScorableKol[], weights: ScoringWeights): Map<string, ScoredKol> {
  const byNiche = new Map<string, ScorableKol[]>();
  for (const item of items) {
    const key = item.niche || 'unknown';
    if (!byNiche.has(key)) byNiche.set(key, []);
    byNiche.get(key)!.push(item);
  }

  const result = new Map<string, ScoredKol>();

  for (const group of byNiche.values()) {
    const erValues = group
      .map((item) => item.metrics.erMedian30)
      .filter((value): value is number => value !== null && Number.isFinite(value));
    const viewValues = group
      .map((item) => item.metrics.medianViews30)
      .filter((value): value is number => value !== null && Number.isFinite(value));
    const growthValues = group
      .map((item) => item.metrics.growth30d)
      .filter((value): value is number => value !== null && Number.isFinite(value));
    const consistencyValues = group
      .map((item) => item.metrics.consistency30)
      .filter((value): value is number => value !== null && Number.isFinite(value));
    const cadenceValues = group
      .map((item) => item.metrics.postingFreq28)
      .filter((value) => Number.isFinite(value));

    const scored = group.map((item) => {
      const erP =
        item.metrics.erMedian30 === null
          ? 0.5
          : percentileRank(erValues, item.metrics.erMedian30);
      const viewP =
        item.metrics.medianViews30 === null
          ? 0.5
          : percentileRank(viewValues, item.metrics.medianViews30);
      const growthP =
        item.metrics.growth30d === null
          ? 0.5
          : percentileRank(growthValues, item.metrics.growth30d);
      const consistencyP =
        item.metrics.consistency30 === null
          ? 0.5
          : percentileRank(consistencyValues, item.metrics.consistency30);
      const cadenceP = percentileRank(cadenceValues, item.metrics.postingFreq28);

      const score =
        100 *
        (weights.er * erP +
          weights.medianViews * viewP +
          weights.growth * growthP +
          weights.consistency * consistencyP +
          weights.cadence * cadenceP);

      return { id: item.id, score: Math.round(score * 100) / 100, rank: 0 };
    });

    scored.sort((a, b) => b.score - a.score);
    scored.forEach((item, index) => {
      item.rank = index + 1;
      result.set(item.id, item);
    });
  }

  return result;
}
