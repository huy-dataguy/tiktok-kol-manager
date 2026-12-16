export type DataStatus =
  | 'available'
  | 'partial'
  | 'not_collected'
  | 'unsupported'
  | 'stale'
  | 'failed';

export type RevenueSource = 'video' | 'live' | 'showcase' | 'mixed';

export type CreatorTier = 'mega' | 'macro' | 'mid' | 'micro' | 'nano';

export type CollaborationFormat =
  | 'live_commerce'
  | 'video_ads'
  | 'multi_channel'
  | 'brand_seeding';

export type CampaignDeliverableType =
  | 'video_ads'
  | 'live_commerce'
  | 'shop_review'
  | 'seeding_koc'
  | 'brand_awareness';

export interface DataProvenance {
  sourcePlatform: 'tiktok' | 'tiktok_shop_connector' | 'manual_import';
  sourceId: string;
  collectedAt: string;
  lastUpdatedAt: string;
  freshness: 'fresh' | 'recent' | 'stale';
  status: DataStatus;
}

export interface CreatorCommerceMetrics {
  availability: DataStatus;
  gmv30dUsd: number | null;
  itemsSold30d: number | null;
  overallGpmUsd: number | null;
  videoGpmUsd: number | null;
  liveGpmUsd: number | null;
  primaryRevenueSource: RevenueSource | null;
  salesChannelSplit: {
    videoPct: number;
    livePct: number;
    showcasePct: number;
  } | null;
  categoryGmvBreakdown: Array<{
    category: string;
    gmvUsd: number;
    sharePct: number;
  }> | null;
  referenceBookingRateUsd: {
    amount: number;
    source: string;
    verified: boolean;
  } | null;
}

export interface CreatorAudienceDemographics {
  availability: DataStatus;
  collectedAt: string | null;
  ageDistribution: Array<{ bracket: string; pct: number }> | null;
  genderDistribution: Array<{ label: string; pct: number }> | null;
  geoDistribution: Array<{ country: string; code: string; pct: number }> | null;
}

export interface CreatorProfileSnapshot {
  id: string;
  creatorId: string;
  capturedAt: string;
  followers: number;
  following: number;
  totalLikes: number;
  videoCount: number;
  avgViews30d: number | null;
}

export interface CreatorRecord {
  id: string;
  tiktokCreatorId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  bio: string;
  verified: boolean;
  country: string;
  language: string;
  mainCategory: string;
  secondaryCategories: string[];
  followers: number;
  following: number;
  totalLikes: number;
  videoCount: number;
  profileUrl: string;
  mcnAgency: string | null;
  contactEmail: string | null;
  hashtags: string[];
  commerce: CreatorCommerceMetrics;
  audience: CreatorAudienceDemographics;
  provenance: DataProvenance;
}

export interface CreatorComputedSummary extends CreatorRecord {
  computed: {
    tier: CreatorTier;
    collaborationFormat: CollaborationFormat;
    liveReady: boolean;
    estimatedCpmUsd: number | null;
    collectedVideoCount: number;
    averageViews: number | null;
    medianViews: number | null;
    averageLikes: number | null;
    medianLikes: number | null;
    medianComments: number | null;
    medianShares: number | null;
    averageVideoEr: number | null;
    medianVideoEr: number | null;
    aggregateEr: number | null;
    followerGrowth30d: number | null;
    followerGrowthRate30d: number | null;
    postingFrequencyPerWeek: number | null;
    promotedProductCount: number;
    collaboratingStoreCount: number;
    snapshotCount: number;
  };
}

export interface VideoRecord {
  id: string;
  creatorId: string;
  caption: string;
  publishedAt: string;
  durationSec: number;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  hashtags: string[];
  musicTitle: string | null;
  associatedProductIds: string[];
  isShopVideo: boolean;
  estimatedVideoGmvUsd: number | null;
  collectedAt: string;
  thumbnailTone: string;
}

export interface VideoWithComputed extends VideoRecord {
  engagementRate: number | null;
  creatorUsername?: string;
  creatorDisplayName?: string;
  creatorCategory?: string;
  associatedProducts?: Array<{
    id: string;
    name: string;
    priceUsd: number;
    category: string;
  }>;
}

export interface ProductRecord {
  id: string;
  name: string;
  imageUrl: string | null;
  category: string;
  priceUsd: number;
  salesVolume30d: number | null;
  commissionRatePct: number | null;
  storeId: string;
  brandName: string;
  associatedCreatorIds: string[];
  associatedVideoIds: string[];
  availability: DataStatus;
  collectedAt: string;
}

export interface StoreRecord {
  id: string;
  storeName: string;
  brandName: string;
  category: string;
  rating: number | null;
  country: string;
  logoInitials: string;
  collectedAt: string;
}

export interface StoreCollaborationSummary {
  store: StoreRecord;
  associatedVideoCount: number;
  associatedProductCount: number;
  mostRecentCollaborationAt: string | null;
  products: Array<{
    id: string;
    name: string;
    priceUsd: number;
    salesVolume30d: number | null;
    commissionRatePct: number | null;
  }>;
}

export interface SimilarCreatorMatch {
  creator: CreatorComputedSummary;
  similarityScore: number;
  source: 'calculated';
  reasons: string[];
}

export interface ShortlistEntry {
  creatorId: string;
  addedAt: string;
  note: string;
}

export interface Shortlist {
  id: string;
  name: string;
  description: string;
  niche: string;
  createdAt: string;
  updatedAt: string;
  entries: ShortlistEntry[];
}

export type CampaignCreatorStatus =
  | 'identified'
  | 'shortlisted'
  | 'contacted'
  | 'negotiating'
  | 'confirmed'
  | 'declined';

export interface CampaignCreatorItem {
  creatorId: string;
  status: CampaignCreatorStatus;
  deliverableType?: CampaignDeliverableType;
  notes: string;
  estimatedFeeUsd: number | null;
  addedAt: string;
}

export interface Campaign {
  id: string;
  name: string;
  objective: string;
  targetCategory: string;
  status: 'planning' | 'active' | 'completed';
  createdAt: string;
  updatedAt: string;
  creators: CampaignCreatorItem[];
}

export interface CapabilityAuditItem {
  feature: string;
  status: 'available' | 'partial' | 'requires_collection' | 'unsupported';
  coveragePct: number | null;
  backingSource: string;
  notes: string;
}

export interface TierBenchmarkRow {
  tier: CreatorTier;
  creatorCount: number;
  liveReadyCount: number;
  avgEr: number | null;
  avgViews: number | null;
  avgGmv30dUsd: number | null;
  avgBookingRateUsd: number | null;
  avgCpmUsd: number | null;
  totalFollowers: number;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface OverviewResponse {
  totals: {
    creators: number;
    videos: number;
    products: number;
    stores: number;
    snapshots: number;
    commerceEnabledCreators: number;
    demographicsEnabledCreators: number;
    liveReadyCreators: number;
  };
  freshness: {
    latestCollectionAt: string;
    freshCreators: number;
    recentCreators: number;
    staleCreators: number;
  };
  topCreatorsByFollowers: CreatorComputedSummary[];
  topCreatorsByEngagement: CreatorComputedSummary[];
  recentlyUpdatedCreators: CreatorComputedSummary[];
  topVideosByViews: VideoWithComputed[];
  categoryDistribution: Array<{
    category: string;
    creatorCount: number;
    avgEr: number | null;
    totalFollowers: number;
  }>;
  tierDistribution: TierBenchmarkRow[];
  collectionTimeline: Array<{
    date: string;
    snapshotsRecorded: number;
    totalTrackedFollowers: number;
  }>;
}
