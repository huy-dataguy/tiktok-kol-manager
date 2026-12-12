import { Inject, Injectable } from '@nestjs/common';
import { Kysely, sql } from 'kysely';
import { APP_DB } from '../../infrastructure/database/database.module';
import {
  Alert,
  AppDatabase,
  AppUser,
  Booking,
  Campaign,
  Kol,
  KolMetricsDaily,
  KolSnapshotDaily,
  KolUpdate,
  NewAppUser,
  NewKol,
  Video,
  VideoSnapshotDaily,
} from '../../infrastructure/database/schema';
import {
  AppRepository,
  AuditInput,
  BookingListQuery,
  CampaignInput,
  CreateBookingInput,
  InsertAlertInput,
  KolListQuery,
  KolListResult,
  SyncState,
  UpdateBookingInput,
  VideoListQuery,
  VideoListResult,
} from '../../application/ports/app-repository';
import { KolMetricPoint, KolSummary, VideoDto } from '../../application/dto/kol.dto';
import { env } from '../../config/env';

function n(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function dateString(value: unknown): string {
  if (value instanceof Date) {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: env.REPORT_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(value);
  }
  return String(value).slice(0, 10);
}

function mapMetricRow(row: Record<string, unknown>): KolMetricPoint {
  return {
    day: dateString(row.day),
    followers: n(row.followers),
    growth7d: n(row.growth_7d),
    growth30d: n(row.growth_30d),
    medianViews30: n(row.median_views_30),
    meanViews30: n(row.mean_views_30),
    erMedian30: n(row.er_median_30),
    commentRate30: n(row.comment_rate_30),
    saveRate30: n(row.save_rate_30),
    consistency30: n(row.consistency_30),
    outlierRatio30: n(row.outlier_ratio_30),
    postingFreq28: n(row.posting_freq_28),
    score: n(row.score),
    rankNiche: n(row.rank_niche),
  };
}

function computeEr(row: { views?: unknown; likes?: unknown; comments?: unknown; shares?: unknown }) {
  const views = n(row.views);
  if (views === null || views <= 0) return null;
  return ((n(row.likes) ?? 0) + (n(row.comments) ?? 0) + (n(row.shares) ?? 0)) / views;
}

@Injectable()
export class KyselyAppRepository implements AppRepository {
  constructor(@Inject(APP_DB) private readonly db: Kysely<AppDatabase>) {}

  async findUserByEmail(email: string): Promise<AppUser | null> {
    const row = await this.db
      .selectFrom('app_user')
      .selectAll()
      .where('email', '=', email.toLowerCase())
      .executeTakeFirst();
    return row ?? null;
  }

  async findUserById(id: string): Promise<AppUser | null> {
    const row = await this.db
      .selectFrom('app_user')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst();
    return row ?? null;
  }

  async createUser(input: NewAppUser): Promise<AppUser> {
    return this.db
      .insertInto('app_user')
      .values({ ...input, email: input.email.toLowerCase() })
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  async countUsers(): Promise<number> {
    const row = await this.db
      .selectFrom('app_user')
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .executeTakeFirst();
    return Number(row?.count ?? 0);
  }

  async insertRefreshToken(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void> {
    await this.db.insertInto('refresh_token').values({ user_id: input.userId, token_hash: input.tokenHash, expires_at: input.expiresAt }).execute();
  }

  async findRefreshToken(tokenHash: string) {
    const row = await this.db
      .selectFrom('refresh_token')
      .select(['id', 'user_id', 'expires_at', 'revoked_at'])
      .where('token_hash', '=', tokenHash)
      .executeTakeFirst();
    return row ?? null;
  }

  async revokeRefreshToken(id: string): Promise<void> {
    await this.db
      .updateTable('refresh_token')
      .set({ revoked_at: new Date() })
      .where('id', '=', id)
      .execute();
  }

  async revokeAllRefreshTokens(userId: string): Promise<void> {
    await this.db
      .updateTable('refresh_token')
      .set({ revoked_at: new Date() })
      .where('user_id', '=', userId)
      .where('revoked_at', 'is', null)
      .execute();
  }

  private async latestMetricsMap(kolIds: string[]): Promise<Map<string, KolMetricPoint>> {
    if (kolIds.length === 0) return new Map();
    const idList = sql.join(
      kolIds.map((id) => sql`${id}::uuid`),
      sql`, `,
    );
    const result = await sql<Record<string, unknown>>`
      SELECT DISTINCT ON (kol_id) *
      FROM kol_metrics_daily
      WHERE kol_id = ANY(ARRAY[${idList}])
      ORDER BY kol_id, day DESC
    `.execute(this.db);
    return new Map(result.rows.map((row) => [String(row.kol_id), mapMetricRow(row)]));
  }

  async listKols(query: KolListQuery): Promise<KolListResult> {
    let builder = this.db.selectFrom('kol').selectAll().where('platform', '=', 'tiktok');

    if (query.q) {
      const like = `%${query.q}%`;
      builder = builder.where((eb) =>
        eb.or([eb('nickname', 'ilike', like), eb('unique_id', 'ilike', like)]),
      );
    }
    if (query.niche) builder = builder.where('niche', '=', query.niche);
    if (query.tier) builder = builder.where('tier', '=', query.tier as never);
    if (query.status) builder = builder.where('status', '=', query.status as never);
    if (query.shortlisted === true) {
      builder = builder.where('shortlisted_at', 'is not', null);
    } else if (query.shortlisted === false) {
      builder = builder.where('shortlisted_at', 'is', null);
    }

    const kols = await builder.execute();
    const ids = kols.map((kol) => kol.id);
    const metrics = await this.latestMetricsMap(ids);

    const since = new Date(Date.now() - 7 * 86_400_000);
    const videoCounts = new Map<string, number>();
    const alertCounts = new Map<string, number>();

    if (ids.length > 0) {
      const videoRows = await this.db
        .selectFrom('video')
        .select(['kol_id', (eb) => eb.fn.countAll<string>().as('count')])
        .where('kol_id', 'in', ids)
        .where('created_at', '>=', since)
        .groupBy('kol_id')
        .execute();
      for (const row of videoRows) videoCounts.set(row.kol_id, Number(row.count));

      const alertRows = await this.db
        .selectFrom('alert')
        .select(['kol_id', (eb) => eb.fn.countAll<string>().as('count')])
        .where('kol_id', 'in', ids)
        .where('status', '=', 'open')
        .groupBy('kol_id')
        .execute();
      for (const row of alertRows) {
        if (row.kol_id) alertCounts.set(row.kol_id, Number(row.count));
      }
    }

    let items: KolSummary[] = kols.map((kol) => {
      const metric = metrics.get(kol.id) ?? null;
      return {
        id: kol.id,
        handle: kol.unique_id,
        nickname: kol.nickname,
        avatarUrl: kol.avatar_url,
        niche: kol.niche,
        tier: kol.tier,
        status: kol.status,
        followers: metric?.followers ?? null,
        growth7d: metric?.growth7d ?? null,
        growth30d: metric?.growth30d ?? null,
        medianViews30: metric?.medianViews30 ?? null,
        erMedian30: metric?.erMedian30 ?? null,
        consistency30: metric?.consistency30 ?? null,
        postingFreq28: metric?.postingFreq28 ?? null,
        score: metric?.score ?? null,
        lastSeenAt: kol.last_seen_at,
        firstSeenAt: kol.first_seen_at,
        shortlisted: kol.shortlisted_at !== null,
        newVideos7d: videoCounts.get(kol.id) ?? 0,
        openAlerts: alertCounts.get(kol.id) ?? 0,
      };
    });

    if (query.minFollowers !== undefined) {
      items = items.filter((item) => (item.followers ?? 0) >= query.minFollowers!);
    }
    if (query.maxFollowers !== undefined) {
      items = items.filter((item) => (item.followers ?? 0) <= query.maxFollowers!);
    }
    if (query.minEr !== undefined) {
      items = items.filter((item) => (item.erMedian30 ?? 0) >= query.minEr!);
    }
    if (query.minGrowth7d !== undefined) {
      items = items.filter((item) => (item.growth7d ?? 0) >= query.minGrowth7d!);
    }
    if (query.minMedianViews !== undefined) {
      items = items.filter((item) => (item.medianViews30 ?? 0) >= query.minMedianViews!);
    }
    if (query.maxPrice !== undefined) {
      items = items.filter((item) => {
        const price = ((item.medianViews30 ?? 0) / 1000) * 200_000;
        return price <= query.maxPrice!;
      });
    }
    if (query.minScore !== undefined) {
      items = items.filter((item) => (item.score ?? 0) >= query.minScore!);
    }

    const sortKey = query.sort ?? 'score';
    const direction = query.order === 'asc' ? 1 : -1;
    const keyOf = (item: KolSummary): number | string | null => {
      switch (sortKey) {
        case 'followers':
          return item.followers;
        case 'er':
          return item.erMedian30;
        case 'growth7d':
          return item.growth7d;
        case 'medianViews':
          return item.medianViews30;
        case 'lastSeen':
          return item.lastSeenAt ? item.lastSeenAt.getTime() : null;
        case 'score':
        default:
          return item.score;
      }
    };

    items.sort((a, b) => {
      const av = keyOf(a);
      const bv = keyOf(b);
      if (av === null && bv === null) return a.nickname.localeCompare(b.nickname);
      if (av === null) return 1;
      if (bv === null) return -1;
      if (typeof av === 'string' || typeof bv === 'string') {
        return String(av).localeCompare(String(bv)) * direction;
      }
      return (av - bv) * direction;
    });

    const total = items.length;
    const offset = (query.page - 1) * query.limit;
    return { items: items.slice(offset, offset + query.limit), total };
  }

  async searchKolsByText(query: string, limit: number): Promise<Kol[]> {
    const like = `%${query}%`;

    const direct = await this.db
      .selectFrom('kol')
      .selectAll()
      .where((eb) =>
        eb.or([
          eb('nickname', 'ilike', like),
          eb('unique_id', 'ilike', like),
          eb('bio', 'ilike', like),
        ]),
      )
      .limit(limit)
      .execute();

    const videoRows = await this.db
      .selectFrom('video')
      .select('kol_id')
      .distinct()
      .where('description', 'ilike', like)
      .limit(limit * 2)
      .execute();

    const ids = [
      ...new Set([...direct.map((kol) => kol.id), ...videoRows.map((row) => row.kol_id)]),
    ].slice(0, limit);

    if (ids.length === 0) return [];

    const rows = await this.db
      .selectFrom('kol')
      .selectAll()
      .where('id', 'in', ids)
      .execute();
    const byId = new Map(rows.map((row) => [row.id, row]));

    return ids
      .map((id) => byId.get(id))
      .filter((row): row is Kol => row !== undefined);
  }

  async getKolById(id: string): Promise<Kol | null> {
    return (
      (await this.db.selectFrom('kol').selectAll().where('id', '=', id).executeTakeFirst()) ??
      null
    );
  }

  async getKolBySecUid(secUid: string): Promise<Kol | null> {
    return (
      (await this.db
        .selectFrom('kol')
        .selectAll()
        .where('sec_uid', '=', secUid)
        .executeTakeFirst()) ?? null
    );
  }

  async getKolByAuthorUid(authorUid: string): Promise<Kol | null> {
    return (
      (await this.db
        .selectFrom('kol')
        .selectAll()
        .where('author_uid', '=', authorUid)
        .executeTakeFirst()) ?? null
    );
  }

  async createKol(input: NewKol): Promise<Kol> {
    return this.db.insertInto('kol').values(input).returningAll().executeTakeFirstOrThrow();
  }

  async updateKol(id: string, patch: KolUpdate): Promise<Kol> {
    return this.db
      .updateTable('kol')
      .set({ ...patch, updated_at: new Date() })
      .where('id', '=', id)
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  async listActiveKols(): Promise<Kol[]> {
    return this.db.selectFrom('kol').selectAll().where('status', '=', 'active').execute();
  }

  async countKols(): Promise<number> {
    const row = await this.db
      .selectFrom('kol')
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .executeTakeFirst();
    return Number(row?.count ?? 0);
  }

  async getLatestMetrics(kolId: string): Promise<KolMetricPoint | null> {
    const map = await this.latestMetricsMap([kolId]);
    return map.get(kolId) ?? null;
  }

  async getLatestMetricsForKols(kolIds: string[]): Promise<Map<string, KolMetricPoint>> {
    return this.latestMetricsMap(kolIds);
  }

  async getMetricsSeries(kolId: string, from: string, to: string): Promise<KolMetricPoint[]> {
    const rows = await this.db
      .selectFrom('kol_metrics_daily')
      .selectAll()
      .where('kol_id', '=', kolId)
      .where('day', '>=', from)
      .where('day', '<=', to)
      .orderBy('day', 'asc')
      .execute();
    return rows.map((row) => mapMetricRow(row as unknown as Record<string, unknown>));
  }

  async listKolTags(kolId: string): Promise<string[]> {
    const rows = await this.db
      .selectFrom('kol_tag')
      .innerJoin('tag', 'tag.id', 'kol_tag.tag_id')
      .select('tag.name')
      .where('kol_tag.kol_id', '=', kolId)
      .orderBy('tag.name')
      .execute();
    return rows.map((row) => row.name);
  }

  async setKolTags(kolId: string, tagIds: string[]): Promise<void> {
    await this.db.transaction().execute(async (trx) => {
      await trx.deleteFrom('kol_tag').where('kol_id', '=', kolId).execute();
      if (tagIds.length > 0) {
        await trx
          .insertInto('kol_tag')
          .values(tagIds.map((tagId) => ({ kol_id: kolId, tag_id: tagId })))
          .execute();
      }
    });
  }

  async listTags() {
    return this.db.selectFrom('tag').selectAll().orderBy('name').execute();
  }

  async createTag(name: string, color?: string | null) {
    return this.db
      .insertInto('tag')
      .values({ name, color: color ?? null })
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  async deleteTag(id: string): Promise<void> {
    await this.db.deleteFrom('tag').where('id', '=', id).execute();
  }

  async upsertVideo(input: {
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
  }): Promise<Video> {
    return this.db
      .insertInto('video')
      .values({
        kol_id: input.kolId,
        platform: input.platform,
        video_id: input.videoId,
        description: input.description,
        created_at: input.createdAt,
        duration_ms: input.durationMs,
        cover_url: input.coverUrl,
        web_url: input.webUrl,
        music_title: input.musicTitle,
        hashtags: input.hashtags,
        availability: input.availability as never,
        last_seen_at: input.lastSeenAt,
      })
      .onConflict((oc) =>
        oc.columns(['platform', 'video_id']).doUpdateSet({
          kol_id: input.kolId,
          description: input.description,
          created_at: input.createdAt,
          duration_ms: input.durationMs,
          cover_url: input.coverUrl,
          web_url: input.webUrl,
          music_title: input.musicTitle,
          hashtags: input.hashtags,
          availability: input.availability as never,
          last_seen_at: input.lastSeenAt,
        }),
      )
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  async getVideoById(id: string): Promise<Video | null> {
    return (
      (await this.db.selectFrom('video').selectAll().where('id', '=', id).executeTakeFirst()) ??
      null
    );
  }

  async getVideoByPlatformId(videoId: string): Promise<Video | null> {
    return (
      (await this.db
        .selectFrom('video')
        .selectAll()
        .where('video_id', '=', videoId)
        .executeTakeFirst()) ?? null
    );
  }

  private async latestVideoDailyMap(videoIds: string[]): Promise<Map<string, VideoSnapshotDaily>> {
    if (videoIds.length === 0) return new Map();
    const idList = sql.join(
      videoIds.map((id) => sql`${id}::uuid`),
      sql`, `,
    );
    const result = await sql<Record<string, unknown>>`
      SELECT DISTINCT ON (video_id) *
      FROM video_snapshot_daily
      WHERE video_id = ANY(ARRAY[${idList}])
      ORDER BY video_id, day DESC
    `.execute(this.db);
    return new Map(
      result.rows.map((row) => [String(row.video_id), row as unknown as VideoSnapshotDaily]),
    );
  }

  async listVideosByKol(kolId: string, query: VideoListQuery): Promise<VideoListResult> {
    let builder = this.db.selectFrom('video').selectAll().where('kol_id', '=', kolId);
    if (query.from) builder = builder.where('created_at', '>=', query.from);
    if (query.to) builder = builder.where('created_at', '<=', query.to);

    const countRow = await builder
      .clearSelect()
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .executeTakeFirst();
    const total = Number(countRow?.count ?? 0);

    const orderColumn =
      query.sort === 'views' || query.sort === 'er' ? 'created_at' : (query.sort ?? 'createdAt');
    const order = query.order ?? 'desc';
    let rowsQuery = builder;
    if (orderColumn === 'createdAt') {
      rowsQuery = rowsQuery.orderBy('created_at', order === 'asc' ? 'asc' : 'desc');
    } else {
      rowsQuery = rowsQuery.orderBy('created_at', 'desc');
    }

    const videos = await rowsQuery
      .limit(query.limit)
      .offset((query.page - 1) * query.limit)
      .execute();

    const latest = await this.latestVideoDailyMap(videos.map((video) => video.id));
    const items = videos.map((video) => {
      const snapshot = latest.get(video.id);
      return {
        id: video.id,
        videoId: video.video_id,
        description: video.description,
        createdAt: video.created_at,
        durationMs: video.duration_ms,
        coverUrl: video.cover_url,
        webUrl: video.web_url,
        musicTitle: video.music_title,
        hashtags: video.hashtags,
        availability: video.availability,
        views: n(snapshot?.views),
        likes: n(snapshot?.likes),
        comments: n(snapshot?.comments),
        shares: n(snapshot?.shares),
        saves: n(snapshot?.saves),
        er: snapshot ? computeEr(snapshot) : null,
        day: snapshot?.day ? dateString(snapshot.day) : null,
      };
    });

    if (query.sort === 'views' || query.sort === 'er') {
      const direction = order === 'asc' ? 1 : -1;
      items.sort((a, b) => {
        const av = query.sort === 'views' ? a.views : a.er;
        const bv = query.sort === 'views' ? b.views : b.er;
        if (av === null && bv === null) return 0;
        if (av === null) return 1;
        if (bv === null) return -1;
        return (av - bv) * direction;
      });
    }

    return { items, total };
  }

  async listVideosForMetrics(kolId: string, limit: number) {
    const result = await sql<{
      id: string;
      created_at: Date | null;
      views: number | null;
      likes: number | null;
      comments: number | null;
      shares: number | null;
      saves: number | null;
    }>`
      SELECT v.id, v.created_at,
             d.views, d.likes, d.comments, d.shares, d.saves
      FROM video v
      LEFT JOIN LATERAL (
        SELECT views, likes, comments, shares, saves
        FROM video_snapshot_daily s
        WHERE s.video_id = v.id
        ORDER BY s.day DESC
        LIMIT 1
      ) d ON true
      WHERE v.kol_id = ${kolId}::uuid
      ORDER BY v.created_at DESC NULLS LAST
      LIMIT ${limit}
    `.execute(this.db);

    return result.rows.map((row) => ({
      id: row.id,
      createdAt: row.created_at,
      views: n(row.views),
      likes: n(row.likes),
      comments: n(row.comments),
      shares: n(row.shares),
      saves: n(row.saves),
    }));
  }

  async listNewVideos(hours: number, limit: number): Promise<VideoDto[]> {
    const result = await sql<Record<string, unknown>>`
      SELECT v.id, v.kol_id, v.video_id, v.description, v.created_at, v.duration_ms,
             v.cover_url, v.web_url, v.music_title, v.hashtags, v.availability,
             k.nickname AS kol_nickname, k.unique_id AS kol_handle,
             d.views, d.likes, d.comments, d.shares, d.saves, d.day
      FROM video v
      JOIN kol k ON k.id = v.kol_id
      LEFT JOIN LATERAL (
        SELECT views, likes, comments, shares, saves, day
        FROM video_snapshot_daily s
        WHERE s.video_id = v.id
        ORDER BY s.day DESC
        LIMIT 1
      ) d ON true
      WHERE v.created_at >= now() - (${hours}::text || ' hours')::interval
      ORDER BY v.created_at DESC NULLS LAST
      LIMIT ${limit}
    `.execute(this.db);

    return result.rows.map((row) => ({
      id: String(row.id),
      videoId: String(row.video_id),
      description: (row.description as string) ?? null,
      createdAt: row.created_at as Date | null,
      durationMs: n(row.duration_ms),
      coverUrl: (row.cover_url as string) ?? null,
      webUrl: String(row.web_url),
      musicTitle: (row.music_title as string) ?? null,
      hashtags: (row.hashtags as string[]) ?? [],
      availability: String(row.availability),
      views: n(row.views),
      likes: n(row.likes),
      comments: n(row.comments),
      shares: n(row.shares),
      saves: n(row.saves),
      er: computeEr(row),
      day: row.day ? dateString(row.day) : null,
      kolId: String(row.kol_id),
      kolNickname: String(row.kol_nickname),
      kolHandle: (row.kol_handle as string) ?? null,
    }));
  }

  async countVideosSince(since: Date): Promise<number> {
    const row = await this.db
      .selectFrom('video')
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .where('created_at', '>=', since)
      .executeTakeFirst();
    return Number(row?.count ?? 0);
  }

  async countNewVideosByKol(kolId: string, since: Date): Promise<number> {
    const row = await this.db
      .selectFrom('video')
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .where('kol_id', '=', kolId)
      .where('created_at', '>=', since)
      .executeTakeFirst();
    return Number(row?.count ?? 0);
  }

  async getLatestVideoDaily(videoId: string): Promise<VideoSnapshotDaily | null> {
    const row = await this.db
      .selectFrom('video_snapshot_daily')
      .selectAll()
      .where('video_id', '=', videoId)
      .orderBy('day', 'desc')
      .limit(1)
      .executeTakeFirst();
    return row
      ? {
          ...row,
          day: dateString(row.day),
          views: n(row.views),
          likes: n(row.likes),
          comments: n(row.comments),
          shares: n(row.shares),
          saves: n(row.saves),
        }
      : null;
  }

  async getVideoSeries(videoId: string, from: string, to: string): Promise<VideoSnapshotDaily[]> {
    const rows = await this.db
      .selectFrom('video_snapshot_daily')
      .selectAll()
      .where('video_id', '=', videoId)
      .where('day', '>=', from)
      .where('day', '<=', to)
      .orderBy('day', 'asc')
      .execute();
    return rows.map((row) => ({
      ...row,
      day: dateString(row.day),
      views: n(row.views),
      likes: n(row.likes),
      comments: n(row.comments),
      shares: n(row.shares),
      saves: n(row.saves),
    }));
  }

  async upsertKolDaily(input: {
    kolId: string;
    day: string;
    followers: number | null;
    following: number | null;
    totalLikes: number | null;
    videoCount: number | null;
    sourceTs: Date;
  }): Promise<void> {
    const existing = await this.db
      .selectFrom('kol_snapshot_daily')
      .select(['source_ts', 'followers', 'following', 'total_likes', 'video_count'])
      .where('kol_id', '=', input.kolId)
      .where('day', '=', input.day)
      .executeTakeFirst();

    if (!existing) {
      await this.db
        .insertInto('kol_snapshot_daily')
        .values({
          kol_id: input.kolId,
          day: input.day,
          followers: input.followers,
          following: input.following,
          total_likes: input.totalLikes,
          video_count: input.videoCount,
          source_ts: input.sourceTs,
        })
        .execute();
      return;
    }

    if (existing.source_ts < input.sourceTs) {
      await this.db
        .updateTable('kol_snapshot_daily')
        .set({
          followers: input.followers ?? existing.followers,
          following: input.following ?? existing.following,
          total_likes: input.totalLikes ?? existing.total_likes,
          video_count: input.videoCount ?? existing.video_count,
          source_ts: input.sourceTs,
        })
        .where('kol_id', '=', input.kolId)
        .where('day', '=', input.day)
        .execute();
    }
  }

  async upsertVideoDaily(input: {
    videoId: string;
    day: string;
    views: number | null;
    likes: number | null;
    comments: number | null;
    shares: number | null;
    saves: number | null;
    sourceTs: Date;
  }): Promise<void> {
    const existing = await this.db
      .selectFrom('video_snapshot_daily')
      .select(['source_ts', 'views', 'likes', 'comments', 'shares', 'saves'])
      .where('video_id', '=', input.videoId)
      .where('day', '=', input.day)
      .executeTakeFirst();

    if (!existing) {
      await this.db
        .insertInto('video_snapshot_daily')
        .values({
          video_id: input.videoId,
          day: input.day,
          views: input.views,
          likes: input.likes,
          comments: input.comments,
          shares: input.shares,
          saves: input.saves,
          source_ts: input.sourceTs,
        })
        .execute();
      return;
    }

    if (existing.source_ts < input.sourceTs) {
      await this.db
        .updateTable('video_snapshot_daily')
        .set({
          views: input.views ?? existing.views,
          likes: input.likes ?? existing.likes,
          comments: input.comments ?? existing.comments,
          shares: input.shares ?? existing.shares,
          saves: input.saves ?? existing.saves,
          source_ts: input.sourceTs,
        })
        .where('video_id', '=', input.videoId)
        .where('day', '=', input.day)
        .execute();
    }
  }

  async getKolDailySeries(kolId: string, from: string, to: string): Promise<KolSnapshotDaily[]> {
    const rows = await this.db
      .selectFrom('kol_snapshot_daily')
      .selectAll()
      .where('kol_id', '=', kolId)
      .where('day', '>=', from)
      .where('day', '<=', to)
      .orderBy('day', 'asc')
      .execute();
    return rows.map((row) => ({
      ...row,
      day: dateString(row.day),
      followers: n(row.followers),
      following: n(row.following),
      total_likes: n(row.total_likes),
      video_count: n(row.video_count),
    }));
  }

  async getVideoSnapshotSamples(
    kolId: string,
    limit: number,
  ): Promise<
    Array<{ videoId: string; createdAt: Date | null; day: string; views: number | null }>
  > {
    const result = await sql<{
      video_id: string;
      created_at: Date | null;
      day: string;
      views: string | number | null;
    }>`
      WITH recent AS (
        SELECT id, created_at
        FROM video
        WHERE kol_id = ${kolId} AND created_at IS NOT NULL
        ORDER BY created_at DESC
        LIMIT ${limit}
      )
      SELECT r.id AS video_id, r.created_at, s.day::text AS day, s.views
      FROM recent r
      JOIN video_snapshot_daily s ON s.video_id = r.id
      ORDER BY r.created_at DESC, s.day ASC
    `.execute(this.db);

    return result.rows.map((row) => ({
      videoId: row.video_id,
      createdAt: row.created_at,
      day: row.day,
      views: n(row.views),
    }));
  }

  async getFollowerSeries(
    kolId: string,
    from: string,
    to: string,
  ): Promise<Array<{ day: string; followers: number }>> {
    const rows = await this.db
      .selectFrom('kol_snapshot_daily')
      .select(['day', 'followers'])
      .where('kol_id', '=', kolId)
      .where('day', '>=', from)
      .where('day', '<=', to)
      .where('followers', 'is not', null)
      .orderBy('day', 'asc')
      .execute();
    return rows
      .map((row) => ({ day: dateString(row.day), followers: n(row.followers) }))
      .filter((row): row is { day: string; followers: number } => row.followers !== null);
  }

  async upsertMetrics(input: {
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
  }): Promise<void> {
    const values = {
      followers: input.followers,
      growth_7d: input.growth7d,
      growth_30d: input.growth30d,
      median_views_30: input.medianViews30 === null ? null : Math.round(input.medianViews30),
      mean_views_30: input.meanViews30 === null ? null : Math.round(input.meanViews30),
      er_median_30: input.erMedian30,
      comment_rate_30: input.commentRate30,
      save_rate_30: input.saveRate30,
      consistency_30: input.consistency30,
      outlier_ratio_30: input.outlierRatio30,
      posting_freq_28: input.postingFreq28,
      score: input.score,
      rank_niche: input.rankNiche,
    };

    await this.db
      .insertInto('kol_metrics_daily')
      .values({ kol_id: input.kolId, day: input.day, ...values })
      .onConflict((oc) => oc.columns(['kol_id', 'day']).doUpdateSet(values))
      .execute();
  }

  async getMetricsNear(
    kolId: string,
    day: string,
    offsetDays: number,
  ): Promise<KolMetricsDaily | null> {
    const target = new Date(`${day}T00:00:00Z`);
    target.setUTCDate(target.getUTCDate() - offsetDays);
    const targetDay = target.toISOString().slice(0, 10);
    return (
      (await this.db
        .selectFrom('kol_metrics_daily')
        .selectAll()
        .where('kol_id', '=', kolId)
        .where('day', '<=', targetDay)
        .orderBy('day', 'desc')
        .limit(1)
        .executeTakeFirst()) ?? null
    );
  }

  async getDashboardSummary() {
    const [total, active, latest, newVideos, openAlerts, lastSync] = await Promise.all([
      this.countKols(),
      this.db
        .selectFrom('kol')
        .select((eb) => eb.fn.countAll<string>().as('count'))
        .where('status', '=', 'active')
        .executeTakeFirst(),
      sql<{ followers: string | null; er: string | null }>`
        SELECT sum(followers) AS followers, avg(er_median_30) AS er
        FROM (
          SELECT DISTINCT ON (kol_id) followers, er_median_30
          FROM kol_metrics_daily
          ORDER BY kol_id, day DESC
        ) latest
      `.execute(this.db),
      this.countVideosSince(new Date(Date.now() - 7 * 86_400_000)),
      this.countOpenAlerts(),
      this.db
        .selectFrom('sync_state')
        .select((eb) => eb.fn.max('last_ok_at').as('last'))
        .executeTakeFirst(),
    ]);

    return {
      totalKols: total,
      activeKols: Number(active?.count ?? 0),
      totalFollowers: Number(latest.rows[0]?.followers ?? 0),
      avgEr: n(latest.rows[0]?.er),
      newVideos7d: newVideos,
      openAlerts,
      lastSyncAt: (lastSync?.last as Date | null) ?? null,
    };
  }

  async getTopMovers(
    metric: 'followers' | 'er' | 'medianViews',
    window: '7d' | '30d',
    limit: number,
  ) {
    const kols = await this.db.selectFrom('kol').select(['id', 'nickname', 'unique_id']).execute();
    if (kols.length === 0) return [];
    const latest = await this.latestMetricsMap(kols.map((kol) => kol.id));

    const days = window === '7d' ? 7 : 30;
    const idList = sql.join(
      kols.map((kol) => sql`${kol.id}::uuid`),
      sql`, `,
    );
    const previousResult = await sql<Record<string, unknown>>`
      SELECT DISTINCT ON (kol_id) kol_id, followers, er_median_30, median_views_30
      FROM kol_metrics_daily
      WHERE kol_id = ANY(ARRAY[${idList}])
        AND day <= current_date - ${days}::int
      ORDER BY kol_id, day DESC
    `.execute(this.db);
    const previous = new Map(
      previousResult.rows.map((row) => [String(row.kol_id), row]),
    );

    const items = kols.map((kol) => {
      const current = latest.get(kol.id);
      const prev = previous.get(kol.id);
      let value: number | null = null;
      let delta: number | null = null;

      if (metric === 'followers') {
        value = current?.followers ?? null;
        delta = window === '7d' ? (current?.growth7d ?? null) : (current?.growth30d ?? null);
      } else if (metric === 'er') {
        value = current?.erMedian30 ?? null;
        const prevEr = n(prev?.er_median_30);
        if (value !== null && prevEr !== null && prevEr > 0) delta = (value - prevEr) / prevEr;
      } else {
        value = current?.medianViews30 ?? null;
        const prevViews = n(prev?.median_views_30);
        if (value !== null && prevViews !== null && prevViews > 0) {
          delta = (value - prevViews) / prevViews;
        }
      }

      return {
        kolId: kol.id,
        nickname: kol.nickname,
        handle: kol.unique_id,
        value,
        delta,
      };
    });

    return items
      .filter((item) => item.delta !== null)
      .sort((a, b) => (b.delta ?? 0) - (a.delta ?? 0))
      .slice(0, limit);
  }

  async listCampaigns(): Promise<Campaign[]> {
    return this.db.selectFrom('campaign').selectAll().orderBy('created_at', 'desc').execute();
  }

  async getCampaign(id: string): Promise<Campaign | null> {
    return (
      (await this.db
        .selectFrom('campaign')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst()) ?? null
    );
  }

  async createCampaign(input: CampaignInput & { name: string }): Promise<Campaign> {
    return this.db
      .insertInto('campaign')
      .values({
        name: input.name,
        product: input.product ?? null,
        objective: input.objective ?? null,
        budget: input.budget ?? null,
        currency: input.currency ?? 'VND',
        start_date: input.startDate ?? null,
        end_date: input.endDate ?? null,
        status: (input.status ?? 'draft') as never,
        created_by: input.createdBy ?? null,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  async updateCampaign(id: string, patch: CampaignInput): Promise<Campaign> {
    const values: Record<string, unknown> = { updated_at: new Date() };
    if (patch.name !== undefined) values.name = patch.name;
    if (patch.product !== undefined) values.product = patch.product;
    if (patch.objective !== undefined) values.objective = patch.objective;
    if (patch.budget !== undefined) values.budget = patch.budget;
    if (patch.currency !== undefined) values.currency = patch.currency;
    if (patch.startDate !== undefined) values.start_date = patch.startDate;
    if (patch.endDate !== undefined) values.end_date = patch.endDate;
    if (patch.status !== undefined) values.status = patch.status;

    return this.db
      .updateTable('campaign')
      .set(values as never)
      .where('id', '=', id)
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  async deleteCampaign(id: string): Promise<void> {
    await this.db.deleteFrom('campaign').where('id', '=', id).execute();
  }

  async listBookings(query: BookingListQuery) {
    let builder = this.db.selectFrom('booking').selectAll();
    if (query.campaignId) builder = builder.where('campaign_id', '=', query.campaignId);
    if (query.kolId) builder = builder.where('kol_id', '=', query.kolId);
    if (query.status) builder = builder.where('status', '=', query.status as never);

    const countRow = await builder
      .clearSelect()
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .executeTakeFirst();
    const total = Number(countRow?.count ?? 0);
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 50));

    const items = await builder
      .orderBy('created_at', 'desc')
      .limit(limit)
      .offset((page - 1) * limit)
      .execute();
    return { items, total };
  }

  async getBooking(id: string): Promise<Booking | null> {
    return (
      (await this.db.selectFrom('booking').selectAll().where('id', '=', id).executeTakeFirst()) ??
      null
    );
  }

  async createBooking(input: CreateBookingInput): Promise<Booking> {
    return this.db
      .insertInto('booking')
      .values({
        campaign_id: input.campaignId ?? null,
        kol_id: input.kolId,
        status: (input.status ?? 'prospect') as never,
        contact_channel: input.contactChannel ?? null,
        quoted_price: input.quotedPrice ?? null,
        currency: input.currency ?? 'VND',
        deliverables: input.deliverables ?? null,
        start_date: input.startDate ?? null,
        end_date: input.endDate ?? null,
        created_by: input.createdBy ?? null,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  async updateBooking(id: string, patch: UpdateBookingInput): Promise<Booking> {
    const values: Record<string, unknown> = { updated_at: new Date() };
    if (patch.campaignId !== undefined) values.campaign_id = patch.campaignId;
    if (patch.status !== undefined) values.status = patch.status;
    if (patch.contactChannel !== undefined) values.contact_channel = patch.contactChannel;
    if (patch.quotedPrice !== undefined) values.quoted_price = patch.quotedPrice;
    if (patch.currency !== undefined) values.currency = patch.currency;
    if (patch.deliverables !== undefined) values.deliverables = patch.deliverables;
    if (patch.startDate !== undefined) values.start_date = patch.startDate;
    if (patch.endDate !== undefined) values.end_date = patch.endDate;
    if (patch.resultViews !== undefined) values.result_views = patch.resultViews;
    if (patch.resultEngagement !== undefined) values.result_engagement = patch.resultEngagement;
    if (patch.resultNotes !== undefined) values.result_notes = patch.resultNotes;

    return this.db
      .updateTable('booking')
      .set(values as never)
      .where('id', '=', id)
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  async getPipeline(): Promise<Record<string, Booking[]>> {
    const rows = await this.db.selectFrom('booking').selectAll().orderBy('created_at', 'desc').execute();
    const pipeline: Record<string, Booking[]> = {
      prospect: [],
      contacted: [],
      negotiating: [],
      booked: [],
      completed: [],
      cancelled: [],
    };
    for (const row of rows) pipeline[row.status]?.push(row);
    return pipeline;
  }

  async insertAlert(input: InsertAlertInput): Promise<Alert> {
    return this.db
      .insertInto('alert')
      .values({
        type: input.type,
        severity: input.severity,
        kol_id: input.kolId ?? null,
        video_id: input.videoId ?? null,
        message: input.message,
        payload: input.payload ? JSON.stringify(input.payload) : null,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  async findOpenAlert(type: string, kolId: string | null): Promise<Alert | null> {
    let builder = this.db
      .selectFrom('alert')
      .selectAll()
      .where('type', '=', type)
      .where('status', '=', 'open');
    builder = kolId ? builder.where('kol_id', '=', kolId) : builder.where('kol_id', 'is', null);
    return (await builder.limit(1).executeTakeFirst()) ?? null;
  }

  async listAlerts(status?: string, severity?: string, limit = 100): Promise<Alert[]> {
    let builder = this.db.selectFrom('alert').selectAll();
    if (status) builder = builder.where('status', '=', status as never);
    if (severity) builder = builder.where('severity', '=', severity as never);
    return builder.orderBy('created_at', 'desc').limit(Math.min(limit, 200)).execute();
  }

  async updateAlertStatus(id: string, status: 'acknowledged' | 'resolved'): Promise<Alert> {
    return this.db
      .updateTable('alert')
      .set({
        status,
        resolved_at: status === 'resolved' ? new Date() : null,
      })
      .where('id', '=', id)
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  async countOpenAlertsByKol(kolId: string): Promise<number> {
    const row = await this.db
      .selectFrom('alert')
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .where('kol_id', '=', kolId)
      .where('status', '=', 'open')
      .executeTakeFirst();
    return Number(row?.count ?? 0);
  }

  async countOpenAlerts(): Promise<number> {
    const row = await this.db
      .selectFrom('alert')
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .where('status', '=', 'open')
      .executeTakeFirst();
    return Number(row?.count ?? 0);
  }

  async getSyncState(source: string): Promise<SyncState | null> {
    const row = await this.db
      .selectFrom('sync_state')
      .selectAll()
      .where('source', '=', source)
      .executeTakeFirst();
    if (!row) return null;
    return {
      source: row.source,
      watermark_ts: row.watermark_ts,
      last_run_at: row.last_run_at,
      last_ok_at: row.last_ok_at,
      status: row.status,
      error: row.error,
    };
  }

  async updateSyncState(
    source: string,
    patch: Partial<{
      watermarkTs: Date | null;
      lastRunAt: Date | null;
      lastOkAt: Date | null;
      status: string;
      error: string | null;
    }>,
  ): Promise<void> {
    const values: Record<string, unknown> = { updated_at: new Date() };
    if (patch.watermarkTs !== undefined) values.watermark_ts = patch.watermarkTs;
    if (patch.lastRunAt !== undefined) values.last_run_at = patch.lastRunAt;
    if (patch.lastOkAt !== undefined) values.last_ok_at = patch.lastOkAt;
    if (patch.status !== undefined) values.status = patch.status;
    if (patch.error !== undefined) values.error = patch.error;

    await this.db
      .insertInto('sync_state')
      .values({ source, ...values } as never)
      .onConflict((oc) => oc.column('source').doUpdateSet(values as never))
      .execute();
  }

  async getSetting<T>(key: string): Promise<T | null> {
    const row = await this.db
      .selectFrom('setting')
      .select('value')
      .where('key', '=', key)
      .executeTakeFirst();
    return (row?.value as T | undefined) ?? null;
  }

  async setSetting(key: string, value: unknown, userId?: string | null): Promise<void> {
    await this.db
      .insertInto('setting')
      .values({
        key,
        value: JSON.stringify(value),
        updated_by: userId ?? null,
        updated_at: new Date(),
      })
      .onConflict((oc) =>
        oc.column('key').doUpdateSet({
          value: JSON.stringify(value),
          updated_by: userId ?? null,
          updated_at: new Date(),
        }),
      )
      .execute();
  }

  async insertAudit(input: AuditInput): Promise<void> {
    await this.db
      .insertInto('audit_log')
      .values({
        actor_id: input.actorId ?? null,
        action: input.action,
        entity: input.entity,
        entity_id: input.entityId ?? null,
        before: input.before ? JSON.stringify(input.before) : null,
        after: input.after ? JSON.stringify(input.after) : null,
      })
      .execute();
  }
}
