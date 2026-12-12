import { Injectable, Logger } from '@nestjs/common';
import { env } from '../../config/env';
import { localDay } from '../../common/dates';
import { AppRepository } from '../ports/app-repository';
import { DtkReadRepository } from '../ports/dtk-read-repository';
import {
  computeKolMetrics,
  DEFAULT_WEIGHTS,
  ScorableKol,
  ScoredKol,
  ScoringWeights,
  scoreKols,
} from '../../domain/metrics/metrics';
import { AlertService } from './alert.service';

export type SyncJob = 'snapshots' | 'archive' | 'metrics' | 'alerts' | 'all';

@Injectable()
export class SyncService {
  private readonly logger = new Logger(SyncService.name);
  private running = false;

  constructor(
    private readonly repo: AppRepository,
    private readonly dtkRead: DtkReadRepository,
    private readonly alerts: AlertService,
  ) {}

  private async setState(
    source: string,
    patch: Parameters<AppRepository['updateSyncState']>[1],
  ): Promise<void> {
    await this.repo.updateSyncState(source, patch);
  }

  async syncArchive(): Promise<{ processed: number }> {
    const state = await this.repo.getSyncState('archive');
    const startWatermark =
      state?.watermark_ts ?? new Date(Date.now() - 90 * 86_400_000);
    let authorWatermark = startWatermark;
    let contentWatermark = startWatermark;
    let processed = 0;

    await this.setState('archive', { status: 'running', lastRunAt: new Date(), error: null });

    try {
      for (let batch = 0; batch < 40; batch += 1) {
        const [authors, contents] = await Promise.all([
          this.dtkRead.readArchivedAuthorsAfter(authorWatermark, 500),
          this.dtkRead.readArchiveContentsAfter(contentWatermark, 500),
        ]);

        if (authors.length === 0 && contents.length === 0) break;

        let maxAuthor = authorWatermark;
        let maxContent = contentWatermark;

        for (const author of authors) {
          const kol = await this.repo.getKolByAuthorUid(author.uid);
          if (kol) {
            await this.repo.updateKol(kol.id, {
              unique_id: author.unique_id,
              nickname: author.nickname,
              bio: author.signature,
              avatar_url: author.avatar_url,
              web_url: author.web_url,
              verified: author.verified,
              last_seen_at: author.last_seen_at,
            });
            await this.repo.upsertKolDaily({
              kolId: kol.id,
              day: localDay(author.last_seen_at, env.REPORT_TIMEZONE),
              followers: author.follower_count,
              following: author.following_count,
              totalLikes: author.total_digg,
              videoCount: author.content_count,
              sourceTs: author.last_seen_at,
            });
            processed += 1;
          }
          if (author.last_seen_at > maxAuthor) maxAuthor = author.last_seen_at;
        }

        for (const content of contents) {
          const kol = await this.repo.getKolByAuthorUid(content.author_uid);
          if (kol) {
            await this.repo.upsertVideo({
              kolId: kol.id,
              platform: content.platform,
              videoId: content.content_id,
              description: content.description || content.title,
              createdAt: content.platform_created_at,
              durationMs: content.duration_ms,
              coverUrl: content.cover_url,
              webUrl: content.web_url,
              musicTitle: content.music_title,
              hashtags: content.tags ?? [],
              availability: content.availability,
              lastSeenAt: content.last_seen_at,
            });
            processed += 1;
          }
          if (content.last_seen_at > maxContent) maxContent = content.last_seen_at;
        }

        if (maxAuthor <= authorWatermark && maxContent <= contentWatermark) break;
        authorWatermark = maxAuthor;
        contentWatermark = maxContent;
      }

      const finalWatermark =
        authorWatermark > contentWatermark ? authorWatermark : contentWatermark;
      await this.setState('archive', {
        status: 'ok',
        lastOkAt: new Date(),
        watermarkTs: finalWatermark,
        error: null,
      });
      return { processed };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await this.setState('archive', { status: 'failed', error: message });
      throw error;
    }
  }

  async syncSnapshots(): Promise<{ processed: number }> {
    const state = await this.repo.getSyncState('snapshots');
    let watermark =
      state?.watermark_ts ?? new Date(Date.now() - 90 * 86_400_000);
    let processed = 0;

    await this.setState('snapshots', { status: 'running', lastRunAt: new Date(), error: null });

    try {
      for (let batch = 0; batch < 40; batch += 1) {
        const snapshots = await this.dtkRead.readSnapshotsAfter(watermark, 5000);
        if (snapshots.length === 0) break;

        let maxTs = watermark;
        for (const snapshot of snapshots) {
          if (snapshot.ts > maxTs) maxTs = snapshot.ts;
          const day = localDay(snapshot.ts, env.REPORT_TIMEZONE);

          if (snapshot.content_type === 'video') {
            const video = await this.repo.getVideoByPlatformId(snapshot.content_id);
            if (video) {
              await this.repo.upsertVideoDaily({
                videoId: video.id,
                day,
                views: snapshot.play_count,
                likes: snapshot.digg_count,
                comments: snapshot.comment_count,
                shares: snapshot.share_count,
                saves: snapshot.collect_count,
                sourceTs: snapshot.ts,
              });
              processed += 1;
            }
          } else if (snapshot.content_type === 'user') {
            const kol = await this.repo.getKolByAuthorUid(snapshot.content_id);
            if (kol) {
              await this.repo.upsertKolDaily({
                kolId: kol.id,
                day,
                followers: snapshot.follower_count,
                following: null,
                totalLikes: snapshot.digg_count,
                videoCount: null,
                sourceTs: snapshot.ts,
              });
              processed += 1;
            }
          }
        }

        if (maxTs <= watermark) break;
        watermark = maxTs;
        await this.setState('snapshots', { watermarkTs: watermark, status: 'running' });
      }

      await this.setState('snapshots', {
        status: 'ok',
        lastOkAt: new Date(),
        watermarkTs: watermark,
        error: null,
      });
      return { processed };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await this.setState('snapshots', { status: 'failed', error: message });
      throw error;
    }
  }

