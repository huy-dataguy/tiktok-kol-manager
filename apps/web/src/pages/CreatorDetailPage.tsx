import React, { useEffect, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowLeft, Bookmark, ExternalLink, GitCompare, Play, X } from 'lucide-react';
import { api } from '../lib/api';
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

type ProfileTab = 'videos' | 'performance' | 'history' | 'similar';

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
    { id: 'history', label: 'Lịch sử & tương tác' },
    { id: 'similar', label: 'Kênh tương tự' },
  ];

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
