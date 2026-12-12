import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { z } from 'zod';
import { Roles } from '../../common/auth';
import { cell, columnIndex, parseCsvTable } from '../../common/csv';
import { CurrentUser } from '../../common/current-user.decorator';
import { paged } from '../../common/pagination';
import { ZodValidationPipe } from '../../common/zod.pipe';
import {
  ImportKolRow,
  KolService,
} from '../../application/services/kol.service';
import { Tier } from '../../infrastructure/database/schema';

const listQuerySchema = z.object({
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
  shortlisted: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => (value === undefined ? undefined : value === 'true')),
  sort: z
    .enum(['followers', 'er', 'growth7d', 'medianViews', 'score', 'lastSeen'])
    .optional(),
  order: z.enum(['asc', 'desc']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const addSchema = z.object({
  input: z.string().min(1),
  niche: z.string().optional(),
  tags: z.array(z.string().min(1)).optional(),
  notes: z.string().optional(),
  autoWatch: z.boolean().default(true),
  backfillPages: z.coerce.number().int().min(0).max(20).default(5),
});

const importSchema = z.object({
  csv: z.string().min(1).max(500_000),
  offset: z.coerce.number().int().min(0).default(0),
  batchSize: z.coerce.number().int().min(1).max(25).default(10),
  niche: z.string().optional(),
  tags: z.array(z.string().min(1)).optional(),
  autoWatch: z.boolean().default(true),
  backfillPages: z.coerce.number().int().min(0).max(5).default(0),
});

const updateSchema = z.object({
  nickname: z.string().min(1).optional(),
  niche: z.string().optional(),
  tier: z.enum(['nano', 'micro', 'mid', 'macro', 'mega']).optional(),
  status: z.enum(['active', 'paused', 'archived', 'pending_resolve']).optional(),
  contactName: z.string().nullable().optional(),
  contactChannel: z.string().nullable().optional(),
  contactValue: z.string().nullable().optional(),
  rateQuote: z.coerce.number().nullable().optional(),
  currency: z.string().optional(),
  notes: z.string().nullable().optional(),
  shortlisted: z.boolean().optional(),
  tags: z.array(z.string().min(1)).optional(),
});

const metricsQuerySchema = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
});