  async computeMetrics(day?: string): Promise<{ processed: number }> {
    const now = new Date();
    const targetDay = day ?? localDay(new Date(now.getTime() - 86_400_000), env.REPORT_TIMEZONE);
    const metricNow = new Date(`${targetDay}T12:00:00Z`);
    const from = localDay(new Date(now.getTime() - 120 * 86_400_000), env.REPORT_TIMEZONE);
    const followerTo = localDay(now, env.REPORT_TIMEZONE);

    await this.setState('metrics', { status: 'running', lastRunAt: new Date(), error: null });

    try {
      const kols = await this.repo.listActiveKols();
      const weights =
        (await this.repo.getSetting<ScoringWeights>('scoring.weights')) ?? DEFAULT_WEIGHTS;

      const computed: Array<{ kolId: string; niche: string; metrics: ReturnType<typeof computeKolMetrics> }> = [];

      for (const kol of kols) {
        const [videos, followers] = await Promise.all([
          this.repo.listVideosForMetrics(kol.id, 30),
          this.repo.getFollowerSeries(kol.id, from, followerTo),
        ]);
        const metrics = computeKolMetrics(videos, followers, metricNow, env.REPORT_TIMEZONE);
        computed.push({ kolId: kol.id, niche: kol.niche ?? 'unknown', metrics });
      }

      const scorable: ScorableKol[] = computed.map((item) => ({
        id: item.kolId,
        niche: item.niche,
        metrics: item.metrics,
      }));
      const scores: Map<string, ScoredKol> = scoreKols(scorable, weights);

      for (const item of computed) {
        const score = scores.get(item.kolId);
        await this.repo.upsertMetrics({
          kolId: item.kolId,
          day: targetDay,
          followers: item.metrics.followers,
          growth7d: item.metrics.growth7d,
          growth30d: item.metrics.growth30d,
          medianViews30: item.metrics.medianViews30,
          meanViews30: item.metrics.meanViews30,
          erMedian30: item.metrics.erMedian30,
          commentRate30: item.metrics.commentRate30,
          saveRate30: item.metrics.saveRate30,
          consistency30: item.metrics.consistency30,
          outlierRatio30: item.metrics.outlierRatio30,
          postingFreq28: item.metrics.postingFreq28,
          score: score?.score ?? null,
          rankNiche: score?.rank ?? null,
        });
      }

      await this.setState('metrics', { status: 'ok', lastOkAt: new Date(), error: null });
      await this.alerts.evaluate(targetDay);
      return { processed: computed.length };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await this.setState('metrics', { status: 'failed', error: message });
      throw error;
    }
  }

  async run(job: SyncJob): Promise<Record<string, unknown>> {
    if (this.running) {
      return { skipped: true, reason: 'sync already running' };
    }
    this.running = true;
    try {
      if (job === 'archive' || job === 'all') await this.syncArchive();
      if (job === 'snapshots' || job === 'all') await this.syncSnapshots();
      if (job === 'metrics' || job === 'all') await this.computeMetrics();
      if (job === 'alerts') await this.alerts.evaluate(localDay(new Date(), env.REPORT_TIMEZONE));
      return { ok: true, job };
    } finally {
      this.running = false;
    }
  }

  async status() {
    const [snapshots, archive, metrics, alerts, dtkOnline] = await Promise.all([
      this.repo.getSyncState('snapshots'),
      this.repo.getSyncState('archive'),
      this.repo.getSyncState('metrics'),
      this.repo.getSyncState('alerts'),
      this.dtkRead.ping(),
    ]);

    let watchlist: Awaited<ReturnType<DtkReadRepository['listWatchlist']>> = [];
    try {
      watchlist = await this.dtkRead.listWatchlist();
    } catch {
      watchlist = [];
    }

    const now = Date.now();
    const failing = watchlist.filter((entry) => entry.consecutive_failures > 0);

    return {
      snapshots,
      archive,
      metrics,
      alerts,
      dtkDatabase: dtkOnline ? 'ok' : 'down',
      watchlist: {
        total: watchlist.length,
        failing: failing.length,
        entries: failing.map((entry) => ({
          id: entry.id,
          targetId: entry.target_id,
          label: entry.label,
          lastError: entry.last_error,
          consecutiveFailures: entry.consecutive_failures,
        })),
      },
      lagSeconds: snapshots?.last_ok_at
        ? Math.max(0, Math.round((now - snapshots.last_ok_at.getTime()) / 1000))
        : null,
    };
  }
}
