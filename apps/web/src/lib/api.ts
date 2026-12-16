import { getAccessToken, refreshSession } from '../api/client';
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
  CreatorTier,
  OverviewResponse,
  PaginatedResponse,
  ProductRecord,
  RevenueSource,
  Shortlist,
  SimilarCreatorMatch,
  StoreCollaborationSummary,
  StoreRecord,
  TierBenchmarkRow,
  VideoWithComputed,
} from '../shared/types';

interface Envelope<T> {
  data?: T;
  meta?: Record<string, unknown>;
  error?: { code?: string; message?: string } | string;
}

async function rawFetch(url: string, init?: RequestInit): Promise<Response> {
  return fetch(url, init);
}

async function doRequest(url: string, init: RequestInit | undefined, retry = true): Promise<Response> {
  const headers: Record<string, string> = {
    ...((init?.headers as Record<string, string> | undefined) ?? {}),
  };
  if (init?.body != null && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const token = getAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await rawFetch(url, { ...init, headers, credentials: 'include' });
  if (res.status === 401 && token && retry) {
    const refreshed = await refreshSession();
    if (refreshed) return doRequest(url, init, false);
  }
  return res;
}

function errorMessage(body: Envelope<unknown> | null, status: number): string {
  const err = body?.error;
  if (typeof err === 'string' && err) return err;
  if (err && typeof err === 'object' && typeof err.message === 'string') return err.message;
  return `Request failed (${status})`;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await doRequest(url, init);
  const contentType = res.headers.get('content-type') ?? '';
  let body: Envelope<T> | T | null = null;
  if (contentType.includes('application/json')) {
    body = (await res.json().catch(() => null)) as Envelope<T> | T | null;
  }
  if (!res.ok) {
    throw new Error(errorMessage(body as Envelope<unknown> | null, res.status));
  }
  // The NestJS backend wraps every response in { data, meta }.
  if (body && typeof body === 'object' && 'data' in (body as Record<string, unknown>)) {
    const envelope = body as Envelope<T>;
    if (envelope.error) throw new Error(errorMessage(envelope, res.status));
    return envelope.data as T;
  }
  return body as T;
}

export interface CreatorFiltersPayload {
  search?: string;
  category?: string;
  tier?: CreatorTier | 'all' | '';
  collaborationFormat?: CollaborationFormat | 'all' | '';
  liveOnly?: boolean;
  maxBookingFeeUsd?: string;
  minFollowers?: string;
  maxFollowers?: string;
  minLikes?: string;
  minEr?: string;
  maxEr?: string;
  minGmv?: string;
  maxGmv?: string;
  revenueSource?: RevenueSource | '';
  commerceOnly?: boolean;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export interface EnrichedShortlist extends Omit<Shortlist, 'entries'> {
  entries: Array<{
    creatorId: string;
    addedAt: string;
    note: string;
    creator: CreatorComputedSummary | null;
  }>;
}

export interface EnrichedCampaign extends Omit<Campaign, 'creators'> {
  creators: Array<{
    creatorId: string;
    status: CampaignCreatorStatus;
    deliverableType?: CampaignDeliverableType;
    notes: string;
    estimatedFeeUsd: number | null;
    addedAt: string;
    creator: CreatorComputedSummary | null;
  }>;
}

export interface ProductAnalyticsItem extends ProductRecord {
  storeName: string;
  storeRating: number | null;
  associatedCreators: Array<{ id: string; username: string; displayName: string }>;
  videoCount: number;
}

export interface StoreAnalyticsItem extends StoreRecord {
  productCount: number;
  creatorCount: number;
  videoCount: number;
}

export interface SyncStatusSummary {
  snapshots: { status: string; last_ok_at: string | null } | null;
  archive: { status: string; last_ok_at: string | null } | null;
  metrics: { status: string; last_ok_at: string | null } | null;
  alerts: { status: string; last_ok_at: string | null } | null;
  dtkDatabase: string;
  watchlist: { total: number; failing: number };
  lagSeconds: number | null;
}

function buildQuery(filters: Record<string, unknown>): string {
  const sp = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '' && v !== false && v !== 'all') {
      sp.set(k, String(v));
    }
  });
  const text = sp.toString();
  return text ? `?${text}` : '';
}

