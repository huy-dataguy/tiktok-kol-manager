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
import { ArrowRight } from 'lucide-react';
import { api, type CreatorFiltersPayload } from '../lib/api';
import { apiGet } from '../api/client';
import type { TopMover } from '../types';
import { TIER_META_VI, translateCategory, translateTier } from '../lib/i18n';
import {
  formatCompactNumber,
  formatPercent,
  formatShortDate,
  METRIC_DEFINITIONS,
} from '../lib/metrics';
import type { OverviewResponse } from '../shared/types';
import {
  CreatorAvatar,
  DataStatusText,
  ErrorState,
  MetricCard,
  SectionCard,
  TableSkeleton,
} from '../components/ui';

interface OverviewPageProps {
  onSelectCreator: (creatorId: string) => void;
  onNavigate: (page: string) => void;
  onOpenDiscoverPreset?: (preset: Partial<CreatorFiltersPayload>) => void;
}

export function OverviewPage({
  onSelectCreator,
  onNavigate,
  onOpenDiscoverPreset,
}: OverviewPageProps) {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [moverMetric, setMoverMetric] = useState<'followers' | 'er' | 'medianViews'>('followers');
  const [moverWindow, setMoverWindow] = useState<'7d' | '30d'>('7d');
  const [movers, setMovers] = useState<TopMover[]>([]);
  const [moversLoading, setMoversLoading] = useState(false);

  const loadOverview = () => {
    setLoading(true);
    setError(null);
    api
      .getOverview()
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu tổng quan.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadOverview();
  }, []);

  useEffect(() => {
    setMoversLoading(true);
    apiGet<TopMover[]>(`/dashboard/top-movers?metric=${moverMetric}&window=${moverWindow}&limit=8`)
      .then(setMovers)
      .catch(() => setMovers([]))
      .finally(() => setMoversLoading(false));
  }, [moverMetric, moverWindow]);

  if (error) {
    return <ErrorState message={error} onRetry={loadOverview} />;
  }

  if (loading || !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bg-white border border-slate-200 rounded-lg p-4 h-[104px] animate-pulse" />
          ))}
        </div>
        <SectionCard title="Đang tải dữ liệu tổng quan">
          <TableSkeleton rows={5} cols={4} />
        </SectionCard>
      </div>
    );
  }

  const timelineData = data.collectionTimeline.map((pt) => ({
    date: pt.date.slice(5),
    followersM: Number((pt.totalTrackedFollowers / 1_000_000).toFixed(2)),
    snapshots: pt.snapshotsRecorded,
  }));

  const categoryChartData = data.categoryDistribution.map((item) => ({
    ...item,
    categoryLabel: translateCategory(item.category),
  }));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Tổng KOL/KOC đã thu thập"
          value={data.totals.creators.toLocaleString('vi-VN')}
          subtext={`${data.categoryDistribution.length} ngành hàng · ${data.freshness.freshCreators} kênh dữ liệu mới`}
        />
        <MetricCard
          label="Tổng video đã lập chỉ mục"
          value={data.totals.videos.toLocaleString('vi-VN')}
          subtext="Đủ lượt xem, thích, bình luận & chia sẻ"
        />
        <MetricCard
          label="Bản ghi lịch sử"
          value={data.totals.snapshots.toLocaleString('vi-VN')}
          subtext={`Cập nhật gần nhất ${formatShortDate(data.freshness.latestCollectionAt)}`}
        />
        <MetricCard
          label="Ngành hàng đang theo dõi"
          value={data.categoryDistribution.length.toString()}
          subtext={`${data.tierDistribution.length} cấp độ KOL/KOC · ${data.freshness.recentCreators + data.freshness.staleCreators} kênh cần cập nhật`}
        />
      </div>

      <SectionCard
        title="Hệ sinh thái KOL/KOC theo cấp độ (5 Level)"
        subtitle="Phân tầng theo quy mô follower — nhấn vào từng cấp độ để lọc nhanh"
        action={
          <button
            type="button"
            onClick={() =>
              onOpenDiscoverPreset
                ? onOpenDiscoverPreset({ sortBy: 'aggregateEr', sortDir: 'desc' })
                : onNavigate('discover')
            }
            className="text-xs font-medium text-blue-600 hover:text-blue-800 inline-flex items-center gap-1"
          >
            Khám phá theo ER
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {data.tierDistribution.map((row) => {
            const meta = TIER_META_VI[row.tier];
            return (
              <button
                key={row.tier}
                type="button"
                onClick={() =>
                  onOpenDiscoverPreset ? onOpenDiscoverPreset({ tier: row.tier }) : onNavigate('discover')
                }
                className="text-left rounded-lg border border-slate-200 bg-slate-50/50 hover:bg-white hover:border-blue-300 transition-colors p-3.5 group cursor-pointer"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 group-hover:text-blue-700">
                    {meta.label}
                  </span>
                  <span className="font-mono tabular-nums text-[11px] text-slate-500">{meta.range}</span>
                </div>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="font-mono tabular-nums text-xl font-semibold text-slate-900">
                    {row.creatorCount}
                  </span>
                  <span className="text-xs text-slate-500">kênh</span>
                </div>
                <div className="mt-2 pt-2 border-t border-slate-200/70 text-[11px] text-slate-600 space-y-0.5">
                  <div className="flex items-center justify-between">
                    <span>ER trung bình</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900">
                      {formatPercent(row.avgEr)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>View trung bình</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900">
                      {formatCompactNumber(row.avgViews)}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </SectionCard>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <SectionCard
          title="Xu hướng tổng tệp Follower theo dõi"
          subtitle="Tổng lượt theo dõi (triệu) qua các bản ghi lịch sử định kỳ"
          className="lg:col-span-7"
        >
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timelineData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="followersFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={{ stroke: '#CBD5E1' }} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} unit="M" width={48} />
                <Tooltip
                  formatter={(value: unknown) => [`${value}M follower`, 'Tổng tiếp cận']}
                  contentStyle={{ backgroundColor: '#0B1628', border: 'none', borderRadius: '6px', color: '#F8FAFC', fontSize: '12px' }}
                />
                <Area type="monotone" dataKey="followersM" stroke="#2563EB" strokeWidth={2} fill="url(#followersFill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              Độ mới dữ liệu:{' '}
              <strong className="text-emerald-700 font-medium">{data.freshness.freshCreators} mới nhất</strong>
              {' · '}
              <strong className="text-slate-700 font-medium">{data.freshness.recentCreators} gần đây</strong>
              {' · '}
              <strong className="text-amber-700 font-medium">{data.freshness.staleCreators} cần làm mới</strong>
            </span>
            <button
              type="button"
              onClick={() => onNavigate('data')}
              className="text-blue-600 hover:text-blue-800 font-medium inline-flex items-center gap-1"
            >
              Quản lý dữ liệu
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </SectionCard>

        <SectionCard
          title="Phân bổ nhà sáng tạo theo ngành hàng"
          subtitle="Số lượng nhà sáng tạo đã thu thập theo từng ngành hàng chính"
          className="lg:col-span-5"
        >
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryChartData} layout="vertical" margin={{ top: 4, right: 20, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={{ stroke: '#CBD5E1' }} tickLine={false} />
                <YAxis type="category" dataKey="categoryLabel" width={142} tick={{ fontSize: 11, fill: '#334155' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(value: unknown) => [`${value} nhà sáng tạo`, 'Số lượng']}
                  contentStyle={{ backgroundColor: '#0B1628', border: 'none', borderRadius: '6px', color: '#F8FAFC', fontSize: '12px' }}
                />
                <Bar dataKey="creatorCount" fill="#1E3A8A" radius={[0, 4, 4, 0]} barSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>{data.categoryDistribution.length} ngành hàng đang hoạt động</span>
            <button
              type="button"
              onClick={() => onNavigate('discover')}
              className="text-blue-600 hover:text-blue-800 font-medium inline-flex items-center gap-1"
            >
              Khám phá danh sách
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </SectionCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SectionCard
          title="Top nhà sáng tạo theo Follower"
          subtitle="Xếp hạng theo số lượt theo dõi mới nhất được ghi nhận"
          noPadding
          action={
            <button type="button" onClick={() => onNavigate('discover')} className="text-xs font-medium text-blue-600 hover:text-blue-800">
              Xem tất cả
            </button>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="py-2.5 pl-5 pr-3">Nhà sáng tạo</th>
                  <th className="py-2.5 px-3 text-right">Follower</th>
                  <th className="py-2.5 px-3 text-right">ER tổng hợp</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">Tăng 30 ngày</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {data.topCreatorsByFollowers.map((creator) => (
                  <tr key={creator.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 pl-5 pr-3">
                      <button type="button" onClick={() => onSelectCreator(creator.id)} className="flex items-center gap-3 text-left group">
                        <CreatorAvatar src={creator.avatarUrl} name={creator.displayName} size="sm" />
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 group-hover:text-blue-600 truncate">{creator.displayName}</div>
                          <div className="text-xs text-slate-500 truncate">
                            {translateTier(creator.computed.tier)} · {translateCategory(creator.mainCategory)}
                          </div>
                        </div>
                      </button>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                      {formatCompactNumber(creator.followers)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {formatPercent(creator.computed.aggregateEr)}
                    </td>
                    <td className="py-2.5 pl-3 pr-5 text-right font-mono tabular-nums text-slate-700">
                      {creator.computed.followerGrowthRate30d !== null ? (
                        <span className="text-emerald-700">{formatPercent(creator.computed.followerGrowthRate30d, true)}</span>
                      ) : (
                        <span className="text-xs text-slate-400 font-sans">Chưa đủ lịch sử</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>

        <SectionCard
          title="Top nhà sáng tạo theo tỷ lệ tương tác"
          subtitle={METRIC_DEFINITIONS.aggregate_er.formula}
          noPadding
          action={
            <button type="button" onClick={() => onNavigate('analytics')} className="text-xs font-medium text-blue-600 hover:text-blue-800">
              Mở phân tích
            </button>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="py-2.5 pl-5 pr-3">Nhà sáng tạo</th>
                  <th className="py-2.5 px-3 text-right">ER tổng hợp</th>
                  <th className="py-2.5 px-3 text-right">View trung vị</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">Tăng 30 ngày</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {data.topCreatorsByEngagement.map((creator) => (
                  <tr key={creator.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 pl-5 pr-3">
                      <button type="button" onClick={() => onSelectCreator(creator.id)} className="flex items-center gap-3 text-left group">
                        <CreatorAvatar src={creator.avatarUrl} name={creator.displayName} size="sm" />
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 group-hover:text-blue-600 truncate">{creator.displayName}</div>
                          <div className="text-xs text-slate-500 truncate">
                            {translateTier(creator.computed.tier)} · {translateCategory(creator.mainCategory)}
                          </div>
                        </div>
                      </button>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-emerald-700">
                      {formatPercent(creator.computed.aggregateEr)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {formatCompactNumber(creator.computed.medianViews)}
                    </td>
                    <td className="py-2.5 pl-3 pr-5 text-right font-mono tabular-nums text-slate-700">
                      {creator.computed.followerGrowthRate30d !== null ? (
                        <span className="text-emerald-700">{formatPercent(creator.computed.followerGrowthRate30d, true)}</span>
                      ) : (
                        <span className="text-xs text-slate-400 font-sans">Chưa đủ lịch sử</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <SectionCard
          title="Top video theo lượt xem"
          subtitle="Các video đã thu thập đạt lượt xem cao nhất kèm tỷ lệ tương tác tính toán"
          className="lg:col-span-7"
          noPadding
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="py-2.5 pl-5 pr-3">Video</th>
                  <th className="py-2.5 px-3 text-right">Lượt xem</th>
                  <th className="py-2.5 px-3 text-right">Lượt thích</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">Video ER</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {data.topVideosByViews.map((video) => (
                  <tr key={video.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 pl-5 pr-3 max-w-sm">
                      <button type="button" onClick={() => onSelectCreator(video.creatorId)} className="text-left group">
                        <div className="text-sm text-slate-900 group-hover:text-blue-600 line-clamp-1 font-medium">
                          {video.caption}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          @{video.creatorUsername} · {formatShortDate(video.publishedAt)}
                        </div>
                      </button>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                      {formatCompactNumber(video.views)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {formatCompactNumber(video.likes)}
                    </td>
                    <td className="py-2.5 pl-3 pr-5 text-right font-mono tabular-nums text-slate-700">
                      {formatPercent(video.engagementRate)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>

        <SectionCard
          title="Nhà sáng tạo cập nhật gần đây"
          subtitle="Độ mới dữ liệu và trạng thái nguồn thu thập"
          className="lg:col-span-5"
          noPadding
        >
          <div className="divide-y divide-slate-100">
            {data.recentlyUpdatedCreators.map((creator) => (
              <div key={creator.id} className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/80 transition-colors">
                <button type="button" onClick={() => onSelectCreator(creator.id)} className="flex items-center gap-3 min-w-0 text-left group">
                  <CreatorAvatar src={creator.avatarUrl} name={creator.displayName} size="sm" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 group-hover:text-blue-600 truncate">{creator.displayName}</div>
                    <div className="text-xs text-slate-500 truncate">
                      @{creator.username} · {formatShortDate(creator.provenance.lastUpdatedAt)}
                    </div>
                  </div>
                </button>
                <DataStatusText status={creator.provenance.status} />
              </div>
            ))}
          </div>
        </SectionCard>
      </div>

      <SectionCard
        title="Nhà sáng tạo biến động (Top movers)"
        subtitle="Xếp hạng theo mức tăng trưởng follower, ER hoặc median views so với kỳ trước"
        noPadding
        action={
          <div className="flex items-center gap-2">
            <select
              value={moverMetric}
              onChange={(e) => setMoverMetric(e.target.value as 'followers' | 'er' | 'medianViews')}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
            >
              <option value="followers">Follower</option>
              <option value="er">Tỷ lệ tương tác ER</option>
              <option value="medianViews">Median views</option>
            </select>
            <select
              value={moverWindow}
              onChange={(e) => setMoverWindow(e.target.value as '7d' | '30d')}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
            >
              <option value="7d">7 ngày</option>
              <option value="30d">30 ngày</option>
            </select>
          </div>
        }
      >
        {moversLoading ? (
          <TableSkeleton rows={4} cols={3} />
        ) : movers.length === 0 ? (
          <p className="text-xs text-slate-500 px-5 py-4">Chưa đủ dữ liệu lịch sử để tính biến động cho kỳ này.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="py-2.5 pl-5 pr-3">Nhà sáng tạo</th>
                  <th className="py-2.5 px-3 text-right">Giá trị hiện tại</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">Biến động {moverWindow === '7d' ? '7 ngày' : '30 ngày'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {movers.map((mover) => (
                  <tr key={mover.kolId} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 pl-5 pr-3">
                      <button type="button" onClick={() => onSelectCreator(mover.kolId)} className="text-left group">
                        <div className="font-medium text-slate-900 group-hover:text-blue-600">{mover.nickname}</div>
                        <div className="text-xs text-slate-500">@{mover.handle ?? '—'}</div>
                      </button>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                      {mover.value === null
                        ? '—'
                        : moverMetric === 'er'
                          ? formatPercent(mover.value * 100)
                          : formatCompactNumber(mover.value)}
                    </td>
                    <td className="py-2.5 pl-3 pr-5 text-right font-mono tabular-nums font-medium text-emerald-700">
                      {mover.delta !== null ? formatPercent(mover.delta * 100, true) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
