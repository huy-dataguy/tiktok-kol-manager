import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAggregateER,
  calculateAverageVideoER,
  calculateEstimatedCpm,
  calculateFollowerGrowth,
  calculateMedian,
  calculateMedianVideoER,
  calculatePostingFrequencyPerWeek,
  calculateSimilarCreators,
  calculateVideoEngagementRate,
  classifyCreatorTier,
  computeCreatorSummary,
  deriveCollaborationFormat,
  escapeCsvCell,
  formatCompactNumber,
  formatCurrency,
  formatPercent,
  formatVnd,
  isLiveCommerceReady,
} from './metrics';
import type { CreatorProfileSnapshot, CreatorRecord, VideoRecord } from '../shared/types';

const makeVideo = (overrides: Partial<VideoRecord> = {}): VideoRecord => ({
  id: 'vid-1',
  creatorId: 'cr-1',
  caption: 'Test caption',
  publishedAt: '2026-11-10T10:00:00.000Z',
  durationSec: 45,
  views: 10000,
  likes: 500,
  comments: 50,
  shares: 50,
  hashtags: ['skincare'],
  musicTitle: 'Original Sound',
  associatedProductIds: [],
  isShopVideo: false,
  estimatedVideoGmvUsd: null,
  collectedAt: '2026-12-15T10:00:00.000Z',
  thumbnailTone: '#1E293B',
  ...overrides,
});

const makeCreator = (overrides: Partial<CreatorRecord> = {}): CreatorRecord => ({
  id: 'cr-1',
  tiktokCreatorId: '7001001',
  username: 'linh.glow',
  displayName: 'Linh Nguyen',
  avatarUrl: null,
  bio: 'Skincare routines',
  verified: true,
  country: 'US',
  language: 'en',
  mainCategory: 'Beauty & Skincare',
  secondaryCategories: ['Lifestyle'],
  followers: 250000,
  following: 120,
  totalLikes: 4500000,
  videoCount: 84,
  profileUrl: 'https://www.tiktok.com/@linh.glow',
  mcnAgency: null,
  contactEmail: null,
  hashtags: ['skincare', 'glassskin', 'spf'],
  commerce: {
    availability: 'not_collected',
    gmv30dUsd: null,
    itemsSold30d: null,
    overallGpmUsd: null,
    videoGpmUsd: null,
    liveGpmUsd: null,
    primaryRevenueSource: null,
    salesChannelSplit: null,
    categoryGmvBreakdown: null,
    referenceBookingRateUsd: null,
  },
  audience: {
    availability: 'not_collected',
    collectedAt: null,
    ageDistribution: null,
    genderDistribution: null,
    geoDistribution: null,
  },
  provenance: {
    sourcePlatform: 'tiktok',
    sourceId: '7001001',
    collectedAt: '2026-12-01T00:00:00.000Z',
    lastUpdatedAt: '2026-12-15T00:00:00.000Z',
    freshness: 'fresh',
    status: 'available',
  },
  ...overrides,
});

test('calculateVideoEngagementRate computes (likes+comments+shares)/views * 100 and handles null/zero safely', () => {
  assert.equal(calculateVideoEngagementRate(makeVideo()), 6);
  assert.equal(
    calculateVideoEngagementRate(makeVideo({ views: 0 })),
    null,
    'Division by zero must return null, never 0 or Infinity'
  );
  assert.equal(
    calculateVideoEngagementRate(makeVideo({ views: null })),
    null,
    'Missing views must return null'
  );
  assert.equal(
    calculateVideoEngagementRate(makeVideo({ shares: null })),
    null,
    'Missing interaction component must return null'
  );
  assert.equal(
    calculateVideoEngagementRate(makeVideo({ views: 1000, likes: 0, comments: 0, shares: 0 })),
    0,
    'Observed zero interactions with positive views must return 0'
  );
});

test('distinguishes Average Video ER, Median Video ER, and Aggregate ER accurately', () => {
  const videos: VideoRecord[] = [
    // ER = 10% (views 1,000, interactions 100)
    makeVideo({ id: 'v1', views: 1000, likes: 80, comments: 10, shares: 10 }),
    // ER = 4% (views 10,000, interactions 400)
    makeVideo({ id: 'v2', views: 10000, likes: 300, comments: 50, shares: 50 }),
    // ER = 2% (views 100,000, interactions 2,000)
    makeVideo({ id: 'v3', views: 100000, likes: 1600, comments: 200, shares: 200 }),
    // Missing views — must be excluded, not treated as 0
    makeVideo({ id: 'v4', views: null, likes: 100, comments: 10, shares: 5 }),
  ];

  // Average of [10, 4, 2] = 5.33%
  assert.equal(calculateAverageVideoER(videos), 5.33);
  // Median of [2, 4, 10] = 4%
  assert.equal(calculateMedianVideoER(videos), 4);
  // Aggregate = (100 + 400 + 2000) / (1000 + 10000 + 100000) * 100 = 2500 / 111000 * 100 = 2.25%
  assert.equal(calculateAggregateER(videos), 2.25);
});

test('calculateMedian handles odd, even, and empty arrays', () => {
  assert.equal(calculateMedian([]), null);
  assert.equal(calculateMedian([10, 50, 20]), 20);
  assert.equal(calculateMedian([10, 20, 30, 40]), 25);
});

