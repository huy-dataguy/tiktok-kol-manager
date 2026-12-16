import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { CurrentUser } from '../../common/current-user.decorator';
import { Roles } from '../../common/auth';
import { badRequest } from '../../common/errors';
import { CreatorPulseService, type CreatorQueryParams, type VideoQueryParams } from '../../application/services/creatorpulse.service';
import type {
  CampaignCreatorStatus,
  CampaignDeliverableType,
  CollaborationFormat,
  CreatorTier,
  RevenueSource,
} from '../../domain/creatorpulse/types';

type RequestUser = { id: string; email: string; role: string };

function parseOptionalNumber(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function queryString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function queryBool(value: unknown): boolean {
  return value === true || value === 'true' || value === '1';
}

function creatorParams(query: Record<string, unknown>): CreatorQueryParams {
  return {
    search: queryString(query.search),
    category: queryString(query.category),
    country: queryString(query.country),
    tier: (queryString(query.tier) ?? '') as CreatorTier | 'all' | '',
    collaborationFormat: (queryString(query.collaborationFormat) ?? '') as CollaborationFormat | 'all' | '',
    liveOnly: queryBool(query.liveOnly),
    maxBookingFeeUsd: parseOptionalNumber(query.maxBookingFeeUsd),
    minFollowers: parseOptionalNumber(query.minFollowers),
    maxFollowers: parseOptionalNumber(query.maxFollowers),
    minLikes: parseOptionalNumber(query.minLikes),
    minEr: parseOptionalNumber(query.minEr),
    maxEr: parseOptionalNumber(query.maxEr),
    minGmv: parseOptionalNumber(query.minGmv),
    maxGmv: parseOptionalNumber(query.maxGmv),
    revenueSource: (queryString(query.revenueSource) ?? '') as RevenueSource | '',
    commerceOnly: queryBool(query.commerceOnly),
    sortBy: queryString(query.sortBy) ?? 'followers',
    sortDir: query.sortDir === 'asc' ? 'asc' : 'desc',
    page: parseOptionalNumber(query.page) ?? 1,
    pageSize: parseOptionalNumber(query.pageSize) ?? 10,
  };
}

function videoParams(query: Record<string, unknown>): VideoQueryParams {
  return {
    search: queryString(query.search),
    sortBy: queryString(query.sortBy) ?? 'views',
    sortDir: query.sortDir === 'asc' ? 'asc' : 'desc',
    minViews: parseOptionalNumber(query.minViews),
    shopOnly: queryBool(query.shopOnly),
    dateFrom: queryString(query.dateFrom),
    dateTo: queryString(query.dateTo),
    page: parseOptionalNumber(query.page) ?? 1,
    pageSize: parseOptionalNumber(query.pageSize) ?? 12,
  };
}

@Controller('analytics')
export class CreatorPulseAnalyticsController {
  constructor(private readonly cp: CreatorPulseService) {}

  @Get('overview')
  overview() {
    return this.cp.getOverview();
  }

  @Get('creators')
  creators() {
    return this.cp.getAnalyticsCreators();
  }

  @Get('videos')
  videos(@Query() query: Record<string, unknown>) {
    return this.cp.queryVideos(videoParams(query ?? {}));
  }

  @Get('products')
  products(@Query() query: Record<string, unknown>) {
    return this.cp.getAnalyticsProducts({
      search: queryString(query?.search),
      category: queryString(query?.category),
      sortBy: queryString(query?.sortBy) ?? 'salesVolume30d',
      sortDir: query?.sortDir === 'asc' ? 'asc' : 'desc',
    });
  }

  @Get('growth')
  growth() {
    return this.cp.getAnalyticsGrowth();
  }
}

@Controller('creators')
export class CreatorPulseCreatorsController {
  constructor(private readonly cp: CreatorPulseService) {}

  @Get('filters')
  filters() {
    return this.cp.getFilterOptions();
  }

  @Get()
  list(@Query() query: Record<string, unknown>) {
    return this.cp.queryCreators(creatorParams(query ?? {}));
  }

  @Post('compare')
  compare(@Body() body: { creatorIds?: unknown }) {
    const ids = Array.isArray(body?.creatorIds)
      ? body.creatorIds.filter((id): id is string => typeof id === 'string')
      : [];
    if (ids.length < 1) throw badRequest('Cần chọn ít nhất một nhà sáng tạo để so sánh.');
    return this.cp.compareCreators(ids);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.cp.getCreatorById(id);
  }

  @Get(':id/videos')
  videos(@Param('id') id: string, @Query() query: Record<string, unknown>) {
    return this.cp
      .getCreatorById(id)
      .then(() => this.cp.queryVideos({ ...videoParams(query ?? {}), creatorId: id, pageSize: parseOptionalNumber(query?.pageSize) ?? 20 }));
  }

  @Get(':id/metrics')
  metrics(@Param('id') id: string) {
    return this.cp.getCreatorMetrics(id);
  }

  @Get(':id/audience')
  audience(@Param('id') id: string) {
    return this.cp.getCreatorAudience(id);
  }

  @Get(':id/products')
  products(@Param('id') id: string) {
    return this.cp.getCreatorProducts(id);
  }

  @Get(':id/similar')
  similar(@Param('id') id: string) {
    return this.cp.getSimilarCreators(id, 5);
  }
}

@Controller('shortlists')
export class CreatorPulseShortlistsController {
  constructor(private readonly cp: CreatorPulseService) {}

  @Get()
  list() {
    return this.cp.getShortlists();
  }

  @Roles('admin', 'analyst')
  @Post()
  create(
    @Body() body: { name?: unknown; description?: unknown; niche?: unknown },
    @CurrentUser() user: RequestUser,
  ) {
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    if (!name) throw badRequest('Tên danh sách là bắt buộc');
    return this.cp.createShortlist(
      {
        name,
        description: typeof body?.description === 'string' ? body.description : '',
        niche: typeof body?.niche === 'string' ? body.niche : 'General',
      },
      user.id,
    );
  }

  @Roles('admin', 'analyst')
  @Delete(':id')
  async remove(@Param('id') id: string) {
    const result = await this.cp.deleteShortlist(id);
    if (!result.deleted) throw badRequest('Không tìm thấy danh sách');
    return result;
  }

  @Roles('admin', 'analyst')
  @Post(':id/creators')
  async addCreator(
    @Param('id') id: string,
    @Body() body: { creatorId?: unknown; note?: unknown },
  ) {
    const creatorId = typeof body?.creatorId === 'string' ? body.creatorId : '';
    if (!creatorId) throw badRequest('creatorId là bắt buộc');
    const note = typeof body?.note === 'string' ? body.note : '';
    const updated = await this.cp.addCreatorToShortlist(id, creatorId, note);
    if (!updated) throw badRequest('Không tìm thấy danh sách hoặc nhà sáng tạo');
    return updated;
  }

  @Roles('admin', 'analyst')
  @Patch(':id/creators/:creatorId')
  async updateNote(
    @Param('id') id: string,
    @Param('creatorId') creatorId: string,
    @Body() body: { note?: unknown },
  ) {
    const note = typeof body?.note === 'string' ? body.note : '';
    const updated = await this.cp.updateShortlistEntryNote(id, creatorId, note);
    if (!updated) throw badRequest('Không tìm thấy mục trong danh sách');
    return updated;
  }

  @Roles('admin', 'analyst')
  @Delete(':id/creators/:creatorId')
  async removeCreator(@Param('id') id: string, @Param('creatorId') creatorId: string) {
    const updated = await this.cp.removeCreatorFromShortlist(id, creatorId);
    if (!updated) throw badRequest('Không tìm thấy danh sách');
    return updated;
  }
}

@Controller('campaigns')
export class CreatorPulseCampaignsController {
  constructor(private readonly cp: CreatorPulseService) {}

  @Get()
  list() {
    return this.cp.getCampaigns();
  }

  @Roles('admin', 'analyst')
  @Post()
  create(
    @Body() body: { name?: unknown; objective?: unknown; targetCategory?: unknown },
    @CurrentUser() user: RequestUser,
  ) {
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const objective = typeof body?.objective === 'string' ? body.objective.trim() : '';
    if (!name || !objective) throw badRequest('Tên chiến dịch và mục tiêu là bắt buộc');
    return this.cp.createCampaign(
      {
        name,
        objective,
        targetCategory:
          typeof body?.targetCategory === 'string' ? body.targetCategory : 'All Categories',
      },
      user.id,
    );
  }

  @Roles('admin', 'analyst')
  @Patch(':id')
  updateStatus(
    @Param('id') id: string,
    @Body() body: { status?: unknown },
  ) {
    const status = body?.status;
    if (status !== 'planning' && status !== 'active' && status !== 'completed') {
      throw badRequest('Trạng thái chiến dịch không hợp lệ');
    }
    return this.cp.updateCampaignStatus(id, status);
  }

  @Roles('admin', 'analyst')
  @Post(':id/creators')
  upsertCreator(
    @Param('id') id: string,
    @Body()
    body: {
      creatorId?: unknown;
      status?: unknown;
      deliverableType?: unknown;
      notes?: unknown;
      estimatedFeeUsd?: unknown;
    },
  ) {
    const creatorId = typeof body?.creatorId === 'string' ? body.creatorId : '';
    if (!creatorId) throw badRequest('creatorId là bắt buộc');
    const status =
      typeof body?.status === 'string'
        ? (body.status as CampaignCreatorStatus)
        : undefined;
    const deliverableType =
      typeof body?.deliverableType === 'string'
        ? (body.deliverableType as CampaignDeliverableType)
        : undefined;
    const notes = typeof body?.notes === 'string' ? body.notes : undefined;
    const estimatedFeeUsd =
      body?.estimatedFeeUsd === null || body?.estimatedFeeUsd === undefined
        ? body?.estimatedFeeUsd === null
          ? null
          : undefined
        : parseOptionalNumber(body.estimatedFeeUsd);
    return this.cp.upsertCampaignCreator(id, {
      creatorId,
      status,
      deliverableType,
      notes,
      estimatedFeeUsd,
    });
  }

  @Roles('admin', 'analyst')
  @Delete(':id/creators/:creatorId')
  removeCreator(@Param('id') id: string, @Param('creatorId') creatorId: string) {
    return this.cp.removeCampaignCreator(id, creatorId);
  }
}

@Controller()
export class CreatorPulseDataController {
  constructor(private readonly cp: CreatorPulseService) {}

  @Get('data/capabilities')
  capabilities() {
    return this.cp.getCapabilities();
  }

  @Roles('admin', 'analyst')
  @Post('data/snapshots')
  async recordSnapshot(
    @Body() body: { creatorId?: unknown; followers?: unknown; totalLikes?: unknown },
  ) {
    const creatorId = typeof body?.creatorId === 'string' ? body.creatorId : '';
    const followers = parseOptionalNumber(body?.followers);
    const totalLikes = parseOptionalNumber(body?.totalLikes);
    if (!creatorId || followers === undefined || followers < 0 || totalLikes === undefined || totalLikes < 0) {
      throw badRequest('creatorId, followers và totalLikes hợp lệ là bắt buộc');
    }
    return this.cp.recordSnapshot(creatorId, followers, totalLikes);
  }

  @Roles('admin', 'analyst')
  @Post('data/creators')
  ingestCreator(
    @Body()
    body: {
      username?: unknown;
      displayName?: unknown;
      mainCategory?: unknown;
      country?: unknown;
      followers?: unknown;
      totalLikes?: unknown;
      bio?: unknown;
      hashtags?: unknown;
    },
    @CurrentUser() user: RequestUser,
  ) {
    const username = typeof body?.username === 'string' ? body.username.trim() : '';
    const displayName = typeof body?.displayName === 'string' ? body.displayName.trim() : '';
    const followers = parseOptionalNumber(body?.followers);
    const totalLikes = parseOptionalNumber(body?.totalLikes);
    if (!username || !displayName || followers === undefined || followers < 0 || totalLikes === undefined || totalLikes < 0) {
      throw badRequest('Username, tên hiển thị, follower và tổng lượt thích là bắt buộc');
    }
    return this.cp.ingestCreator(
      {
        username,
        displayName,
        mainCategory: typeof body?.mainCategory === 'string' ? body.mainCategory : 'Lifestyle',
        country: typeof body?.country === 'string' ? body.country : 'VN',
        followers,
        totalLikes,
        bio: typeof body?.bio === 'string' ? body.bio : '',
        hashtags: Array.isArray(body?.hashtags)
          ? body.hashtags.filter((tag): tag is string => typeof tag === 'string')
          : [],
      },
      user.id,
    );
  }

  @Post('export/creators')
  exportCsv(@Body() body: Record<string, unknown>) {
    return this.cp.exportCreatorsCsv({
      ...creatorParams(body ?? {}),
      creatorIds: Array.isArray(body?.creatorIds)
        ? body.creatorIds.filter((id): id is string => typeof id === 'string')
        : undefined,
    });
  }

  @Post('assistant/query')
  async assistant(
    @Body() body: { question?: unknown; history?: unknown },
  ) {
    const question = typeof body?.question === 'string' ? body.question.trim() : '';
    if (!question) throw badRequest('Vui lòng nhập câu hỏi phân tích');
    const history = Array.isArray(body?.history)
      ? (body.history as Array<{ role?: unknown; content?: unknown }>).map((turn) => ({
          role: typeof turn?.role === 'string' ? turn.role : 'user',
          content: typeof turn?.content === 'string' ? turn.content : '',
        }))
      : [];
    return this.cp.queryAssistant(question, history);
  }
}
