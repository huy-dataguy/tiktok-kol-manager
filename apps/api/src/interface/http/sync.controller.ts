import { Body, Controller, Get, Param, Patch, Post, Query, Res } from '@nestjs/common';
import { FastifyReply } from 'fastify';
import { z } from 'zod';
import { Roles } from '../../common/auth';
import { toCsv } from '../../common/csv';
import { ZodValidationPipe } from '../../common/zod.pipe';
import { SyncJob, SyncService } from '../../application/services/sync.service';
import { AlertService } from '../../application/services/alert.service';
import { KolService } from '../../application/services/kol.service';

const runSchema = z.object({
  job: z.enum(['snapshots', 'archive', 'metrics', 'alerts', 'all']).default('all'),
});

const alertUpdateSchema = z.object({
  status: z.enum(['acknowledged', 'resolved']),
});

const alertListSchema = z.object({
  status: z.string().optional(),
  severity: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

const exportKolSchema = z.object({
  q: z.string().optional(),
  niche: z.string().optional(),
  tier: z.string().optional(),
  status: z.string().optional(),
  minFollowers: z.coerce.number().optional(),
  maxFollowers: z.coerce.number().optional(),
  minEr: z.coerce.number().optional(),
  minGrowth7d: z.coerce.number().optional(),
  minMedianViews: z.coerce.number().optional(),
  maxPrice: z.coerce.number().optional(),
  minScore: z.coerce.number().optional(),
  shortlisted: z.enum(['true', 'false']).optional().transform((value) => (value === undefined ? undefined : value === 'true')),
  sort: z.enum(['followers', 'er', 'growth7d', 'medianViews', 'score', 'lastSeen']).optional(),
  order: z.enum(['asc', 'desc']).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(100),
  page: z.coerce.number().int().min(1).default(1),
});

const exportVideoSchema = z.object({
  kolId: z.string().uuid(),
  from: z.string().optional(),
  to: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(100),
  page: z.coerce.number().int().min(1).default(1),
});

type RunBody = z.infer<typeof runSchema>;
type AlertUpdateBody = z.infer<typeof alertUpdateSchema>;
type AlertListQuery = z.infer<typeof alertListSchema>;
type ExportKolQuery = z.infer<typeof exportKolSchema>;
type ExportVideoQuery = z.infer<typeof exportVideoSchema>;

@Controller('sync')
export class SyncController {
  constructor(private readonly sync: SyncService) {}

  @Get('status')
  status() {
    return this.sync.status();
  }

  @Roles('admin')
  @Post('run')
  run(@Body(new ZodValidationPipe(runSchema)) body: RunBody) {
    return this.sync.run(body.job as SyncJob);
  }
}

@Controller('alerts')
export class AlertsController {
  constructor(private readonly alerts: AlertService) {}

  @Get()
  list(@Query(new ZodValidationPipe(alertListSchema)) query: AlertListQuery) {
    return this.alerts.list(query.status, query.severity, query.limit);
  }

  @Roles('admin', 'analyst')
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(alertUpdateSchema)) body: AlertUpdateBody,
  ) {
    return this.alerts.updateStatus(id, body.status);
  }
}

@Controller('export')
export class ExportController {
  constructor(private readonly kols: KolService) {}

  @Get('kols.csv')
  async kolsCsv(
    @Query(new ZodValidationPipe(exportKolSchema)) query: ExportKolQuery,
    @Res() reply: FastifyReply,
  ) {
    const result = await this.kols.list({
      q: query.q,
      niche: query.niche,
      tier: query.tier,
      status: query.status,
      minFollowers: query.minFollowers,
      maxFollowers: query.maxFollowers,
      minEr: query.minEr,
      minGrowth7d: query.minGrowth7d,
      minMedianViews: query.minMedianViews,
      maxPrice: query.maxPrice,
      minScore: query.minScore,
      shortlisted: query.shortlisted,
      sort: query.sort,
      order: query.order,
      page: query.page,
      limit: query.limit,
    });
    const csv = toCsv(
      [
        'handle',
        'nickname',
        'niche',
        'tier',
        'status',
        'followers',
        'growth_7d',
        'growth_30d',
        'median_views_30',
        'er_median_30',
        'consistency_30',
        'posting_freq_28',
        'shortlisted',
        'score',
        'first_seen_at',
        'last_seen_at',
      ],
      result.items.map((item) => [
        item.handle,
        item.nickname,
        item.niche,
        item.tier,
        item.status,
        item.followers,
        item.growth7d,
        item.growth30d,
        item.medianViews30,
        item.erMedian30,
        item.consistency30,
        item.postingFreq28,
        item.shortlisted ? 'true' : 'false',
        item.score,
        item.firstSeenAt?.toISOString() ?? null,
        item.lastSeenAt?.toISOString() ?? null,
      ]),
    );
    reply
      .header('Content-Type', 'text/csv; charset=utf-8')
      .header('Content-Disposition', 'attachment; filename="kols.csv"')
      .send(csv);
  }

  @Get('videos.csv')
  async videosCsv(
    @Query(new ZodValidationPipe(exportVideoSchema)) query: ExportVideoQuery,
    @Res() reply: FastifyReply,
  ) {
    const result = await this.kols.videos(query.kolId, {
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
      page: query.page,
      limit: query.limit,
    });
    const csv = toCsv(
      ['video_id', 'created_at', 'views', 'likes', 'comments', 'shares', 'saves', 'er'],
      result.items.map((item) => [
        item.videoId,
        item.createdAt?.toISOString() ?? null,
        item.views,
        item.likes,
        item.comments,
        item.shares,
        item.saves,
        item.er,
      ]),
    );
    reply
      .header('Content-Type', 'text/csv; charset=utf-8')
      .header('Content-Disposition', 'attachment; filename="videos.csv"')
      .send(csv);
  }
}