const videosQuerySchema = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
  sort: z.enum(['createdAt', 'views', 'er']).optional(),
  order: z.enum(['asc', 'desc']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const compareQuerySchema = z.object({
  ids: z.string().min(1),
});

const backfillSchema = z.object({
  pages: z.coerce.number().int().min(1).max(20).default(5),
});

type ListQuery = z.infer<typeof listQuerySchema>;
type AddBody = z.infer<typeof addSchema>;
type ImportBody = z.infer<typeof importSchema>;
type UpdateBody = z.infer<typeof updateSchema>;
type MetricsQuery = z.infer<typeof metricsQuerySchema>;
type VideosQuery = z.infer<typeof videosQuerySchema>;
type CompareQuery = z.infer<typeof compareQuerySchema>;
type BackfillBody = z.infer<typeof backfillSchema>;

const TIERS: Tier[] = ['nano', 'micro', 'mid', 'macro', 'mega'];

/**
 * Read the export shapes used by the KOL research files:
 * handle/tiktok_url/name/niche/tier/notes. Extra columns are ignored, and a
 * row with neither a handle nor a URL is kept so the caller can report it.
 */
function parseImportRows(csv: string, fallbackNiche?: string): ImportKolRow[] {
  const table = parseCsvTable(csv);
  if (table.header.length === 0) return [];

  const handleIdx = columnIndex(table.header, ['handle', 'username', 'unique_id', 'user', 'account']);
  const urlIdx = columnIndex(table.header, ['tiktok_url', 'url', 'profile_url', 'link']);
  const nicheIdx = columnIndex(table.header, ['niche', 'category']);
  const tierIdx = columnIndex(table.header, ['tier']);
  const notesIdx = columnIndex(table.header, ['notes', 'note']);

  return table.rows.map(({ line, cells }) => {
    const handle = cell(cells, handleIdx);
    const url = cell(cells, urlIdx);
    const tierRaw = cell(cells, tierIdx).toLowerCase();
    return {
      line,
      input: handle || url,
      niche: cell(cells, nicheIdx) || fallbackNiche || undefined,
      tier: TIERS.includes(tierRaw as Tier) ? (tierRaw as Tier) : undefined,
      notes: cell(cells, notesIdx) || undefined,
    };
  });
}

function defaultFrom(): string {
  return new Date(Date.now() - 90 * 86_400_000).toISOString().slice(0, 10);
}

function defaultTo(): string {
  return new Date().toISOString().slice(0, 10);
}

@Controller('kols')
export class KolsController {
  constructor(private readonly kols: KolService) {}

  @Get()
  async list(@Query(new ZodValidationPipe(listQuerySchema)) query: ListQuery) {
    const result = await this.kols.list({
      ...query,
      sort: query.sort,
      order: query.order,
    });
    return paged(result.items, result.total, {
      page: query.page,
      limit: query.limit,
      offset: (query.page - 1) * query.limit,
    });
  }

  @Get('compare')
  async compare(@Query(new ZodValidationPipe(compareQuerySchema)) query: CompareQuery) {
    return this.kols.compare(query.ids.split(',').map((id) => id.trim()).filter(Boolean));
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.kols.get(id);
  }

  @Roles('admin', 'analyst')
  @Post()
  async add(
    @Body(new ZodValidationPipe(addSchema)) body: AddBody,
    @CurrentUser() user: { id: string },
  ) {
    return this.kols.add(body, user.id);
  }

  @Roles('admin', 'analyst')
  @Post('import')
  async import(
    @Body(new ZodValidationPipe(importSchema)) body: ImportBody,
    @CurrentUser() user: { id: string },
  ) {
    const rows = parseImportRows(body.csv, body.niche);
    const slice = rows.slice(body.offset, body.offset + body.batchSize);
    const results = await this.kols.importRows(
      slice,
      {
        niche: body.niche,
        tags: body.tags,
        autoWatch: body.autoWatch,
        backfillPages: body.backfillPages,
      },
      user.id,
    );
    const count = (status: 'imported' | 'skipped' | 'failed') =>
      results.filter((row) => row.status === status).length;

    return {
      totalRows: rows.length,
      offset: body.offset,
      batchSize: body.batchSize,
      processed: slice.length,
      imported: count('imported'),
      skipped: count('skipped'),
      failed: count('failed'),
      hasMore: body.offset + slice.length < rows.length,
      results,
    };
  }

  @Roles('admin', 'analyst')
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateSchema)) body: UpdateBody,
    @CurrentUser() user: { id: string },
  ) {
    return this.kols.update(id, body, user.id);
  }

  @Roles('admin', 'analyst')
  @Delete(':id')
  async archive(@Param('id') id: string, @CurrentUser() user: { id: string }) {
    await this.kols.archive(id, user.id);
    return { ok: true };
  }

  @Roles('admin', 'analyst')
  @Post(':id/refresh')
  refresh(@Param('id') id: string) {
    return this.kols.refresh(id);
  }

  @Roles('admin', 'analyst')
  @Post(':id/backfill')
  backfill(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(backfillSchema)) body: BackfillBody,
  ) {
    return this.kols.backfill(id, body.pages);
  }

  @Get(':id/analytics')
  analytics(@Param('id') id: string) {
    return this.kols.analytics(id);
  }

  @Get(':id/insights')
  insights(@Param('id') id: string) {
    return this.kols.insights(id);
  }

  @Get(':id/metrics')
  metrics(
    @Param('id') id: string,
    @Query(new ZodValidationPipe(metricsQuerySchema)) query: MetricsQuery,
  ) {
    return this.kols.metrics(id, query.from ?? defaultFrom(), query.to ?? defaultTo());
  }

  @Get(':id/videos')
  async videos(
    @Param('id') id: string,
    @Query(new ZodValidationPipe(videosQuerySchema)) query: VideosQuery,
  ) {
    const result = await this.kols.videos(id, {
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
      sort: query.sort,
      order: query.order,
      page: query.page,
      limit: query.limit,
    });
    return paged(result.items, result.total, {
      page: query.page,
      limit: query.limit,
      offset: (query.page - 1) * query.limit,
    });
  }
}
