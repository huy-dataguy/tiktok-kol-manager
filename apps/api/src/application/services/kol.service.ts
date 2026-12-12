import { Injectable, Logger } from '@nestjs/common';
import { env } from '../../config/env';
import { localDay } from '../../common/dates';
import { AppError, conflict, notFound } from '../../common/errors';
import { AppRepository, KolListQuery, VideoListQuery } from '../ports/app-repository';
import { DtkAdminClient } from '../ports/dtk-admin-client';
import {
  KolAnalytics,
  KolDetail,
  KolInsights,
  KolMetricPoint,
  KolSummary,
  VideoDto,
} from '../dto/kol.dto';
import { KolUpdate, Kol, Tier } from '../../infrastructure/database/schema';

export interface AddKolInput {
  input: string;
  niche?: string;
  tier?: Tier;
  tags?: string[];
  notes?: string;
  autoWatch?: boolean;
  backfillPages?: number;
}

export interface ImportKolRow {
  line: number;
  input: string;
  niche?: string;
  tier?: Tier;
  notes?: string;
}

export interface ImportKolOptions {
  niche?: string;
  tags?: string[];
  autoWatch: boolean;
  backfillPages: number;
}

export interface ImportKolRowResult {
  line: number;
  input: string;
  status: 'imported' | 'skipped' | 'failed';
  kolId?: string;
  handle?: string;
  error?: string;
}

export interface UpdateKolInput {
  nickname?: string;
  niche?: string;
  tier?: 'nano' | 'micro' | 'mid' | 'macro' | 'mega';
  status?: 'active' | 'paused' | 'archived' | 'pending_resolve';
  contactName?: string | null;
  contactChannel?: string | null;
  contactValue?: string | null;
  rateQuote?: number | null;
  currency?: string;
  notes?: string | null;
  shortlisted?: boolean;
  tags?: string[];
}

function pctChange(current: number | null, previous: number | null): number | null {
  if (current === null || previous === null || previous <= 0) return null;
  return (current - previous) / previous;
}

