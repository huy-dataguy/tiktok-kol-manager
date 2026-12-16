import React, { useEffect, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowLeft, Bookmark, ExternalLink, GitCompare, Play, X } from 'lucide-react';
import { api } from '../lib/api';
import { apiGet } from '../api/client';
import type { KolAnalytics, KolInsights } from '../types';
import { translateCategory, translateTier } from '../lib/i18n';
import {
  formatCompactNumber,
  formatPercent,
  formatShortDate,
  METRIC_DEFINITIONS,
} from '../lib/metrics';
import type {
  CreatorComputedSummary,
  CreatorProfileSnapshot,
  SimilarCreatorMatch,
  VideoWithComputed,
} from '../shared/types';
import {
  CreatorAvatar,
  DataStatusText,
  EmptyState,
  ErrorState,
  MetricCard,
  SectionCard,
  TableSkeleton,
} from '../components/ui';
import { SaveToShortlistModal } from '../components/SaveToShortlistModal';

type ProfileTab = 'videos' | 'performance' | 'analytics' | 'insights' | 'history' | 'similar';

interface CreatorDetailPageProps {
  creatorId: string;
  onBack: () => void;
  onSelectCreator: (id: string) => void;
  onCompareCreators: (ids: string[]) => void;
}

export function CreatorDetailPage({
  creatorId,
  onBack,
  onSelectCreator,
  onCompareCreators,
}: CreatorDetailPageProps) {
  const [creator, setCreator] = useState<CreatorComputedSummary | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ProfileTab>('videos');
  const [showShortlistModal, setShowShortlistModal] = useState(false);
  const [selectedVideo, setSelectedVideo] = useState<VideoWithComputed | null>(null);
  const sectionRefs = useRef<Record<ProfileTab, HTMLElement | null>>({
    videos: null,
    performance: null,
    analytics: null,
    insights: null,
    history: null,
    similar: null,
  });
  const scrollTimeoutRef = useRef<number | null>(null);

  const [videosData, setVideosData] = useState<VideoWithComputed[] | null>(null);
  const [videosLoading, setVideosLoading] = useState(false);
  const [videoSort, setVideoSort] = useState<'views' | 'likes' | 'engagementRate' | 'publishedAt'>('views');

  const [perfData, setPerfData] = useState<{
    computed: CreatorComputedSummary['computed'];
    snapshots: CreatorProfileSnapshot[];
  } | null>(null);
  const [perfLoading, setPerfLoading] = useState(false);

  const [analyticsData, setAnalyticsData] = useState<KolAnalytics | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);

  const [insightsData, setInsightsData] = useState<KolInsights | null>(null);
  const [insightsLoading, setInsightsLoading] = useState(true);
  const [insightsError, setInsightsError] = useState<string | null>(null);

  const [historyData, setHistoryData] = useState<{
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
  } | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);

  const [similarData, setSimilarData] = useState<{
    methodology: string;
    items: SimilarCreatorMatch[];
  } | null>(null);
  const [similarLoading, setSimilarLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoadingProfile(true);
    setProfileError(null);
    setActiveTab('videos');
    setVideosData(null);
    setPerfData(null);
    setHistoryData(null);
    setSimilarData(null);
    setSelectedVideo(null);
    setPerfLoading(true);
    setHistoryLoading(true);
    setSimilarLoading(true);
    setAnalyticsData(null);
    setAnalyticsError(null);
    setAnalyticsLoading(true);
    setInsightsData(null);
    setInsightsError(null);
    setInsightsLoading(true);

    api
      .getCreatorById(creatorId)
      .then((res) => {
        if (!cancelled) setCreator(res);
      })
      .catch((err) => {
        if (!cancelled) setProfileError(err instanceof Error ? err.message : 'Không thể tải hồ sơ nhà sáng tạo.');
      })
      .finally(() => {
        if (!cancelled) setLoadingProfile(false);
      });

    api
      .getCreatorMetrics(creatorId)
      .then((res) => {
        if (!cancelled) setPerfData({ computed: res.computed, snapshots: res.snapshots });
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setPerfLoading(false);
      });

    apiGet<KolAnalytics>(`/kols/${creatorId}/analytics`)
      .then((res) => {
        if (!cancelled) setAnalyticsData(res);
      })
      .catch((err) => {
        if (!cancelled) setAnalyticsError(err instanceof Error ? err.message : 'Không tải được phân tích nâng cao.');
      })
      .finally(() => {
        if (!cancelled) setAnalyticsLoading(false);
      });

    apiGet<KolInsights>(`/kols/${creatorId}/insights`)
      .then((res) => {
        if (!cancelled) setInsightsData(res);
      })
      .catch((err) => {
        if (!cancelled) setInsightsError(err instanceof Error ? err.message : 'Không tải được dữ liệu nội dung.');
      })
      .finally(() => {
        if (!cancelled) setInsightsLoading(false);
      });

    api
      .getCreatorAudience(creatorId)
      .then((res) => {
        if (!cancelled) setHistoryData({ snapshots: res.snapshots, engagementSummary: res.engagementSummary });
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });

    api
      .getSimilarCreators(creatorId)
      .then((res) => {
        if (!cancelled) setSimilarData(res);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setSimilarLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [creatorId]);

  useEffect(() => {
    let cancelled = false;
    setVideosLoading(true);
    api
      .getCreatorVideos(creatorId, { sortBy: videoSort, sortDir: 'desc' })
      .then((res) => {
        if (!cancelled) setVideosData(res.items);
      })
      .catch(() => {
        if (!cancelled) setVideosData([]);
      })
      .finally(() => {
        if (!cancelled) setVideosLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [creatorId, videoSort]);

  useEffect(() => {
    if (loadingProfile || !creator) return;
    function updateActiveSectionFromScroll() {
      const entries: Array<[ProfileTab, number]> = [];
      (Object.keys(sectionRefs.current) as ProfileTab[]).forEach((key) => {
        const el = sectionRefs.current[key];
        if (el) entries.push([key, Math.abs(el.getBoundingClientRect().top - 160)]);
      });
      if (entries.length === 0) return;
      entries.sort((a, b) => a[1] - b[1]);
      setActiveTab(entries[0][0]);
    }
    window.addEventListener('scroll', updateActiveSectionFromScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateActiveSectionFromScroll);
      if (scrollTimeoutRef.current !== null) window.clearTimeout(scrollTimeoutRef.current);
    };
  }, [loadingProfile, creator]);

  function scrollToSection(id: ProfileTab) {
    setActiveTab(id);
    const el = sectionRefs.current[id];
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY - 154;
    window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    if (scrollTimeoutRef.current !== null) window.clearTimeout(scrollTimeoutRef.current);
  }

  if (profileError) {
    return (
      <div className="space-y-4">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900">
          <ArrowLeft className="w-3.5 h-3.5" />
          Quay lại khám phá
        </button>
        <ErrorState message={profileError} />
      </div>
    );
  }

  if (loadingProfile || !creator) {
    return (
      <SectionCard title="Đang tải hồ sơ phân tích nhà sáng tạo">
        <TableSkeleton rows={6} cols={4} />
      </SectionCard>
    );
  }

  const tabs: Array<{ id: ProfileTab; label: string }> = [
    { id: 'videos', label: `Video (${creator.computed.collectedVideoCount})` },
    { id: 'performance', label: 'Hiệu suất' },
    { id: 'analytics', label: 'Phân tích nâng cao' },
    { id: 'insights', label: 'Nội dung & giờ đăng' },
    { id: 'history', label: 'Lịch sử & tương tác' },
    { id: 'similar', label: 'Kênh tương tự' },
  ];

  const ratioPct = (value: number | null | undefined): string =>
    value === null || value === undefined ? '—' : formatPercent(value * 100);
  const trendLabel: Record<'up' | 'flat' | 'down', string> = { up: 'Tăng', flat: 'Đi ngang', down: 'Giảm' };
  const trendClass: Record<'up' | 'flat' | 'down', string> = {
    up: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    flat: 'text-slate-600 bg-slate-50 border-slate-200',
    down: 'text-red-700 bg-red-50 border-red-200',
  };
  const weekdayLabels = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
  const heatmapByKey = new Map((insightsData?.heatmap ?? []).map((cell) => [`${cell.weekday}-${cell.hour}`, cell.count]));
  const maxHeat = Math.max(1, ...(insightsData?.heatmap ?? []).map((cell) => cell.count));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900">
          <ArrowLeft className="w-3.5 h-3.5" />
          Quay lại danh sách
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onCompareCreators([creator.id])}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <GitCompare className="w-3.5 h-3.5" />
            So sánh kênh
          </button>
          <button
            type="button"
            onClick={() => setShowShortlistModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors whitespace-nowrap"
          >
            <Bookmark className="w-3.5 h-3.5" />
            Lưu vào danh sách
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-4 xl:col-span-3 lg:sticky lg:top-[104px] bg-white border border-slate-200 rounded-lg p-5 space-y-5">
          <div className="flex items-start gap-3.5">
            <CreatorAvatar src={creator.avatarUrl} name={creator.displayName} size="lg" />
            <div className="min-w-0">
              <h1 className="text-base font-bold text-slate-900 truncate">{creator.displayName}</h1>
              <p className="text-xs text-slate-500 font-mono truncate">@{creator.username}</p>
              <p className="text-xs text-slate-600 mt-1">
                <strong className="font-semibold text-slate-800">{translateTier(creator.computed.tier)}</strong>
                {' · '}
                {translateCategory(creator.mainCategory)}
              </p>
            </div>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">{creator.bio}</p>

          <div className="grid grid-cols-2 gap-3 pt-4 border-t border-slate-100">
            <div>
              <div className="text-xs text-slate-500">Follower</div>
              <div className="font-mono tabular-nums text-base font-semibold text-slate-900 mt-0.5">
                {formatCompactNumber(creator.followers)}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Tổng lượt thích</div>
              <div className="font-mono tabular-nums text-base font-semibold text-slate-900 mt-0.5">
                {formatCompactNumber(creator.totalLikes)}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">ER tổng hợp</div>
              <div className="font-mono tabular-nums text-base font-semibold text-slate-900 mt-0.5">
                {formatPercent(creator.computed.aggregateEr)}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">View trung bình</div>
              <div className="font-mono tabular-nums text-base font-semibold text-slate-900 mt-0.5">
                {formatCompactNumber(creator.computed.averageViews)}
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">TikTok ID</span>
              <span className="font-mono tabular-nums text-slate-700 truncate max-w-[170px]">{creator.tiktokCreatorId}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Số video / ghi chú</span>
              <span className="font-mono tabular-nums text-slate-700">
                {formatCompactNumber(creator.videoCount)} / {formatCompactNumber(creator.computed.snapshotCount)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Độ mới dữ liệu</span>
              <DataStatusText status={creator.provenance.status} />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Cập nhật lần cuối</span>
              <span className="font-mono tabular-nums text-slate-700">{formatShortDate(creator.provenance.lastUpdatedAt)}</span>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-2 text-xs">
            <div className="text-slate-500">Hashtag thường dùng</div>
            <p className="text-slate-700 leading-relaxed">
              {creator.hashtags.length > 0 ? creator.hashtags.map((h) => `#${h}`).join(' · ') : 'Chưa có hashtag'}
            </p>
            <a href={creator.profileUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-blue-600 hover:text-blue-800 font-medium pt-1">
              Mở kênh trên TikTok
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </aside>

        <div className="lg:col-span-8 xl:col-span-9 space-y-7">
          <div className="sticky top-16 lg:top-[82px] z-20 -mt-2 pt-2.5 pb-1 bg-[#F6F8FB]">
            <div role="navigation" aria-label="Các mục phân tích nhà sáng tạo" className="bg-white/95 backdrop-blur-sm border border-slate-200 rounded-lg p-1.5 shadow-sm flex items-center gap-1 overflow-x-auto">
              {tabs.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-current={active ? 'location' : undefined}
                    onClick={() => scrollToSection(tab.id)}
                    className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active ? 'bg-[#0B1628] text-white' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <section id="creator-section-videos" ref={(el) => { sectionRefs.current.videos = el; }} className="scroll-mt-[156px]">
            <SectionCard
              title="Hiệu suất video đã thu thập"
              subtitle="Lượt xem, tương tác và tỷ lệ ER tính toán từ dữ liệu công khai TikTok"
              noPadding
              action={
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <select
                    aria-label="Sắp xếp video"
                    value={videoSort}
                    onChange={(e) => setVideoSort(e.target.value as 'views' | 'likes' | 'engagementRate' | 'publishedAt')}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  >
                    <option value="views">Sắp xếp: Lượt xem</option>
                    <option value="likes">Sắp xếp: Lượt thích</option>
                    <option value="engagementRate">Sắp xếp: Tỷ lệ tương tác</option>
                    <option value="publishedAt">Sắp xếp: Ngày đăng</option>
                  </select>
                </div>
              }
            >
              {videosLoading ? (
                <TableSkeleton rows={4} cols={6} />
              ) : !videosData || videosData.length === 0 ? (
                <EmptyState title="Không tìm thấy video phù hợp" description="Chưa có video nào được thu thập cho nhà sáng tạo này." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                        <th className="py-2.5 pl-5 pr-3">Video</th>
                        <th className="py-2.5 px-3 text-right">Lượt xem</th>
                        <th className="py-2.5 px-3 text-right">Lượt thích</th>
                        <th className="py-2.5 px-3 text-right">Bình luận</th>
                        <th className="py-2.5 px-3 text-right">Chia sẻ</th>
                        <th className="py-2.5 px-3 text-right">Video ER</th>
                        <th className="py-2.5 pl-3 pr-5 text-right">Ngày đăng</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {videosData.map((v) => (
                        <tr key={v.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 pl-5 pr-3 max-w-md">
                            <button type="button" onClick={() => setSelectedVideo(v)} className="flex items-start gap-3 text-left group">
                              <div style={{ backgroundColor: v.thumbnailTone }} className="w-11 h-14 rounded shrink-0 flex flex-col items-center justify-center text-white/90 text-[10px] font-mono">
                                <Play className="w-3.5 h-3.5 mb-0.5" />
                                {v.durationSec}s
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-medium text-slate-900 group-hover:text-blue-600 line-clamp-2 leading-snug">{v.caption}</div>
                                <div className="text-[11px] text-slate-500 mt-1">
                                  {v.hashtags.slice(0, 3).map((tag) => `#${tag}`).join(' ') || 'Không có hashtag'}
                                </div>
                              </div>
                            </button>
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900">{formatCompactNumber(v.views)}</td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">{formatCompactNumber(v.likes)}</td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">{formatCompactNumber(v.comments)}</td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                            {v.shares !== null ? formatCompactNumber(v.shares) : <span className="text-xs font-sans text-slate-400">Thiếu</span>}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums font-medium">
                            {v.engagementRate !== null ? (
                              <span className="text-slate-900">{formatPercent(v.engagementRate)}</span>
                            ) : (
                              <span className="text-xs font-sans font-normal text-slate-400">Chưa đủ</span>
                            )}
                          </td>
                          <td className="py-3 pl-3 pr-5 text-right text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">
                            {formatShortDate(v.publishedAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </SectionCard>
          </section>

          <section id="creator-section-performance" ref={(el) => { sectionRefs.current.performance = el; }} className="scroll-mt-[156px] space-y-5">
            {perfLoading || !perfData ? (
              <SectionCard title="Đang tải chỉ số hiệu suất">
                <TableSkeleton rows={4} cols={4} />
              </SectionCard>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <MetricCard
                    label="ER tổng hợp"
                    value={formatPercent(perfData.computed.aggregateEr)}
                    unavailable={perfData.computed.aggregateEr === null}
                    tooltip={METRIC_DEFINITIONS.aggregate_er.formula}
                    subtext="Tổng tương tác / tổng lượt xem"
                  />
                  <MetricCard
                    label="ER trung bình video"
                    value={formatPercent(perfData.computed.averageVideoEr)}
                    unavailable={perfData.computed.averageVideoEr === null}
                    tooltip={METRIC_DEFINITIONS.average_video_er.formula}
                    subtext="Trung bình ER từng video"
                  />
                  <MetricCard
                    label="ER trung vị video"
                    value={formatPercent(perfData.computed.medianVideoEr)}
                    unavailable={perfData.computed.medianVideoEr === null}
                    tooltip={METRIC_DEFINITIONS.median_video_er.formula}
                    subtext="Ổn định, ít nhiễu bởi video viral"
                  />
                  <MetricCard
                    label="Tần suất đăng bài"
                    value={perfData.computed.postingFrequencyPerWeek !== null ? `${perfData.computed.postingFrequencyPerWeek}/tuần` : '—'}
                    unavailable={perfData.computed.postingFrequencyPerWeek === null}
                    subtext={`View TB ${formatCompactNumber(perfData.computed.averageViews)}`}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <MetricCard
                    label="Lượt xem trung bình"
                    value={formatCompactNumber(perfData.computed.averageViews)}
                    unavailable={perfData.computed.averageViews === null}
                    tooltip={METRIC_DEFINITIONS.average_views.formula}
                  />
                  <MetricCard
                    label="Lượt xem trung vị"
                    value={formatCompactNumber(perfData.computed.medianViews)}
                    unavailable={perfData.computed.medianViews === null}
                    tooltip={METRIC_DEFINITIONS.median_views.formula}
                  />
                  <MetricCard
                    label="Tăng trưởng Follower 30 ngày"
                    value={formatCompactNumber(perfData.computed.followerGrowth30d)}
                    unavailable={perfData.computed.followerGrowth30d === null}
                    tooltip={METRIC_DEFINITIONS.follower_growth.formula}
                  />
                  <MetricCard
                    label="Tốc độ tăng trưởng 30 ngày"
                    value={formatPercent(perfData.computed.followerGrowthRate30d, true)}
                    unavailable={perfData.computed.followerGrowthRate30d === null}
                    tooltip={METRIC_DEFINITIONS.follower_growth_rate.formula}
                  />
                </div>
              </>
            )}
          </section>

          <section id="creator-section-analytics" ref={(el) => { sectionRefs.current.analytics = el; }} className="scroll-mt-[156px] space-y-5">
            {analyticsLoading ? (
              <SectionCard title="Đang tải phân tích nâng cao">
                <TableSkeleton rows={5} cols={4} />
              </SectionCard>
            ) : analyticsError || !analyticsData ? (
              <SectionCard title="Phân tích nâng cao">
                <p className="text-xs text-slate-500">{analyticsError ?? 'Chưa đủ dữ liệu phân tích nâng cao.'}</p>
              </SectionCard>
            ) : (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
                  {[
                    ['Tăng trưởng 7 ngày', ratioPct(analyticsData.growth.growth7d)],
                    ['Tăng trưởng 30 ngày', ratioPct(analyticsData.growth.growth30d)],
                    ['Tăng trưởng 90 ngày', ratioPct(analyticsData.growth.growth90d)],
                    ['TB mỗi ngày (30d)', ratioPct(analyticsData.growth.avgDailyGrowth30)],
                    ['Ngày tăng / 30', `${analyticsData.growth.positiveDays30}/30`],
                    ['Biến động 30d', ratioPct(analyticsData.growth.volatility30)],
                  ].map(([label, value]) => (
                    <div key={label} className="bg-white border border-slate-200 rounded-lg p-3">
                      <div className="text-[11px] text-slate-500">{label}</div>
                      <div className="font-mono tabular-nums text-base font-semibold text-slate-900 mt-1">{value}</div>
                    </div>
                  ))}
                </div>

                <SectionCard
                  title="Tăng trưởng Follower & đường trung bình động"
                  subtitle="Follower theo ngày kèm MA7 và MA30 từ lịch sử đã thu thập"
                  action={
                    <span className={`px-2 py-1 rounded-md border text-[11px] font-medium ${trendClass[analyticsData.growth.trend]}`}>
                      Xu hướng: {trendLabel[analyticsData.growth.trend]}
                    </span>
                  }
                >
                  <div className="h-[260px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart
                        data={analyticsData.growth.series.map((point) => ({
                          date: point.day.slice(5),
                          followers: point.followers,
                          ma7: point.ma7,
                          ma30: point.ma30,
                        }))}
                        margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#64748B' }} />
                        <YAxis tickFormatter={(v) => formatCompactNumber(Number(v))} tick={{ fontSize: 10, fill: '#64748B' }} width={56} />
                        <Tooltip formatter={(value: unknown, name: unknown) => [formatCompactNumber(Number(value)), String(name)]} />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                        <Line type="monotone" dataKey="followers" name="Follower" stroke="#2563EB" strokeWidth={2} dot={false} />
                        <Line type="monotone" dataKey="ma7" name="MA 7 ngày" stroke="#0EA5E9" strokeWidth={1.5} dot={false} />
                        <Line type="monotone" dataKey="ma30" name="MA 30 ngày" stroke="#F59E0B" strokeWidth={1.5} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </SectionCard>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <SectionCard title="Nhịp đăng bài 12 tuần" subtitle="Số bài đăng theo tuần từ video đã thu thập">
                    <div className="h-[190px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={analyticsData.cadence.weekly.map((item) => ({ name: item.week.slice(5), posts: item.posts }))}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                          <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748B' }} interval={0} />
                          <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#64748B' }} width={32} />
                          <Tooltip formatter={(value: unknown) => [`${value} bài`, 'Số bài']} />
                          <Bar dataKey="posts" fill="#2563EB" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="grid grid-cols-3 gap-2 mt-3 text-[11px]">
                      <div className="bg-slate-50 rounded-md p-2"><div className="text-slate-500">Bài / 7 ngày</div><div className="font-mono font-semibold text-slate-900">{analyticsData.cadence.posts7d}</div></div>
                      <div className="bg-slate-50 rounded-md p-2"><div className="text-slate-500">Bài / 30 ngày</div><div className="font-mono font-semibold text-slate-900">{analyticsData.cadence.posts30d}</div></div>
                      <div className="bg-slate-50 rounded-md p-2"><div className="text-slate-500">Bài / 90 ngày</div><div className="font-mono font-semibold text-slate-900">{analyticsData.cadence.posts90d}</div></div>
                      <div className="bg-slate-50 rounded-md p-2"><div className="text-slate-500">Bài / tuần</div><div className="font-mono font-semibold text-slate-900">{analyticsData.cadence.postsPerWeek30}</div></div>
                      <div className="bg-slate-50 rounded-md p-2"><div className="text-slate-500">Gap TB 30d</div><div className="font-mono font-semibold text-slate-900">{analyticsData.cadence.avgGapDays30 ?? '—'} ngày</div></div>
                      <div className="bg-slate-50 rounded-md p-2"><div className="text-slate-500">Gap lớn nhất</div><div className="font-mono font-semibold text-slate-900">{analyticsData.cadence.maxGapDays30 ?? '—'} ngày</div></div>
                    </div>
                  </SectionCard>

                  <SectionCard title="Độ bền view (proxy từ snapshot)" subtitle="Tỷ lệ view tích lũy theo ngày kể từ ngày đăng">
                    <div className="h-[190px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={analyticsData.durability.curve.map((item) => ({ day: item.day, share: Number((item.share * 100).toFixed(1)) }))}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                          <XAxis dataKey="day" unit="d" tick={{ fontSize: 10, fill: '#64748B' }} />
                          <YAxis unit="%" tick={{ fontSize: 10, fill: '#64748B' }} width={40} />
                          <Tooltip formatter={(value: unknown) => [`${value}%`, 'Tỷ lệ view']} />
                          <Line type="monotone" dataKey="share" stroke="#16A34A" strokeWidth={2} dot={false} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="grid grid-cols-3 gap-2 mt-3 text-[11px]">
                      <div className="bg-slate-50 rounded-md p-2"><div className="text-slate-500">Half-life view</div><div className="font-mono font-semibold text-slate-900">{analyticsData.durability.halfLifeDays ?? '—'} ngày</div></div>
                      <div className="bg-slate-50 rounded-md p-2"><div className="text-slate-500">View ngày 1</div><div className="font-mono font-semibold text-slate-900">{ratioPct(analyticsData.durability.day1Share)}</div></div>
                      <div className="bg-slate-50 rounded-md p-2"><div className="text-slate-500">View ngày 3</div><div className="font-mono font-semibold text-slate-900">{ratioPct(analyticsData.durability.day3Share)}</div></div>
                      <div className="bg-slate-50 rounded-md p-2"><div className="text-slate-500">View ngày 7</div><div className="font-mono font-semibold text-slate-900">{ratioPct(analyticsData.durability.day7Share)}</div></div>
                      <div className="bg-slate-50 rounded-md p-2"><div className="text-slate-500">Mẫu video</div><div className="font-mono font-semibold text-slate-900">{analyticsData.durability.sampleVideos}</div></div>
                      <div className="bg-slate-50 rounded-md p-2"><div className="text-slate-500">View CV 30</div><div className="font-mono font-semibold text-slate-900">{analyticsData.consistency.viewCv30 === null ? '—' : `${(analyticsData.consistency.viewCv30 * 100).toFixed(0)}%`}</div></div>
                    </div>
                  </SectionCard>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <SectionCard title="Breakout — bài vượt trội" subtitle="Tỷ lệ bài vượt 3× / 10× median views">
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                      <div className="bg-slate-50 rounded-md p-2"><div className="text-slate-500">Mẫu video</div><div className="font-mono font-semibold text-slate-900">{analyticsData.breakout.sampleVideos}</div></div>
                      <div className="bg-slate-50 rounded-md p-2"><div className="text-slate-500">Median views</div><div className="font-mono font-semibold text-slate-900">{formatCompactNumber(analyticsData.breakout.medianViews)}</div></div>
                      <div className="bg-slate-50 rounded-md p-2"><div className="text-slate-500">Bài &gt; 3× median</div><div className="font-mono font-semibold text-slate-900">{ratioPct(analyticsData.breakout.breakout3xRatio)} ({analyticsData.breakout.breakout3x})</div></div>
                      <div className="bg-slate-50 rounded-md p-2"><div className="text-slate-500">Bài &gt; 10× median</div><div className="font-mono font-semibold text-slate-900">{ratioPct(analyticsData.breakout.breakout10xRatio)} ({analyticsData.breakout.breakout10x})</div></div>
                      <div className="bg-slate-50 rounded-md p-2"><div className="text-slate-500">Top view</div><div className="font-mono font-semibold text-slate-900">{formatCompactNumber(analyticsData.breakout.topVideoViews)}</div></div>
                    </div>
                  </SectionCard>
                  <SectionCard title="Xu hướng hiệu suất" subtitle="So sánh 30 ngày gần nhất với giai đoạn trước">
                    <div className="grid grid-cols-3 gap-2 text-[11px]">
                      <div className="bg-slate-50 rounded-md p-3">
                        <div className="text-slate-500">Median views 30</div>
                        <div className="mt-1"><span className={`px-2 py-0.5 rounded-md border font-medium ${trendClass[analyticsData.performance.medianViewsTrend]}`}>{trendLabel[analyticsData.performance.medianViewsTrend]}</span></div>
                      </div>
                      <div className="bg-slate-50 rounded-md p-3">
                        <div className="text-slate-500">ER 30 ngày</div>
                        <div className="mt-1"><span className={`px-2 py-0.5 rounded-md border font-medium ${trendClass[analyticsData.performance.erTrend]}`}>{trendLabel[analyticsData.performance.erTrend]}</span></div>
                      </div>
                      <div className="bg-slate-50 rounded-md p-3">
                        <div className="text-slate-500">Độ ổn định</div>
                        <div className="font-mono font-semibold text-slate-900 mt-1">{analyticsData.consistency.score === null ? '—' : `${(analyticsData.consistency.score * 100).toFixed(0)}%`}</div>
                      </div>
                    </div>
                  </SectionCard>
                </div>
              </>
            )}
          </section>

          <section id="creator-section-insights" ref={(el) => { sectionRefs.current.insights = el; }} className="scroll-mt-[156px] space-y-5">
            {insightsLoading ? (
              <SectionCard title="Đang tải nội dung & giờ đăng">
                <TableSkeleton rows={5} cols={4} />
              </SectionCard>
            ) : insightsError || !insightsData ? (
              <SectionCard title="Nội dung & giờ đăng">
                <p className="text-xs text-slate-500">{insightsError ?? 'Chưa có dữ liệu nội dung.'}</p>
              </SectionCard>
            ) : (
              <>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <SectionCard title="Top bài theo lượt xem" subtitle={`${insightsData.totalVideos} video đã thu thập`} noPadding>
                    {insightsData.topByViews.length === 0 ? (
                      <EmptyState title="Chưa có video" description="Chưa có dữ liệu bài đăng." />
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 text-slate-500 bg-slate-50/70">
                              <th className="py-2 pl-4 pr-2">Video</th>
                              <th className="py-2 px-2 text-right">View</th>
                              <th className="py-2 px-2 text-right">ER</th>
                              <th className="py-2 pl-2 pr-4 text-right">Ngày</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {insightsData.topByViews.map((video) => (
                              <tr key={video.id} className="hover:bg-slate-50/70">
                                <td className="py-2 pl-4 pr-2 max-w-[260px]">
                                  <a href={video.webUrl} target="_blank" rel="noreferrer" className="text-slate-900 hover:text-blue-600 line-clamp-1">
                                    {video.description || video.videoId}
                                  </a>
                                </td>
                                <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-900">{formatCompactNumber(video.views)}</td>
                                <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-700">{ratioPct(video.er)}</td>
                                <td className="py-2 pl-2 pr-4 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">{formatShortDate(video.createdAt)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </SectionCard>

                  <SectionCard title="Top bài theo tỷ lệ tương tác" subtitle="ER từng video cao nhất" noPadding>
                    {insightsData.topByEr.length === 0 ? (
                      <EmptyState title="Chưa có video" description="Chưa có dữ liệu tương tác." />
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 text-slate-500 bg-slate-50/70">
                              <th className="py-2 pl-4 pr-2">Video</th>
                              <th className="py-2 px-2 text-right">ER</th>
                              <th className="py-2 px-2 text-right">View</th>
                              <th className="py-2 pl-2 pr-4 text-right">Ngày</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {insightsData.topByEr.map((video) => (
                              <tr key={video.id} className="hover:bg-slate-50/70">
                                <td className="py-2 pl-4 pr-2 max-w-[260px]">
                                  <a href={video.webUrl} target="_blank" rel="noreferrer" className="text-slate-900 hover:text-blue-600 line-clamp-1">
                                    {video.description || video.videoId}
                                  </a>
                                </td>
                                <td className="py-2 px-2 text-right font-mono tabular-nums font-medium text-slate-900">{ratioPct(video.er)}</td>
                                <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-700">{formatCompactNumber(video.views)}</td>
                                <td className="py-2 pl-2 pr-4 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">{formatShortDate(video.createdAt)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </SectionCard>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <SectionCard title="Hashtag chủ đạo" className="lg:col-span-4">
                    {insightsData.hashtags.length === 0 ? (
                      <p className="text-xs text-slate-500">Chưa có hashtag.</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {insightsData.hashtags.map((tag) => (
                          <span key={tag.tag} className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-blue-50 text-blue-700 border border-blue-100 text-[11px] font-medium">
                            #{tag.tag} <span className="text-blue-400">· {tag.count}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </SectionCard>

                  <SectionCard title="Giờ đăng bài (7×24)" subtitle="Màu càng đậm càng nhiều bài đăng · giờ Việt Nam" className="lg:col-span-8">
                    <div className="overflow-x-auto">
                      <div className="min-w-[680px]">
                        <div className="grid grid-cols-[32px_repeat(24,minmax(0,1fr))] gap-1 items-center mb-1">
                          <span />
                          {Array.from({ length: 24 }).map((_, hour) => (
                            <span key={hour} className="text-[9px] text-center text-slate-400 font-mono">{hour % 3 === 0 ? hour : ''}</span>
                          ))}
                        </div>
                        {weekdayLabels.map((label, weekday) => (
                          <div key={label} className="grid grid-cols-[32px_repeat(24,minmax(0,1fr))] gap-1 items-center mb-1">
                            <span className="text-[10px] text-slate-500 font-medium">{label}</span>
                            {Array.from({ length: 24 }).map((_, hour) => {
                              const count = heatmapByKey.get(`${weekday}-${hour}`) ?? 0;
                              return (
                                <span
                                  key={hour}
                                  title={`${label} ${hour}:00 · ${count} bài`}
                                  className="h-4 rounded-sm border border-white"
                                  style={{
                                    background: count === 0 ? '#F1F5F9' : `rgba(37, 99, 235, ${0.15 + (count / maxHeat) * 0.85})`,
                                  }}
                                />
                              );
                            })}
                          </div>
                        ))}
                      </div>
                    </div>
                  </SectionCard>
                </div>
              </>
            )}
          </section>

          <section id="creator-section-history" ref={(el) => { sectionRefs.current.history = el; }} className="scroll-mt-[156px] space-y-5">
            {historyLoading || !historyData ? (
              <SectionCard title="Đang tải dữ liệu lịch sử">
                <TableSkeleton rows={4} cols={4} />
              </SectionCard>
            ) : (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <MetricCard label="Lượt xem trung vị" value={formatCompactNumber(historyData.engagementSummary.medianViews)} unavailable={historyData.engagementSummary.medianViews === null} tooltip={METRIC_DEFINITIONS.median_views.formula} />
                  <MetricCard label="Lượt thích trung vị" value={formatCompactNumber(historyData.engagementSummary.medianLikes)} unavailable={historyData.engagementSummary.medianLikes === null} />
                  <MetricCard label="Bình luận trung vị" value={formatCompactNumber(historyData.engagementSummary.medianComments)} unavailable={historyData.engagementSummary.medianComments === null} />
                  <MetricCard label="Chia sẻ trung vị" value={formatCompactNumber(historyData.engagementSummary.medianShares)} unavailable={historyData.engagementSummary.medianShares === null} />
                </div>

                <SectionCard title="Lịch sử tăng trưởng Follower" subtitle="Các bản ghi hồ sơ lịch sử được lưu trữ cộng dồn theo thời gian">
                  {historyData.snapshots.length < 2 ? (
                    <EmptyState
                      title="Chưa đủ bản ghi lịch sử"
                      description="Kênh này mới có 1 bản ghi hồ sơ. Hãy ghi nhận tối thiểu 2 mốc thời gian trong mục Quản lý dữ liệu để vẽ biểu đồ tăng trưởng."
                    />
                  ) : (
                    <div className="h-[240px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart
                          data={historyData.snapshots.map((s) => ({ date: s.capturedAt.slice(5, 10), followers: s.followers }))}
                          margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                          <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
                          <YAxis tickFormatter={(v) => formatCompactNumber(v)} tick={{ fontSize: 11, fill: '#64748B' }} width={56} />
                          <Tooltip formatter={(v: unknown) => [Number(v).toLocaleString('vi-VN'), 'Follower']} />
                          <Area type="monotone" dataKey="followers" stroke="#2563EB" fill="#DBEAFE" strokeWidth={2} />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </SectionCard>
              </>
            )}
          </section>

          <section id="creator-section-similar" ref={(el) => { sectionRefs.current.similar = el; }} className="scroll-mt-[156px]">
            <SectionCard
              title="Nhà sáng tạo tương tự (Tính toán)"
              subtitle={similarData?.methodology ?? 'Tính toán minh bạch dựa trên ngành hàng, quy mô follower, tỷ lệ tương tác và hashtag chung'}
              noPadding
            >
              {similarLoading ? (
                <TableSkeleton rows={4} cols={5} />
              ) : !similarData || similarData.items.length === 0 ? (
                <EmptyState title="Chưa tìm thấy kênh tương tự phù hợp" description="Thu thập thêm dữ liệu nhà sáng tạo để mở rộng gợi ý các kênh cùng phân khúc." />
              ) : (
                <div className="divide-y divide-slate-100">
                  {similarData.items.map((match) => (
                    <div key={match.creator.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50/80 transition-colors">
                      <div className="flex items-center gap-3 min-w-0">
                        <CreatorAvatar src={match.creator.avatarUrl} name={match.creator.displayName} size="md" />
                        <div className="min-w-0">
                          <button type="button" onClick={() => onSelectCreator(match.creator.id)} className="text-sm font-semibold text-slate-900 hover:text-blue-600 text-left">
                            {match.creator.displayName}
                          </button>
                          <div className="text-xs text-slate-500">
                            @{match.creator.username} · {formatCompactNumber(match.creator.followers)} follower ·{' '}
                            {formatPercent(match.creator.computed.aggregateEr)} ER
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">Cơ sở tương đồng: {match.reasons.join(' · ')}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <div className="text-xs font-mono tabular-nums font-semibold text-blue-700">{match.similarityScore}% tương đồng</div>
                          <div className="text-[11px] text-slate-400">Tính toán</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onCompareCreators([creator.id, match.creator.id])}
                          className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
                        >
                          So sánh
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>
          </section>
        </div>
      </div>

      {selectedVideo && (
        <div role="dialog" aria-modal="true" aria-labelledby="video-detail-title" className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <h2 id="video-detail-title" className="text-sm font-semibold text-slate-900">Chi tiết hiệu suất video</h2>
              <button type="button" onClick={() => setSelectedVideo(null)} aria-label="Đóng chi tiết video" className="text-slate-400 hover:text-slate-600 p-1 rounded-md">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <p className="text-sm text-slate-900 font-medium leading-relaxed">{selectedVideo.caption}</p>
              <div className="text-slate-500">
                Đăng ngày {formatShortDate(selectedVideo.publishedAt)} · Thời lượng {selectedVideo.durationSec}s · Âm thanh: {selectedVideo.musicTitle ?? 'Chưa ghi nhận'}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100">
                <div><div className="text-slate-500">Lượt xem</div><div className="font-mono tabular-nums text-base font-semibold text-slate-900">{formatCompactNumber(selectedVideo.views)}</div></div>
                <div><div className="text-slate-500">Lượt thích</div><div className="font-mono tabular-nums text-base font-semibold text-slate-900">{formatCompactNumber(selectedVideo.likes)}</div></div>
                <div><div className="text-slate-500">Bình luận</div><div className="font-mono tabular-nums text-base font-semibold text-slate-900">{formatCompactNumber(selectedVideo.comments)}</div></div>
                <div><div className="text-slate-500">Chia sẻ</div><div className="font-mono tabular-nums text-base font-semibold text-slate-900">{selectedVideo.shares !== null ? formatCompactNumber(selectedVideo.shares) : 'Thiếu'}</div></div>
              </div>
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                <span className="text-slate-500">Tỷ lệ tương tác video (ER tính toán)</span>
                <span className="font-mono tabular-nums text-sm font-semibold text-slate-900">
                  {selectedVideo.engagementRate !== null ? formatPercent(selectedVideo.engagementRate) : 'Chưa đủ dữ liệu'}
                </span>
              </div>
              {selectedVideo.hashtags.length > 0 && (
                <div className="pt-3 border-t border-slate-100 text-slate-600">
                  Hashtag: {selectedVideo.hashtags.map((tag) => `#${tag}`).join(' · ')}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {showShortlistModal && (
        <SaveToShortlistModal
          creatorIds={[creator.id]}
          creatorLabel={`${creator.displayName} (@${creator.username})`}
          onClose={() => setShowShortlistModal(false)}
        />
      )}
    </div>
  );
}