test('calculateFollowerGrowth requires at least 2 snapshots and computes growth rate', () => {
  const single: CreatorProfileSnapshot[] = [
    {
      id: 's1',
      creatorId: 'cr-1',
      capturedAt: '2026-12-01T00:00:00.000Z',
      followers: 100000,
      following: 100,
      totalLikes: 1000000,
      videoCount: 50,
      avgViews30d: 40000,
    },
  ];
  assert.deepEqual(calculateFollowerGrowth(single), { absolute: null, ratePct: null });

  const multi: CreatorProfileSnapshot[] = [
    { ...single[0], id: 's2', capturedAt: '2026-12-15T00:00:00.000Z', followers: 112500 },
    single[0],
  ];
  assert.deepEqual(calculateFollowerGrowth(multi), { absolute: 12500, ratePct: 12.5 });
});

test('calculatePostingFrequencyPerWeek calculates weekly cadence across video span', () => {
  const videos = [
    makeVideo({ id: 'v1', publishedAt: '2026-11-01T00:00:00.000Z' }),
    makeVideo({ id: 'v2', publishedAt: '2026-11-08T00:00:00.000Z' }),
    makeVideo({ id: 'v3', publishedAt: '2026-11-15T00:00:00.000Z' }),
    makeVideo({ id: 'v4', publishedAt: '2026-11-22T00:00:00.000Z' }),
  ];
  // 4 videos over 21 days (3 weeks) = 1.3 videos/week
  assert.equal(calculatePostingFrequencyPerWeek(videos), 1.3);
  assert.equal(calculatePostingFrequencyPerWeek([videos[0]]), null);
});

test('calculateSimilarCreators ranks same-category peer higher and marks source as calculated', () => {
  const target = computeCreatorSummary(makeCreator(), [makeVideo()], [], []);
  const peer = computeCreatorSummary(
    makeCreator({
      id: 'cr-2',
      username: 'mei.skin',
      followers: 280000,
      hashtags: ['skincare', 'glassskin'],
    }),
    [makeVideo({ creatorId: 'cr-2' })],
    [],
    []
  );
  const unrelated = computeCreatorSummary(
    makeCreator({
      id: 'cr-3',
      username: 'gear.lab',
      mainCategory: 'Tech & Gadgets',
      secondaryCategories: ['Audio'],
      followers: 2400000,
      hashtags: ['desksetup', 'keyboard'],
    }),
    [makeVideo({ creatorId: 'cr-3', views: 500000, likes: 5000, comments: 200, shares: 100 })],
    [],
    []
  );

  const results = calculateSimilarCreators(target, [target, peer, unrelated], 5);
  assert.equal(results[0].creator.id, 'cr-2');
  assert.equal(results[0].source, 'calculated');
  assert.ok(results[0].similarityScore > (results[1]?.similarityScore ?? 0));
});

test('formatters render null as em-dash and neutralize CSV formula injection', () => {
  assert.equal(formatCompactNumber(null), '—');
  assert.equal(formatCompactNumber(0), '0');
  assert.equal(formatCompactNumber(1450000), '1.45M');
  assert.equal(formatPercent(null), '—');
  assert.equal(formatPercent(4.2, true), '+4.20%');
  assert.equal(formatCurrency(null), '—');
  assert.equal(formatCurrency(125400), '$125.4K');
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(escapeCsvCell('Hello, "World"'), '"Hello, ""World"""');
});

test('classifyCreatorTier segments all 5 Vietnamese KOL/KOC tiers accurately', () => {
  assert.equal(classifyCreatorTier(25000), 'nano');
  assert.equal(classifyCreatorTier(49999), 'nano');
  assert.equal(classifyCreatorTier(50000), 'micro');
  assert.equal(classifyCreatorTier(199999), 'micro');
  assert.equal(classifyCreatorTier(200000), 'mid');
  assert.equal(classifyCreatorTier(499999), 'mid');
  assert.equal(classifyCreatorTier(500000), 'macro');
  assert.equal(classifyCreatorTier(999999), 'macro');
  assert.equal(classifyCreatorTier(1000000), 'mega');
  assert.equal(classifyCreatorTier(2400000), 'mega');
});

test('calculateEstimatedCpm, deriveCollaborationFormat, and formatVnd handle edge cases safely', () => {
  assert.equal(calculateEstimatedCpm(2000, 400000), 5);
  assert.equal(calculateEstimatedCpm(null, 400000), null);
  assert.equal(calculateEstimatedCpm(2000, 0), null);

  assert.equal(deriveCollaborationFormat(makeCreator()), 'brand_seeding');
  const liveCreator = makeCreator({
    commerce: {
      ...makeCreator().commerce,
      availability: 'available',
      gmv30dUsd: 120000,
      primaryRevenueSource: 'live',
      liveGpmUsd: 35,
      salesChannelSplit: { videoPct: 25, livePct: 68, showcasePct: 7 },
    },
  });
  assert.equal(deriveCollaborationFormat(liveCreator), 'live_commerce');
  assert.equal(isLiveCommerceReady(liveCreator), true);
  assert.equal(isLiveCommerceReady(makeCreator()), false);

  assert.equal(formatVnd(null), '—');
  assert.equal(formatVnd(100000), '2,50 tỷ ₫');
  assert.equal(formatVnd(1200), '30 tr ₫');
  assert.equal(formatVnd(18, false), '450.000 ₫');
});