function stdev(values: number[]): number | null {
  if (values.length < 2) return null;
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance =
    values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

function cv(values: number[]): number | null {
  if (values.length < 2) return null;
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  if (mean <= 0) return null;
  const deviation = stdev(values);
  return deviation === null ? null : deviation / mean;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function trendOf(change: number | null): 'up' | 'flat' | 'down' {
  if (change === null) return 'flat';
  if (change > 0.01) return 'up';
  if (change < -0.01) return 'down';
  return 'flat';
}

function weekStart(date: Date): string {
  const next = new Date(date);
  const weekday = next.getUTCDay() || 7;
  next.setUTCDate(next.getUTCDate() - weekday + 1);
  next.setUTCHours(0, 0, 0, 0);
  return next.toISOString().slice(0, 10);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

@Injectable()
export class KolService {
  private readonly logger = new Logger(KolService.name);

  constructor(
    private readonly repo: AppRepository,
    private readonly dtk: DtkAdminClient,
  ) {}

  async list(query: KolListQuery): Promise<{ items: KolSummary[]; total: number }> {
    return this.repo.listKols(query);
  }

  private mapDetail(
    kol: Kol,
    metrics: KolMetricPoint | null,
    tags: string[],
    summary: KolSummary,
  ): KolDetail {
    return {
      ...summary,
      secUid: kol.sec_uid,
      authorUid: kol.author_uid,
      bio: kol.bio,
      webUrl: kol.web_url,
      verified: kol.verified,
      region: kol.region,
      contactName: kol.contact_name,
      contactChannel: kol.contact_channel,
      contactValue: kol.contact_value,
      rateQuote: kol.rate_quote === null ? null : Number(kol.rate_quote),
      currency: kol.currency,
      watchlistId: kol.watchlist_id,
      syncEnabled: kol.sync_enabled,
      tags,
      metrics,
      notes: kol.notes,
    };
  }

  async get(id: string): Promise<KolDetail> {
    const kol = await this.repo.getKolById(id);
    if (!kol) throw notFound('Không tìm thấy KOL', { id });

    const [metrics, tags, newVideos, openAlerts] = await Promise.all([
      this.repo.getLatestMetrics(id),
      this.repo.listKolTags(id),
      this.repo.countNewVideosByKol(id, new Date(Date.now() - 7 * 86_400_000)),
      this.repo.countOpenAlertsByKol(id),
    ]);

    const summary: KolSummary = {
      id: kol.id,
      handle: kol.unique_id,
      nickname: kol.nickname,
      avatarUrl: kol.avatar_url,
      niche: kol.niche,
      tier: kol.tier,
      status: kol.status,
      followers: metrics?.followers ?? null,
      growth7d: metrics?.growth7d ?? null,
      growth30d: metrics?.growth30d ?? null,
      medianViews30: metrics?.medianViews30 ?? null,
      erMedian30: metrics?.erMedian30 ?? null,
      consistency30: metrics?.consistency30 ?? null,
      postingFreq28: metrics?.postingFreq28 ?? null,
      score: metrics?.score ?? null,
      lastSeenAt: kol.last_seen_at,
      firstSeenAt: kol.first_seen_at,
      shortlisted: kol.shortlisted_at !== null,
      newVideos7d: newVideos,
      openAlerts,
    };

    return this.mapDetail(kol, metrics, tags, summary);
  }

  async add(input: AddKolInput, actorId: string): Promise<{ kol: KolDetail; warnings: string[] }> {
    const profile = await this.dtk.resolveProfile(input.input);
    if (!profile.secUid) {
      throw conflict('Không lấy được secUid từ profile', { input: input.input });
    }

    const existing = await this.repo.getKolBySecUid(profile.secUid);
    if (existing) {
      throw conflict('KOL đã tồn tại', { id: existing.id, secUid: profile.secUid });
    }

    const kol = await this.repo.createKol({
      sec_uid: profile.secUid,
      author_uid: profile.uid,
      unique_id: profile.uniqueId,
      nickname: profile.nickname,
      bio: profile.signature,
      avatar_url: profile.avatarUrl,
      web_url: profile.webUrl,
      verified: profile.verified,
      niche: input.niche ?? null,
      tier: input.tier ?? null,
      notes: input.notes ?? null,
      created_by: actorId,
      last_seen_at: new Date(),
    });

    const warnings: string[] = [];

    if (input.autoWatch !== false) {
      try {
        const watch = await this.dtk.addWatchlist({
          secUid: profile.secUid,
          label: profile.nickname,
          intervalSeconds: 86_400,
        });
        await this.repo.updateKol(kol.id, { watchlist_id: watch.id });
      } catch (error) {
        warnings.push(
          `Không thêm được watchlist: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }

    if (input.backfillPages && input.backfillPages > 0 && input.autoWatch !== false) {
      try {
        await this.dtk.backfill(profile.secUid, Math.min(20, Math.max(1, input.backfillPages)));
      } catch (error) {
        warnings.push(
          `Không chạy được backfill: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }

    if (input.tags && input.tags.length > 0) {
      await this.attachTagsByName(kol.id, input.tags);
    }

    return { kol: await this.get(kol.id), warnings };
  }

  /**
   * Import a slice of rows from a CSV. One bad row never aborts the batch:
   * duplicates are reported as `skipped`, everything else as `failed` with the
   * dtk/app message, so the operator can fix the export and re-run.
   */
  async importRows(
    rows: ImportKolRow[],
    options: ImportKolOptions,
    actorId: string,
  ): Promise<ImportKolRowResult[]> {
    const results: ImportKolRowResult[] = [];

    for (const row of rows) {
      if (!row.input) {
        results.push({
          line: row.line,
          input: '',
          status: 'failed',
          error: 'Thiếu handle hoặc link profile',
        });
        continue;
      }

      try {
        const { kol } = await this.add(
          {
            input: row.input,
            niche: row.niche ?? options.niche,
            tier: row.tier,
            notes: row.notes,
            tags: options.tags,
            autoWatch: options.autoWatch,
            backfillPages: options.backfillPages,
          },
          actorId,
        );
        results.push({
          line: row.line,
          input: row.input,
          status: 'imported',
          kolId: kol.id,
          handle: kol.handle ?? undefined,
        });
      } catch (error) {
        const appError = error instanceof AppError ? error : null;
        results.push({
          line: row.line,
          input: row.input,
          status: appError?.code === 'CONFLICT' ? 'skipped' : 'failed',
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    return results;
  }

  private async attachTagsByName(kolId: string, names: string[]): Promise<void> {
    const existing = await this.repo.listTags();
    const byName = new Map(existing.map((tag) => [tag.name.toLowerCase(), tag.id]));
    const ids: string[] = [];

    for (const name of names) {
      const cleaned = name.trim();
      if (!cleaned) continue;
      const found = byName.get(cleaned.toLowerCase());
      if (found) {
        ids.push(found);
      } else {
        const created = await this.repo.createTag(cleaned);
        ids.push(created.id);
        byName.set(cleaned.toLowerCase(), created.id);
      }
    }

    if (ids.length > 0) await this.repo.setKolTags(kolId, ids);
  }

  async update(id: string, input: UpdateKolInput, actorId: string): Promise<KolDetail> {
    const kol = await this.repo.getKolById(id);
    if (!kol) throw notFound('Không tìm thấy KOL', { id });

    const patch: KolUpdate = {};
    if (input.nickname !== undefined) patch.nickname = input.nickname;
    if (input.niche !== undefined) patch.niche = input.niche;
    if (input.tier !== undefined) patch.tier = input.tier;
    if (input.status !== undefined) patch.status = input.status;
    if (input.contactName !== undefined) patch.contact_name = input.contactName;
    if (input.contactChannel !== undefined) patch.contact_channel = input.contactChannel;
    if (input.contactValue !== undefined) patch.contact_value = input.contactValue;
    if (input.rateQuote !== undefined) patch.rate_quote = input.rateQuote;
    if (input.currency !== undefined) patch.currency = input.currency;
    if (input.notes !== undefined) patch.notes = input.notes;
    if (input.shortlisted !== undefined) {
      patch.shortlisted_at = input.shortlisted ? new Date() : null;
    }

    const updated = await this.repo.updateKol(id, patch);

    if (input.tags) await this.attachTagsByName(id, input.tags);

    if (input.status && kol.watchlist_id) {
      try {
        await this.dtk.updateWatchlist(kol.watchlist_id, {
          enabled: input.status === 'active',
        });
      } catch (error) {
        this.logger.warn(
          `Không cập nhật được watchlist ${kol.watchlist_id}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }

    await this.repo.insertAudit({
      actorId,
      action: 'kol.updated',
      entity: 'kol',
      entityId: id,
      before: kol,
      after: updated,
    });

    return this.get(id);
  }

  async archive(id: string, actorId: string): Promise<void> {
    const kol = await this.repo.getKolById(id);
    if (!kol) throw notFound('Không tìm thấy KOL', { id });

    await this.repo.updateKol(id, {
      status: 'archived',
      sync_enabled: false,
      watchlist_id: kol.watchlist_id,
    });

    if (kol.watchlist_id) {
      try {
        await this.dtk.updateWatchlist(kol.watchlist_id, { enabled: false });
      } catch (error) {
        this.logger.warn(
          `Không pause được watchlist ${kol.watchlist_id}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }

    await this.repo.insertAudit({
      actorId,
      action: 'kol.archived',
      entity: 'kol',
      entityId: id,
      before: kol,
    });
  }

  async refresh(id: string): Promise<{ taskId: string | null }> {
    const kol = await this.repo.getKolById(id);
    if (!kol) throw notFound('Không tìm thấy KOL', { id });
    return this.dtk.refreshAuthorPosts(kol.sec_uid);
  }

  async backfill(id: string, pages: number): Promise<{ taskId: string | null }> {
    const kol = await this.repo.getKolById(id);
    if (!kol) throw notFound('Không tìm thấy KOL', { id });
    return this.dtk.backfill(kol.sec_uid, Math.min(20, Math.max(1, pages)));
  }

  async insights(id: string): Promise<KolInsights> {
    const kol = await this.repo.getKolById(id);
    if (!kol) throw notFound('Không tìm thấy KOL', { id });

    const videos = await this.repo.listVideosByKol(id, {
      page: 1,
      limit: 400,
      sort: 'createdAt',
      order: 'desc',
    });
    const items = videos.items;
    const withViews = items.filter(
      (video): video is VideoDto & { views: number } => video.views !== null,
    );
    const withEr = items.filter((video): video is VideoDto & { er: number } => video.er !== null);

    const topByViews = [...withViews]
      .sort((a, b) => b.views - a.views)
      .slice(0, 5);
    const topByEr = [...withEr].sort((a, b) => b.er - a.er).slice(0, 5);

    const tagCounts = new Map<string, number>();
    for (const video of items) {
      for (const tag of video.hashtags) {
        tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
      }
    }
    const hashtags = [...tagCounts.entries()]
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
      .slice(0, 20);

    const weekdayIndex: Record<string, number> = {
      Mon: 0,
      Tue: 1,
      Wed: 2,
      Thu: 3,
      Fri: 4,
      Sat: 5,
      Sun: 6,
    };
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: env.REPORT_TIMEZONE,
      weekday: 'short',
      hour: '2-digit',
      hour12: false,
    });
    const counts = new Map<string, number>();
    for (const video of items) {
      if (!video.createdAt) continue;
      const parts = formatter.formatToParts(new Date(video.createdAt));
      const weekday = weekdayIndex[parts.find((part) => part.type === 'weekday')?.value ?? 'Mon'] ?? 0;
      const hour = Number(parts.find((part) => part.type === 'hour')?.value ?? '0') % 24;
      const key = `${weekday}-${hour}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const heatmap: KolInsights['heatmap'] = [];
    for (let weekday = 0; weekday < 7; weekday += 1) {
      for (let hour = 0; hour < 24; hour += 1) {
        heatmap.push({ weekday, hour, count: counts.get(`${weekday}-${hour}`) ?? 0 });
      }
    }

    return {
      totalVideos: items.length,
      topByViews,
      topByEr,
      hashtags,
      heatmap,
    };
  }

  async analytics(id: string): Promise<KolAnalytics> {
    const kol = await this.repo.getKolById(id);
    if (!kol) throw notFound('Không tìm thấy KOL', { id });

    const now = new Date();
    const dayMs = 86_400_000;
    const to = localDay(now, env.REPORT_TIMEZONE);
    const from180 = localDay(new Date(now.getTime() - 180 * dayMs), env.REPORT_TIMEZONE);
    const from90 = localDay(new Date(now.getTime() - 90 * dayMs), env.REPORT_TIMEZONE);

    const [dailyRows, metricRows, videoResult, snapshotSamples, videoMetrics] = await Promise.all([
      this.repo.getKolDailySeries(id, from180, to),
      this.repo.getMetricsSeries(id, from90, to),
      this.repo.listVideosByKol(id, {
        page: 1,
        limit: 400,
        sort: 'createdAt',
        order: 'desc',
      }),
      this.repo.getVideoSnapshotSamples(id, 40),
      this.repo.listVideosForMetrics(id, 30),
    ]);

    const round6 = (value: number | null): number | null =>
      value === null ? null : Number(value.toFixed(6));

    // Follower series + moving averages.
    const daily = [...dailyRows].sort((a, b) => a.day.localeCompare(b.day));
    const followerValues = daily.map((row) => row.followers);
    const rolling = (window: number): Array<number | null> =>
      followerValues.map((_, index) => {
        const slice = followerValues
          .slice(Math.max(0, index - window + 1), index + 1)
          .filter((value): value is number => value !== null);
        if (slice.length === 0) return null;
        return Math.round(slice.reduce((sum, value) => sum + value, 0) / slice.length);
      });
    const ma7 = rolling(7);
    const ma30 = rolling(30);
    const growthSeries = daily.map((row, index) => ({
      day: row.day,
      followers: row.followers,
      ma7: ma7[index],
      ma30: ma30[index],
    }));

    const nonNullFollowers = followerValues
      .map((value, index) => ({ value, index }))
      .filter((item): item is { value: number; index: number } => item.value !== null);
    const last = nonNullFollowers[nonNullFollowers.length - 1] ?? null;
    const changeFor = (days: number): number | null => {
      if (!last) return null;
      const target = nonNullFollowers.find((item) => item.index >= last.index - days);
      return target ? pctChange(last.value, target.value) : null;
    };
    const growth7d = round6(changeFor(7));
    const growth30d = round6(changeFor(30));
    const growth90d = round6(changeFor(90));
    const lastIndex = last?.index ?? -1;
    const last30 = nonNullFollowers
      .filter((item) => item.index >= lastIndex - 30)
      .map((item) => item.value);
    const dailyReturns = last30.slice(1).map((value, index) => pctChange(value, last30[index]) ?? 0);
    const positiveDays30 = dailyReturns.filter((value) => value > 0).length;
    const volatility30 = round6(stdev(dailyReturns));
    const avgDailyGrowth30 =
      last30.length >= 2 && last30[0] > 0
        ? round6(Math.pow(last30[last30.length - 1] / last30[0], 1 / 30) - 1)
        : null;

    // Posting cadence from video dates.
    const videoDates = videoResult.items
      .map((video) => video.createdAt)
      .filter((value): value is Date => value instanceof Date)
      .sort((a, b) => a.getTime() - b.getTime());
    const countSince = (days: number): number =>
      videoDates.filter((date) => date.getTime() >= now.getTime() - days * dayMs).length;
    const recent30 = videoDates.filter(
      (date) => date.getTime() >= now.getTime() - 30 * dayMs,
    );
    const gaps30 = recent30
      .slice(1)
      .map((date, index) => (date.getTime() - recent30[index].getTime()) / dayMs);
    const avgGapDays30 =
      gaps30.length > 0
        ? Number((gaps30.reduce((sum, value) => sum + value, 0) / gaps30.length).toFixed(2))
        : null;
    const maxGapDays30 = gaps30.length > 0 ? Number(Math.max(...gaps30).toFixed(2)) : null;
    const lastPostAt = videoDates.length > 0 ? videoDates[videoDates.length - 1] : null;
    const daysSinceLastPost = lastPostAt
      ? Number(((now.getTime() - lastPostAt.getTime()) / dayMs).toFixed(2))
      : null;

    const weeklyMap = new Map<string, number>();
    for (const date of videoDates) {
      if (date.getTime() < now.getTime() - 84 * dayMs) continue;
      const key = weekStart(date);
      weeklyMap.set(key, (weeklyMap.get(key) ?? 0) + 1);
    }
    const weekly: Array<{ week: string; posts: number }> = [];
    for (let index = 11; index >= 0; index -= 1) {
      const start = new Date(now);
      start.setUTCDate(start.getUTCDate() - index * 7);
      const key = weekStart(start);
      weekly.push({ week: key, posts: weeklyMap.get(key) ?? 0 });
    }

    // View durability: how much of a video's 30-day views it has by day 1/3/7.
    const grouped = new Map<
      string,
      { createdAt: Date | null; points: Array<{ day: string; views: number | null }> }
    >();
    for (const sample of snapshotSamples) {
      const entry = grouped.get(sample.videoId) ?? { createdAt: sample.createdAt, points: [] };
      entry.points.push({ day: sample.day, views: sample.views });
      grouped.set(sample.videoId, entry);
    }
    const shareSums = new Map<number, { sum: number; count: number }>();
    const halfLives: number[] = [];
    let sampleVideos = 0;
    for (const entry of grouped.values()) {
      if (!entry.createdAt || entry.points.length < 3) continue;
      const points = [...entry.points]
        .filter((point): point is { day: string; views: number } => point.views !== null)
        .sort((a, b) => a.day.localeCompare(b.day));
      if (points.length < 3) continue;
      const finalViews = points[points.length - 1].views;
      if (finalViews <= 0) continue;
      const createdDay = entry.createdAt.toISOString().slice(0, 10);
      const createdMs = Date.parse(`${createdDay}T00:00:00Z`);
      const shares = new Map<number, number>();
      for (const point of points) {
        const offset = Math.round((Date.parse(`${point.day}T00:00:00Z`) - createdMs) / dayMs);
        if (offset < 0 || offset > 30) continue;
        const share = point.views / finalViews;
        shares.set(offset, share);
        const current = shareSums.get(offset) ?? { sum: 0, count: 0 };
        current.sum += share;
        current.count += 1;
        shareSums.set(offset, current);
      }
      let halfLife: number | null = null;
      for (const [offset, share] of [...shares.entries()].sort((a, b) => a[0] - b[0])) {
        if (share >= 0.5) {
          const previous = [...shares.entries()]
            .filter(([value]) => value < offset)
            .sort((a, b) => b[0] - a[0])[0];
          if (previous && previous[1] < 0.5) {
            halfLife = previous[0] + ((0.5 - previous[1]) / (share - previous[1])) * (offset - previous[0]);
          } else {
            halfLife = offset;
          }
          break;
        }
      }
      if (halfLife !== null) halfLives.push(halfLife);
      sampleVideos += 1;
    }
    const curve = [...shareSums.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([day, value]) => ({ day, share: Number((value.sum / value.count).toFixed(6)) }));
    const shareAt = (day: number): number | null => {
      const item = shareSums.get(day);
      return item ? Number((item.sum / item.count).toFixed(6)) : null;
    };

    // Consistency from the latest 30 videos.
    const viewValues = videoMetrics
      .map((video) => video.views)
      .filter((value): value is number => value !== null && value > 0);
    const erValues = videoMetrics
      .map((video) => {
        if (!video.views || video.views <= 0) return null;
        return (
          ((video.likes ?? 0) + (video.comments ?? 0) + (video.shares ?? 0)) /
          video.views
        );
      })
      .filter((value): value is number => value !== null);
    const viewCv30 = round6(cv(viewValues));
    const erCv30 = round6(cv(erValues));
    const medianViews30 = median(viewValues);
    const breakout3x =
      medianViews30 === null ? 0 : viewValues.filter((value) => value > medianViews30 * 3).length;
    const breakout10x =
      medianViews30 === null ? 0 : viewValues.filter((value) => value > medianViews30 * 10).length;

    const metrics = [...metricRows].sort((a, b) => a.day.localeCompare(b.day));
    const performanceSeries = metrics.map((row) => ({
      day: row.day,
      medianViews30: row.medianViews30,
      erMedian30: row.erMedian30,
    }));
    const lastMetric = performanceSeries[performanceSeries.length - 1] ?? null;
    const firstMetric = performanceSeries[Math.max(0, performanceSeries.length - 30)] ?? null;
    const medianViewsTrend = trendOf(
      pctChange(lastMetric?.medianViews30 ?? null, firstMetric?.medianViews30 ?? null),
    );
    const erTrend = trendOf(pctChange(lastMetric?.erMedian30 ?? null, firstMetric?.erMedian30 ?? null));

    return {
      growth: {
        series: growthSeries,
        growth7d,
        growth30d,
        growth90d,
        avgDailyGrowth30,
        positiveDays30,
        volatility30,
        trend: trendOf(growth30d),
        startDay: growthSeries[0]?.day ?? null,
        endDay: growthSeries[growthSeries.length - 1]?.day ?? null,
      },
      cadence: {
        posts7d: countSince(7),
        posts30d: countSince(30),
        posts90d: countSince(90),
        postsPerWeek30: Number(((countSince(30) / 30) * 7).toFixed(2)),
        avgGapDays30,
        maxGapDays30,
        lastPostAt,
        daysSinceLastPost,
        weekly,
      },
      durability: {
        sampleVideos,
        halfLifeDays: halfLives.length > 0 ? Number(median(halfLives)?.toFixed(2)) : null,
        day1Share: shareAt(1),
        day3Share: shareAt(3),
        day7Share: shareAt(7),
        curve,
      },
      consistency: {
        viewCv30,
        erCv30,
        score:
          viewCv30 === null
            ? null
            : Number(clamp(1 - viewCv30, 0, 1).toFixed(4)),
      },
      breakout: {
        sampleVideos: viewValues.length,
        medianViews: medianViews30 === null ? null : Math.round(medianViews30),
        breakout3x,
        breakout3xRatio:
          viewValues.length > 0 ? Number((breakout3x / viewValues.length).toFixed(4)) : null,
        breakout10x,
        breakout10xRatio:
          viewValues.length > 0 ? Number((breakout10x / viewValues.length).toFixed(4)) : null,
        topVideoViews: viewValues.length > 0 ? Math.max(...viewValues) : null,
      },
      performance: {
        series: performanceSeries,
        medianViewsTrend,
        erTrend,
      },
    };
  }

  async metrics(id: string, from: string, to: string): Promise<KolMetricPoint[]> {
    const kol = await this.repo.getKolById(id);
    if (!kol) throw notFound('Không tìm thấy KOL', { id });

    const metrics = await this.repo.getMetricsSeries(id, from, to);
    if (metrics.length > 0) return metrics;

    const daily = await this.repo.getKolDailySeries(id, from, to);
    return daily.map((row) => ({
      day: row.day,
      followers: row.followers,
      growth7d: null,
      growth30d: null,
      medianViews30: null,
      meanViews30: null,
      erMedian30: null,
      commentRate30: null,
      saveRate30: null,
      consistency30: null,
      outlierRatio30: null,
      postingFreq28: null,
      score: null,
      rankNiche: null,
    }));
  }

  async videos(id: string, query: VideoListQuery): Promise<{ items: VideoDto[]; total: number }> {
    const kol = await this.repo.getKolById(id);
    if (!kol) throw notFound('Không tìm thấy KOL', { id });
    return this.repo.listVideosByKol(id, query);
  }

  async compare(ids: string[]): Promise<KolDetail[]> {
    const unique = [...new Set(ids)].slice(0, 5);
    return Promise.all(unique.map((id) => this.get(id)));
  }
}