export const api = {
  getOverview: () => requestJson<OverviewResponse>('/api/analytics/overview'),

  getFilterOptions: () =>
    requestJson<{ categories: string[]; revenueSources: RevenueSource[] }>(
      '/api/creators/filters'
    ),

  getCreators: (filters: CreatorFiltersPayload) =>
    requestJson<PaginatedResponse<CreatorComputedSummary>>(
      `/api/creators${buildQuery(filters as Record<string, unknown>)}`
    ),

  getCreatorById: (id: string) =>
    requestJson<CreatorComputedSummary>(`/api/creators/${encodeURIComponent(id)}`),

  getCreatorVideos: (
    id: string,
    params: {
      search?: string;
      sortBy?: string;
      sortDir?: 'asc' | 'desc';
      minViews?: string;
      shopOnly?: boolean;
      dateFrom?: string;
      dateTo?: string;
    } = {}
  ) =>
    requestJson<PaginatedResponse<VideoWithComputed>>(
      `/api/creators/${encodeURIComponent(id)}/videos${buildQuery(params)}`
    ),

  getCreatorMetrics: (id: string) =>
    requestJson<{
      creatorId: string;
      commerce: CreatorCommerceMetrics;
      computed: CreatorComputedSummary['computed'];
      snapshots: CreatorProfileSnapshot[];
    }>(`/api/creators/${encodeURIComponent(id)}/metrics`),

  getCreatorAudience: (id: string) =>
    requestJson<{
      creatorId: string;
      audience: CreatorAudienceDemographics;
      snapshots: CreatorProfileSnapshot[];
      engagementSummary: {
        medianViews: number | null;
        medianLikes: number | null;
        medianComments: number | null;
        medianShares: number | null;
        averageVideoEr: number | null;
        medianVideoEr: number | null;
        aggregateEr: number | null;
      };
    }>(`/api/creators/${encodeURIComponent(id)}/audience`),

  getCreatorProducts: (id: string) =>
    requestJson<{
      creatorId: string;
      products: Array<ProductRecord & { storeName: string; storeRating: number | null }>;
      collaborations: StoreCollaborationSummary[];
    }>(`/api/creators/${encodeURIComponent(id)}/products`),

  getSimilarCreators: (id: string) =>
    requestJson<{
      creatorId: string;
      methodology: string;
      items: SimilarCreatorMatch[];
    }>(`/api/creators/${encodeURIComponent(id)}/similar`),

  getAnalyticsCreators: () =>
    requestJson<{
      categoryDistribution: OverviewResponse['categoryDistribution'];
      tierDistribution: TierBenchmarkRow[];
      creators: CreatorComputedSummary[];
    }>('/api/analytics/creators'),

  getAnalyticsVideos: (params: {
    search?: string;
    sortBy?: string;
    sortDir?: 'asc' | 'desc';
    minViews?: string;
    shopOnly?: boolean;
    dateFrom?: string;
    dateTo?: string;
    page?: number;
    pageSize?: number;
  }) =>
    requestJson<PaginatedResponse<VideoWithComputed>>(
      `/api/analytics/videos${buildQuery(params)}`
    ),

  getAnalyticsProducts: (params: {
    search?: string;
    category?: string;
    sortBy?: string;
    sortDir?: 'asc' | 'desc';
  } = {}) =>
    requestJson<{ products: ProductAnalyticsItem[]; stores: StoreAnalyticsItem[] }>(
      `/api/analytics/products${buildQuery(params)}`
    ),

  getAnalyticsGrowth: () =>
    requestJson<{
      trackedWithHistoryCount: number;
      insufficientHistoryCount: number;
      topGrowingCreators: CreatorComputedSummary[];
      aggregateTimeline: Array<{
        date: string;
        totalFollowers: number;
        totalLikes: number;
        creatorCount: number;
      }>;
    }>('/api/analytics/growth'),

  compareCreators: (creatorIds: string[]) =>
    requestJson<{
      creators: Array<CreatorComputedSummary & { snapshots: CreatorProfileSnapshot[] }>;
      comparedAt: string;
    }>('/api/creators/compare', {
      method: 'POST',
      body: JSON.stringify({ creatorIds }),
    }),

  exportCreatorsCsv: async (payload: Record<string, unknown>): Promise<Blob> => {
    const data = await requestJson<unknown>('/api/export/creators', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const csv = typeof data === 'string' ? data : String(data ?? '');
    return new Blob([csv], { type: 'text/csv;charset=utf-8' });
  },

  // Shortlists
  getShortlists: () => requestJson<{ items: EnrichedShortlist[] }>('/api/shortlists'),

  createShortlist: (input: { name: string; description: string; niche: string }) =>
    requestJson<Shortlist>('/api/shortlists', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  deleteShortlist: (id: string) =>
    requestJson<{ deleted: boolean }>(`/api/shortlists/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  addCreatorToShortlist: (shortlistId: string, creatorId: string, note = '') =>
    requestJson<Shortlist>(`/api/shortlists/${encodeURIComponent(shortlistId)}/creators`, {
      method: 'POST',
      body: JSON.stringify({ creatorId, note }),
    }),

  updateShortlistNote: (shortlistId: string, creatorId: string, note: string) =>
    requestJson<Shortlist>(
      `/api/shortlists/${encodeURIComponent(shortlistId)}/creators/${encodeURIComponent(creatorId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ note }),
      }
    ),

  removeCreatorFromShortlist: (shortlistId: string, creatorId: string) =>
    requestJson<Shortlist>(
      `/api/shortlists/${encodeURIComponent(shortlistId)}/creators/${encodeURIComponent(creatorId)}`,
      { method: 'DELETE' }
    ),

  // Campaigns
  getCampaigns: () => requestJson<{ items: EnrichedCampaign[] }>('/api/campaigns'),

  createCampaign: (input: { name: string; objective: string; targetCategory: string }) =>
    requestJson<Campaign>('/api/campaigns', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  updateCampaignStatus: (id: string, status: Campaign['status']) =>
    requestJson<Campaign>(`/api/campaigns/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  upsertCampaignCreator: (
    campaignId: string,
    payload: {
      creatorId: string;
      status?: CampaignCreatorStatus;
      deliverableType?: CampaignDeliverableType;
      notes?: string;
      estimatedFeeUsd?: number | null;
    }
  ) =>
    requestJson<Campaign>(`/api/campaigns/${encodeURIComponent(campaignId)}/creators`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  removeCampaignCreator: (campaignId: string, creatorId: string) =>
    requestJson<Campaign>(
      `/api/campaigns/${encodeURIComponent(campaignId)}/creators/${encodeURIComponent(creatorId)}`,
      { method: 'DELETE' }
    ),

  // Data Management
  getCapabilities: () =>
    requestJson<{ capabilities: CapabilityAuditItem[]; overview: OverviewResponse }>(
      '/api/data/capabilities'
    ),

  recordSnapshot: (payload: { creatorId: string; followers: number; totalLikes: number }) =>
    requestJson<CreatorProfileSnapshot>('/api/data/snapshots', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  ingestCreator: (payload: {
    username: string;
    displayName: string;
    mainCategory: string;
    country?: string;
    followers: number;
    totalLikes: number;
    bio?: string;
    hashtags?: string[];
  }) =>
    requestJson<CreatorComputedSummary>('/api/data/creators', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Existing dtk sync endpoints (admin only for POST /sync/run)
  getSyncStatus: () => requestJson<SyncStatusSummary>('/api/sync/status'),
  runSync: (job: string) =>
    requestJson<Record<string, unknown>>('/api/sync/run', {
      method: 'POST',
      body: JSON.stringify({ job }),
    }),

  // AI Assistant (grounded server-side analysis)
  queryAssistant: (payload: {
    question: string;
    history: Array<{ role: 'user' | 'assistant'; content: string }>;
  }) =>
    requestJson<{ answer: string; model: string }>('/api/assistant/query', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
