import React, { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Search } from 'lucide-react';
import { api, type ProductAnalyticsItem, type StoreAnalyticsItem } from '../lib/api';
import { TIER_META_VI, translateCategory, translateTier } from '../lib/i18n';
import {
  formatCompactNumber,
  formatPercent,
  formatShortDate,
  formatVnd,
} from '../lib/metrics';
import type {
  CreatorComputedSummary,
  PaginatedResponse,
  TierBenchmarkRow,
  VideoWithComputed,
} from '../shared/types';
import {
  CreatorAvatar,
  EmptyState,
  ErrorState,
  MetricCard,
  PaginationBar,
  ProductThumbnail,
  SectionCard,
  TableSkeleton,
} from '../components/ui';

export type AnalyticsTab = 'creators' | 'videos' | 'products' | 'growth';

interface AnalyticsPageProps {
  onSelectCreator: (id: string) => void;
  initialTab?: AnalyticsTab;
  focusSection?: 'products' | 'stores';
}

export function AnalyticsPage({
  onSelectCreator,
  initialTab = 'creators',
  focusSection = 'products',
}: AnalyticsPageProps) {
  const [tab, setTab] = useState<AnalyticsTab>(initialTab);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  // Creators Analytics
  const [creatorAnalytics, setCreatorAnalytics] = useState<{
    categoryDistribution: Array<{
      category: string;
      creatorCount: number;
      avgEr: number | null;
      totalFollowers: number;
    }>;
    tierDistribution: TierBenchmarkRow[];
    creators: CreatorComputedSummary[];
  } | null>(null);
  const [loadingCreators, setLoadingCreators] = useState(false);

  // Videos Analytics
  const [videoSearch, setVideoSearch] = useState('');
  const [videoSort, setVideoSort] = useState<'views' | 'likes' | 'engagementRate' | 'publishedAt'>('views');
  const [videoShopOnly, setVideoShopOnly] = useState(false);
  const [videoPage, setVideoPage] = useState(1);
  const [videosResult, setVideosResult] = useState<PaginatedResponse<VideoWithComputed> | null>(null);
  const [loadingVideos, setLoadingVideos] = useState(false);

  // Products & Stores Analytics
  const [productSearch, setProductSearch] = useState('');
  const [productSort, setProductSort] = useState<'salesVolume30d' | 'priceUsd' | 'commissionRatePct' | 'videoCount'>(
    'salesVolume30d'
  );
  const [productsData, setProductsData] = useState<{
    products: ProductAnalyticsItem[];
    stores: StoreAnalyticsItem[];
  } | null>(null);
  const [loadingProducts, setLoadingProducts] = useState(false);

  // Growth Analytics
  const [growthData, setGrowthData] = useState<{
    trackedWithHistoryCount: number;
    insufficientHistoryCount: number;
    topGrowingCreators: CreatorComputedSummary[];
    aggregateTimeline: Array<{
      date: string;
      totalFollowers: number;
      totalLikes: number;
      creatorCount: number;
    }>;
  } | null>(null);
  const [loadingGrowth, setLoadingGrowth] = useState(false);

  useEffect(() => {
    setError(null);
    if (tab === 'creators' && !creatorAnalytics) {
      setLoadingCreators(true);
      api
        .getAnalyticsCreators()
        .then(setCreatorAnalytics)
        .catch((err) => setError(err instanceof Error ? err.message : 'Không thể tải phân tích nhà sáng tạo.'))
        .finally(() => setLoadingCreators(false));
    }
    if (tab === 'growth' && !growthData) {
      setLoadingGrowth(true);
      api
        .getAnalyticsGrowth()
        .then(setGrowthData)
        .catch((err) => setError(err instanceof Error ? err.message : 'Không thể tải phân tích tăng trưởng.'))
        .finally(() => setLoadingGrowth(false));
    }
  }, [tab, creatorAnalytics, growthData]);

  useEffect(() => {
    if (tab !== 'videos') return;
    setLoadingVideos(true);
    setError(null);
    const timer = window.setTimeout(() => {
      api
        .getAnalyticsVideos({
          search: videoSearch,
          sortBy: videoSort,
          sortDir: 'desc',
          shopOnly: videoShopOnly,
          page: videoPage,
          pageSize: 10,
        })
        .then(setVideosResult)
        .catch((err) => setError(err instanceof Error ? err.message : 'Không thể tải phân tích video.'))
        .finally(() => setLoadingVideos(false));
    }, 200);
    return () => window.clearTimeout(timer);
  }, [tab, videoSearch, videoSort, videoShopOnly, videoPage]);

  useEffect(() => {
    if (tab !== 'products') return;
    setLoadingProducts(true);
    setError(null);
    const timer = window.setTimeout(() => {
      api
        .getAnalyticsProducts({
          search: productSearch,
          sortBy: productSort,
          sortDir: 'desc',
        })
        .then(setProductsData)
        .catch((err) => setError(err instanceof Error ? err.message : 'Không thể tải phân tích sản phẩm.'))
        .finally(() => setLoadingProducts(false));
    }, 200);
    return () => window.clearTimeout(timer);
  }, [tab, productSearch, productSort]);

  return (
    <div className="space-y-5">
      {/* Sub-navigation Segmented Tabs */}
      <div
        role="tablist"
        aria-label="Các mô-đun phân tích"
        className="bg-white border border-slate-200 rounded-lg p-1.5 inline-flex flex-wrap items-center gap-1"
      >
        {(
          [
            { id: 'creators', label: 'Phân tích nhà sáng tạo' },
            { id: 'videos', label: 'Phân tích video' },
            { id: 'products', label: 'Sản phẩm & Cửa hàng' },
            { id: 'growth', label: 'Phân tích tăng trưởng' },
          ] as Array<{ id: AnalyticsTab; label: string }>
        ).map((item) => (
          <button
            key={item.id}
            role="tab"
            type="button"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === item.id
                ? 'bg-[#0B1628] text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error && <ErrorState message={error} />}

      {/* 1. CREATOR ANALYTICS */}
      {tab === 'creators' && (
        <div className="space-y-6">
          {loadingCreators || !creatorAnalytics ? (
            <SectionCard title="Đang tải chỉ số theo ngành hàng">
              <TableSkeleton rows={5} cols={4} />
            </SectionCard>
          ) : (
            <>
              {/* 5-Level KOL/KOC Benchmark Table for Enterprise Budget Allocation */}
              <SectionCard
                title="Đối chiếu hiệu suất theo cấp độ KOL/KOC (5 Level)"
                subtitle="So sánh lượt xem, tỷ lệ tương tác, GMV 30 ngày, báo giá booking và CPM tham khảo trung bình giữa các cấp độ"
                noPadding
              >
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                        <th className="py-2.5 pl-5 pr-3 whitespace-nowrap">Cấp độ KOL/KOC</th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">Số kênh</th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">Sẵn sàng LIVE</th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">View TB</th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">ER tổng TB</th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">GMV 30 ngày TB</th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">Booking TB</th>
                        <th className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">CPM / 1K view TB</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {creatorAnalytics.tierDistribution.map((row) => {
                        const meta = TIER_META_VI[row.tier];
                        return (
                          <tr key={row.tier} className="hover:bg-slate-50/80">
                            <td className="py-2.5 pl-5 pr-3">
                              <div className="font-semibold text-slate-900">{meta.label}</div>
                              <div className="text-[11px] text-slate-500">
                                {meta.range} · {meta.roleSummary}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                              {row.creatorCount}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                              {row.liveReadyCount}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                              {formatCompactNumber(row.avgViews)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-emerald-700">
                              {formatPercent(row.avgEr)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                              {row.avgGmv30dUsd !== null ? formatVnd(row.avgGmv30dUsd) : 'Chưa thu thập'}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                              {row.avgBookingRateUsd !== null ? formatVnd(row.avgBookingRateUsd) : 'Chưa có'}
                            </td>
                            <td className="py-2.5 pl-3 pr-5 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                              {row.avgCpmUsd !== null
                                ? formatVnd(row.avgCpmUsd, false)
                                : '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </SectionCard>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <SectionCard
                  title="Tỷ lệ tương tác trung bình theo ngành hàng"
                  subtitle="ER tổng hợp trung bình (%) của các nhà sáng tạo đã thu thập trong từng ngành hàng"
                >
                  <div className="h-[260px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={creatorAnalytics.categoryDistribution.map((c) => ({
                          ...c,
                          categoryLabel: translateCategory(c.category),
                        }))}
                        margin={{ top: 8, right: 16, left: 0, bottom: 28 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                        <XAxis
                          dataKey="categoryLabel"
                          tick={{ fontSize: 10, fill: '#475569' }}
                          interval={0}
                          angle={-14}
                          textAnchor="end"
                        />
                        <YAxis unit="%" tick={{ fontSize: 11, fill: '#64748B' }} width={44} />
                        <Tooltip formatter={(v: unknown) => [`${v}%`, 'ER trung bình ngành']} />
                        <Bar dataKey="avgEr" fill="#2563EB" radius={[4, 4, 0, 0]} barSize={28} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </SectionCard>

                <SectionCard
                  title="Tổng tệp Follower theo ngành hàng"
                  subtitle="Tổng lượng người theo dõi của các kênh đã thu thập trong từng ngành hàng"
                >
                  <div className="h-[260px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={creatorAnalytics.categoryDistribution.map((c) => ({
                          categoryLabel: translateCategory(c.category),
                          followersM: Number((c.totalFollowers / 1_000_000).toFixed(2)),
                        }))}
                        layout="vertical"
                        margin={{ top: 4, right: 20, left: 4, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                        <XAxis type="number" unit="M" tick={{ fontSize: 11, fill: '#64748B' }} />
                        <YAxis
                          type="category"
                          dataKey="categoryLabel"
                          width={142}
                          tick={{ fontSize: 11, fill: '#334155' }}
                        />
                        <Tooltip formatter={(v: unknown) => [`${v}M follower`, 'Tổng tiếp cận']} />
                        <Bar dataKey="followersM" fill="#0F172A" radius={[0, 4, 4, 0]} barSize={20} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </SectionCard>
              </div>

              <SectionCard
                title="Bảng đối chiếu theo ngành hàng"
                subtitle="Số lượng nhà sáng tạo, tổng follower và tỷ lệ tương tác trung bình"
                noPadding
              >
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                        <th className="py-2.5 pl-5 pr-3">Ngành hàng</th>
                        <th className="py-2.5 px-3 text-right">Nhà sáng tạo</th>
                        <th className="py-2.5 px-3 text-right">Tổng Follower</th>
                        <th className="py-2.5 pl-3 pr-5 text-right">ER tổng hợp TB</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {creatorAnalytics.categoryDistribution.map((row) => (
                        <tr key={row.category} className="hover:bg-slate-50/80">
                          <td className="py-2.5 pl-5 pr-3 font-medium text-slate-900">
                            {translateCategory(row.category)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                            {row.creatorCount}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                            {formatCompactNumber(row.totalFollowers)}
                          </td>
                          <td className="py-2.5 pl-3 pr-5 text-right font-mono tabular-nums font-medium text-slate-900">
                            {formatPercent(row.avgEr)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </SectionCard>
            </>
          )}
        </div>
      )}

      {/* 2. VIDEO ANALYTICS */}
      {tab === 'videos' && (
        <SectionCard
          title={`Phân tích video toàn hệ thống${videosResult ? ` (${videosResult.total})` : ''}`}
          subtitle="Tìm kiếm, sắp xếp và so sánh hiệu suất video trên toàn bộ tập dữ liệu đã thu thập"
          noPadding
          action={
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  aria-label="Tìm video theo nội dung, username hoặc hashtag"
                  value={videoSearch}
                  onChange={(e) => {
                    setVideoSearch(e.target.value);
                    setVideoPage(1);
                  }}
                  placeholder="Tìm mô tả hoặc hashtag..."
                  className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-md w-52 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={videoShopOnly}
                  onChange={(e) => {
                    setVideoShopOnly(e.target.checked);
                    setVideoPage(1);
                  }}
                  className="rounded border-slate-300 text-blue-600"
                />
                Chỉ video gắn giỏ hàng
              </label>
              <select
                aria-label="Sắp xếp video"
                value={videoSort}
                onChange={(e) => {
                  setVideoSort(e.target.value as 'views' | 'likes' | 'engagementRate' | 'publishedAt');
                  setVideoPage(1);
                }}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                <option value="views">Sắp xếp: Lượt xem</option>
                <option value="likes">Sắp xếp: Lượt thích</option>
                <option value="engagementRate">Sắp xếp: Tỷ lệ tương tác</option>
                <option value="publishedAt">Sắp xếp: Mới đăng nhất</option>
              </select>
            </div>
          }
        >
          {loadingVideos ? (
            <TableSkeleton rows={6} cols={6} />
          ) : !videosResult || videosResult.items.length === 0 ? (
            <EmptyState
              title="Không có video phù hợp"
              description="Thử xóa từ khóa tìm kiếm hoặc bỏ chọn bộ lọc chỉ video gắn giỏ hàng."
            />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                      <th className="py-2.5 pl-5 pr-3">Video & Nhà sáng tạo</th>
                      <th className="py-2.5 px-3 text-right">Lượt xem</th>
                      <th className="py-2.5 px-3 text-right">Lượt thích</th>
                      <th className="py-2.5 px-3 text-right">Bình luận</th>
                      <th className="py-2.5 px-3 text-right">Chia sẻ</th>
                      <th className="py-2.5 px-3 text-right">Video ER</th>
                      <th className="py-2.5 pl-3 pr-5 text-right">Ngày đăng</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {videosResult.items.map((v) => (
                      <tr key={v.id} className="hover:bg-slate-50/80">
                        <td className="py-3 pl-5 pr-3 max-w-md">
                          <div className="text-xs font-medium text-slate-900 line-clamp-1">{v.caption}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            <button
                              type="button"
                              onClick={() => onSelectCreator(v.creatorId)}
                              className="text-blue-600 hover:underline font-medium"
                            >
                              @{v.creatorUsername}
                            </button>
                            {' · '}
                            {translateCategory(v.creatorCategory)}
                            {v.isShopVideo ? ' · Gắn giỏ hàng' : ''}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900">
                          {formatCompactNumber(v.views)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                          {formatCompactNumber(v.likes)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                          {formatCompactNumber(v.comments)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                          {v.shares !== null ? formatCompactNumber(v.shares) : '—'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-slate-900">
                          {formatPercent(v.engagementRate)}
                        </td>
                        <td className="py-3 pl-3 pr-5 text-right text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">
                          {formatShortDate(v.publishedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <PaginationBar
                page={videosResult.page}
                totalPages={videosResult.totalPages}
                total={videosResult.total}
                pageSize={videosResult.pageSize}
                onPageChange={setVideoPage}
              />
            </>
          )}
        </SectionCard>
      )}

      {/* 3. PRODUCT & BRAND INTELLIGENCE */}
      {tab === 'products' && (
        <div className={focusSection === 'stores' ? 'flex flex-col-reverse gap-6' : 'flex flex-col gap-6'}>
          <SectionCard
            title="Phân tích sản phẩm quảng bá"
            subtitle="Sản phẩm TikTok Shop xếp hạng theo lượt bán 30 ngày, giá bán và mức hoa hồng tiếp thị liên kết"
            noPadding
            action={
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  aria-label="Tìm sản phẩm hoặc thương hiệu"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Tìm sản phẩm, thương hiệu..."
                  className="px-3 py-1.5 text-xs border border-slate-300 rounded-md w-48 focus:border-blue-600 focus:outline-none"
                />
                <select
                  aria-label="Sắp xếp sản phẩm"
                  value={productSort}
                  onChange={(e) =>
                    setProductSort(
                      e.target.value as 'salesVolume30d' | 'priceUsd' | 'commissionRatePct' | 'videoCount'
                    )
                  }
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                >
                  <option value="salesVolume30d">Sắp xếp: Lượt bán 30 ngày</option>
                  <option value="commissionRatePct">Sắp xếp: Tỷ lệ hoa hồng</option>
                  <option value="priceUsd">Sắp xếp: Giá bán (Cao đến thấp)</option>
                  <option value="videoCount">Sắp xếp: Số video gắn kèm</option>
                </select>
              </div>
            }
          >
            {loadingProducts || !productsData ? (
              <TableSkeleton rows={6} cols={6} />
            ) : productsData.products.length === 0 ? (
              <EmptyState
                title="Không có sản phẩm phù hợp"
                description="Xóa từ khóa tìm kiếm để xem toàn bộ sản phẩm TikTok Shop đã thu thập."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                      <th className="py-2.5 pl-5 pr-3">Sản phẩm</th>
                      <th className="py-2.5 px-3">Cửa hàng / Thương hiệu</th>
                      <th className="py-2.5 px-3 text-right">Giá bán</th>
                      <th className="py-2.5 px-3 text-right">Lượt bán 30 ngày</th>
                      <th className="py-2.5 px-3 text-right">Hoa hồng</th>
                      <th className="py-2.5 pl-3 pr-5 text-right">Kênh / Video</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {productsData.products.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/80">
                        <td className="py-3 pl-5 pr-3">
                          <div className="flex items-center gap-3">
                            <ProductThumbnail src={p.imageUrl} name={p.name} category={p.category} />
                            <div>
                              <div className="text-xs font-medium text-slate-900">{p.name}</div>
                              <div className="text-[11px] text-slate-500">{translateCategory(p.category)}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-xs">
                          <div className="font-medium text-slate-900">{p.storeName}</div>
                          <div className="text-slate-500">{p.brandName}</div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                          {formatVnd(p.priceUsd, false)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900">
                          {p.salesVolume30d !== null ? (
                            p.salesVolume30d.toLocaleString('vi-VN')
                          ) : (
                            <span className="text-xs font-sans text-slate-400">Chưa có</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800">
                          {p.commissionRatePct !== null ? `${p.commissionRatePct}%` : '—'}
                        </td>
                        <td className="py-3 pl-3 pr-5 text-right text-xs">
                          <div className="font-mono tabular-nums text-slate-800">
                            {p.associatedCreators.length} kênh · {p.videoCount} video
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {p.associatedCreators.map((c, idx) => (
                              <React.Fragment key={c.id}>
                                {idx > 0 && ' · '}
                                <button
                                  type="button"
                                  onClick={() => onSelectCreator(c.id)}
                                  className="text-blue-600 hover:underline"
                                >
                                  @{c.username}
                                </button>
                              </React.Fragment>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          {productsData && (
            <SectionCard
              title="Cửa hàng & Thương hiệu đang theo dõi"
              subtitle="Điểm đánh giá cửa hàng, độ phủ danh mục sản phẩm và mức độ hợp tác nhà sáng tạo"
              noPadding
            >
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                      <th className="py-2.5 pl-5 pr-3">Cửa hàng & Thương hiệu</th>
                      <th className="py-2.5 px-3">Ngành hàng</th>
                      <th className="py-2.5 px-3 text-right">Đánh giá</th>
                      <th className="py-2.5 px-3 text-right">Sản phẩm</th>
                      <th className="py-2.5 px-3 text-right">Nhà sáng tạo</th>
                      <th className="py-2.5 pl-3 pr-5 text-right">Video</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {productsData.stores.map((store) => (
                      <tr key={store.id} className="hover:bg-slate-50/80">
                        <td className="py-2.5 pl-5 pr-3">
                          <div className="font-medium text-slate-900 text-xs">{store.storeName}</div>
                          <div className="text-[11px] text-slate-500">{store.brandName}</div>
                        </td>
                        <td className="py-2.5 px-3 text-xs text-slate-700">
                          {translateCategory(store.category)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-slate-900">
                          {store.rating !== null ? (
                            `${store.rating.toFixed(1)} / 5.0`
                          ) : (
                            <span className="text-slate-400 font-sans">Chưa có</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-slate-800">
                          {store.productCount}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-slate-800">
                          {store.creatorCount}
                        </td>
                        <td className="py-2.5 pl-3 pr-5 text-right font-mono tabular-nums text-xs text-slate-800">
                          {store.videoCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          )}
        </div>
      )}

      {/* 4. GROWTH ANALYTICS */}
      {tab === 'growth' && (
        <div className="space-y-6">
          {loadingGrowth || !growthData ? (
            <SectionCard title="Đang tải dữ liệu tăng trưởng lịch sử">
              <TableSkeleton rows={5} cols={4} />
            </SectionCard>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <MetricCard
                  label="Kênh có lịch sử tăng trưởng"
                  value={growthData.trackedWithHistoryCount.toString()}
                  subtext="Ghi nhận tối thiểu 2 bản ghi định kỳ"
                />
                <MetricCard
                  label="Chưa đủ lịch sử"
                  value={growthData.insufficientHistoryCount.toString()}
                  subtext="Loại khỏi bảng xếp hạng tăng trưởng"
                />
                <MetricCard
                  label="Số mốc thời gian quan sát"
                  value={growthData.aggregateTimeline.length.toString()}
                  subtext="Các ngày lưu bản ghi cộng dồn"
                />
              </div>

              <SectionCard
                title="Tổng lượng Follower theo thời gian"
                subtitle="Tổng số người theo dõi trên toàn bộ các kênh có bản ghi tại từng mốc quan sát"
              >
                <div className="h-[250px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={growthData.aggregateTimeline.map((pt) => ({
                        date: pt.date.slice(5),
                        followersM: Number((pt.totalFollowers / 1_000_000).toFixed(2)),
                      }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
                      <YAxis unit="M" tick={{ fontSize: 11, fill: '#64748B' }} width={48} />
                      <Tooltip formatter={(v: unknown) => [`${v}M follower`, 'Tổng Follower']} />
                      <Area
                        type="monotone"
                        dataKey="followersM"
                        stroke="#16A34A"
                        fill="#DCFCE7"
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </SectionCard>

              <SectionCard
                title="Nhà sáng tạo tăng trưởng nhanh nhất (Theo kỳ lịch sử)"
                subtitle="Tính toán từ bản ghi hồ sơ sớm nhất đến bản ghi mới nhất đã lưu"
                noPadding
              >
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                        <th className="py-2.5 pl-5 pr-3">Nhà sáng tạo</th>
                        <th className="py-2.5 px-3 text-right">Follower hiện tại</th>
                        <th className="py-2.5 px-3 text-right">Tăng ròng</th>
                        <th className="py-2.5 px-3 text-right">Tỷ lệ tăng trưởng</th>
                        <th className="py-2.5 pl-3 pr-5 text-right">Số bản ghi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {growthData.topGrowingCreators.map((creator) => (
                        <tr key={creator.id} className="hover:bg-slate-50/80">
                          <td className="py-2.5 pl-5 pr-3">
                            <button
                              type="button"
                              onClick={() => onSelectCreator(creator.id)}
                              className="flex items-center gap-3 text-left group"
                            >
                              <CreatorAvatar
                                src={creator.avatarUrl}
                                name={creator.displayName}
                                size="sm"
                              />
                              <div>
                                <div className="text-xs font-medium text-slate-900 group-hover:text-blue-600">
                                  {creator.displayName}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  {translateTier(creator.computed.tier)} · {translateCategory(creator.mainCategory)}
                                </div>
                              </div>
                            </button>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                            {formatCompactNumber(creator.followers)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700 font-medium">
                            +{formatCompactNumber(creator.computed.followerGrowth30d)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700 font-medium">
                            {formatPercent(creator.computed.followerGrowthRate30d, true)}
                          </td>
                          <td className="py-2.5 pl-3 pr-5 text-right font-mono tabular-nums text-xs text-slate-500">
                            {creator.computed.snapshotCount}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </SectionCard>
            </>
          )}
        </div>
      )}
    </div>
  );
}
