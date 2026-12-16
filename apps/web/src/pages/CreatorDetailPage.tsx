import React, { useEffect, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowLeft,
  Bookmark,
  Building2,
  ExternalLink,
  GitCompare,
  Mail,
  Play,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  translateCategory,
  translateCollaborationFormat,
  translateGender,
  translateTier,
} from '../lib/i18n';
import {
  formatCompactNumber,
  formatPercent,
  formatShortDate,
  formatVnd,
  METRIC_DEFINITIONS,
} from '../lib/metrics';
import type {
  CreatorAudienceDemographics,
  CreatorCommerceMetrics,
  CreatorComputedSummary,
  CreatorProfileSnapshot,
  ProductRecord,
  SimilarCreatorMatch,
  StoreCollaborationSummary,
  VideoWithComputed,
} from '../shared/types';
import {
  CreatorAvatar,
  DataStatusText,
  EmptyState,
  ErrorState,
  MetricCard,
  ProductThumbnail,
  SectionCard,
  TableSkeleton,
} from '../components/ui';
import { SaveToShortlistModal } from '../components/SaveToShortlistModal';

type ProfileTab = 'videos' | 'performance' | 'audience' | 'products' | 'collaborations' | 'similar';

const CHART_COLORS = ['#2563EB', '#0F172A', '#64748B', '#0EA5E9', '#94A3B8'];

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
    audience: null,
    products: null,
    collaborations: null,
    similar: null,
  });
  const isProgrammaticScrollRef = useRef(false);
  const scrollTimeoutRef = useRef<number | null>(null);

  const [videosData, setVideosData] = useState<VideoWithComputed[] | null>(null);
  const [videosLoading, setVideosLoading] = useState(false);
  const [videoSort, setVideoSort] = useState<'views' | 'likes' | 'engagementRate' | 'publishedAt'>('views');
  const [videoShopOnly, setVideoShopOnly] = useState(false);

  const [perfData, setPerfData] = useState<{
    commerce: CreatorCommerceMetrics;
    computed: CreatorComputedSummary['computed'];
    snapshots: CreatorProfileSnapshot[];
  } | null>(null);
  const [perfLoading, setPerfLoading] = useState(false);

  const [audienceData, setAudienceData] = useState<{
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
  } | null>(null);
  const [audienceLoading, setAudienceLoading] = useState(false);

  const [productsData, setProductsData] = useState<{
    products: Array<ProductRecord & { storeName: string; storeRating: number | null }>;
    collaborations: StoreCollaborationSummary[];
  } | null>(null);
  const [productsLoading, setProductsLoading] = useState(false);

  const [similarData, setSimilarData] = useState<{
    methodology: string;
    items: SimilarCreatorMatch[];
  } | null>(null);
  const [similarLoading, setSimilarLoading] = useState(false);

  // Reset and load all profile sections for continuous scroll experience
  useEffect(() => {
    let cancelled = false;
    setLoadingProfile(true);
    setProfileError(null);
    setActiveTab('videos');
    setVideosData(null);
    setPerfData(null);
    setAudienceData(null);
    setProductsData(null);
    setSimilarData(null);
    setSelectedVideo(null);
    setPerfLoading(true);
    setAudienceLoading(true);
    setProductsLoading(true);
    setSimilarLoading(true);

    api
      .getCreatorById(creatorId)
      .then((res) => {
        if (!cancelled) setCreator(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setProfileError(err instanceof Error ? err.message : 'Không thể tải hồ sơ nhà sáng tạo.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingProfile(false);
      });

    api
      .getCreatorMetrics(creatorId)
      .then((res) => {
        if (!cancelled) setPerfData(res);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setPerfLoading(false);
      });

    api
      .getCreatorAudience(creatorId)
      .then((res) => {
        if (!cancelled) setAudienceData(res);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setAudienceLoading(false);
      });

    api
      .getCreatorProducts(creatorId)
      .then((res) => {
        if (!cancelled) setProductsData(res);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setProductsLoading(false);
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

  // Fetch Videos section (reactive to sort/filter)
  useEffect(() => {
    let cancelled = false;
    setVideosLoading(true);
    api
      .getCreatorVideos(creatorId, { sortBy: videoSort, sortDir: 'desc', shopOnly: videoShopOnly })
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
  }, [creatorId, videoSort, videoShopOnly]);

  // Scroll-spy: highlight the section currently in view as the user scrolls
  useEffect(() => {
    if (loadingProfile || !creator) return;
    const order: ProfileTab[] = ['videos', 'performance', 'audience', 'products', 'collaborations', 'similar'];

    function updateActiveSectionFromScroll() {
      if (isProgrammaticScrollRef.current) return;
      const offset = 180;
      const nearBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 40;
      if (nearBottom) {
        setActiveTab('similar');
        return;
      }

      let current: ProfileTab = 'videos';
      for (const id of order) {
        const el = sectionRefs.current[id];
        if (!el) continue;
        if (el.getBoundingClientRect().top <= offset) {
          current = id;
        }
      }
      setActiveTab(current);
    }

    window.addEventListener('scroll', updateActiveSectionFromScroll, { passive: true });
    updateActiveSectionFromScroll();
    return () => {
      window.removeEventListener('scroll', updateActiveSectionFromScroll);
      if (scrollTimeoutRef.current !== null) {
        window.clearTimeout(scrollTimeoutRef.current);
      }
    };
  }, [loadingProfile, creator]);

  function scrollToSection(id: ProfileTab) {
    setActiveTab(id);
    const el = sectionRefs.current[id];
    if (!el) return;
    isProgrammaticScrollRef.current = true;
    const top = el.getBoundingClientRect().top + window.scrollY - 154;
    window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    if (scrollTimeoutRef.current !== null) {
      window.clearTimeout(scrollTimeoutRef.current);
    }
    scrollTimeoutRef.current = window.setTimeout(() => {
      isProgrammaticScrollRef.current = false;
    }, 650);
  }

  if (profileError) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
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
    { id: 'audience', label: 'Khán giả' },
    { id: 'products', label: `Sản phẩm (${creator.computed.promotedProductCount})` },
    { id: 'collaborations', label: `Cửa hàng hợp tác (${creator.computed.collaboratingStoreCount})` },
    { id: 'similar', label: 'Kênh tương tự' },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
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

      {/* 2-Column Creator Profile Shell */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Profile Sidebar */}
        <aside className="lg:col-span-4 xl:col-span-3 lg:sticky lg:top-[104px] bg-white border border-slate-200 rounded-lg p-5 space-y-5">
          <div className="flex items-start gap-3.5">
            <CreatorAvatar src={creator.avatarUrl} name={creator.displayName} size="lg" />
            <div className="min-w-0">
              <h1 className="text-base font-bold text-slate-900 truncate">{creator.displayName}</h1>
              <p className="text-xs text-slate-500 font-mono truncate">@{creator.username}</p>
              <p className="text-xs text-slate-600 mt-1">
                <strong className="font-semibold text-slate-800">
                  {translateTier(creator.computed.tier)}
                </strong>
                {' · '}
                {translateCategory(creator.mainCategory)}
              </p>
            </div>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">{creator.bio}</p>

          {/* Core Identity Stats */}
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
              <div className="text-xs text-slate-500">GMV 30 ngày</div>
              <div className="font-mono tabular-nums text-base font-semibold mt-0.5">
                {creator.commerce.gmv30dUsd !== null ? (
                  <span className="text-slate-900">{formatVnd(creator.commerce.gmv30dUsd)}</span>
                ) : (
                  <span className="text-xs font-sans font-normal text-slate-400">Chưa thu thập</span>
                )}
              </div>
            </div>
          </div>

          {/* Enterprise Collaboration & Reference Booking Rate */}
          <div className="pt-4 border-t border-slate-100 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Hình thức phù hợp</span>
              <span className="text-slate-900 font-medium text-right">
                {translateCollaborationFormat(creator.computed.collaborationFormat)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Giá booking tham khảo</span>
              {creator.commerce.referenceBookingRateUsd ? (
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {formatVnd(creator.commerce.referenceBookingRateUsd.amount)}
                </span>
              ) : (
                <span className="text-slate-400">Chưa có</span>
              )}
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">CPM tham khảo / 1K view</span>
              {creator.computed.estimatedCpmUsd !== null ? (
                <span className="font-mono tabular-nums font-medium text-slate-900">
                  {formatVnd(creator.computed.estimatedCpmUsd, false)}
                </span>
              ) : (
                <span className="text-slate-400">Chưa đủ dữ liệu</span>
              )}
            </div>

            {creator.commerce.referenceBookingRateUsd && (
              <p className="text-[11px] text-slate-500">
                Nguồn: {creator.commerce.referenceBookingRateUsd.source}
              </p>
            )}

            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">MCN / Công ty quản lý</span>
              <span className="text-slate-800 font-medium inline-flex items-center gap-1">
                {creator.mcnAgency ? (
                  <>
                    <Building2 className="w-3 h-3 text-slate-400" />
                    {creator.mcnAgency}
                  </>
                ) : (
                  <span className="text-slate-400 font-normal">Độc lập / Không có</span>
                )}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Liên hệ</span>
              {creator.contactEmail ? (
                <a
                  href={`mailto:${creator.contactEmail}`}
                  className="text-blue-600 hover:text-blue-800 inline-flex items-center gap-1 truncate max-w-[170px]"
                >
                  <Mail className="w-3 h-3 shrink-0" />
                  <span className="truncate">{creator.contactEmail}</span>
                </a>
              ) : (
                <span className="text-slate-400">Chưa thu thập</span>
              )}
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">TikTok ID</span>
              <span className="font-mono tabular-nums text-slate-700">{creator.tiktokCreatorId}</span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Độ mới dữ liệu</span>
              <DataStatusText status={creator.provenance.status} />
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Cập nhật lần cuối</span>
              <span className="font-mono tabular-nums text-slate-700">
                {formatShortDate(creator.provenance.lastUpdatedAt)}
              </span>
            </div>
          </div>

          {/* Hashtags */}
          <div className="pt-4 border-t border-slate-100 space-y-2 text-xs">
            <div className="text-slate-500">Hashtag thường dùng</div>
            <p className="text-slate-700 leading-relaxed">
              {creator.hashtags.map((h) => `#${h}`).join(' · ')}
            </p>
            <a
              href={creator.profileUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-blue-600 hover:text-blue-800 font-medium pt-1"
            >
              Mở kênh trên TikTok
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </aside>

        {/* Right Continuous Scroll Workspace */}
        <div className="lg:col-span-8 xl:col-span-9 space-y-7">
          {/* Sticky Scroll-Spy Section Strip with opaque top mask */}
          <div className="sticky top-16 lg:top-[82px] z-20 -mt-2 pt-2.5 pb-1 bg-[#F6F8FB]">
            <div
              role="navigation"
              aria-label="Các mục phân tích nhà sáng tạo"
              className="bg-white/95 backdrop-blur-sm border border-slate-200 rounded-lg p-1.5 shadow-sm flex items-center gap-1 overflow-x-auto"
            >
              {tabs.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-current={active ? 'location' : undefined}
                    onClick={() => scrollToSection(tab.id)}
                    className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[#0B1628] text-white'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* SECTION 1: VIDEOS */}
          <section
            id="creator-section-videos"
            ref={(el) => {
              sectionRefs.current.videos = el;
            }}
            className="scroll-mt-[156px]"
          >
            <SectionCard
              title="Hiệu suất video đã thu thập"
              subtitle="Lượt xem, tương tác, tỷ lệ ER tính toán và sản phẩm TikTok Shop gắn kèm từng video"
              noPadding
              action={
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={videoShopOnly}
                      onChange={(e) => setVideoShopOnly(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600"
                    />
                    Chỉ video gắn giỏ hàng
                  </label>
                  <select
                    aria-label="Sắp xếp video"
                    value={videoSort}
                    onChange={(e) =>
                      setVideoSort(e.target.value as 'views' | 'likes' | 'engagementRate' | 'publishedAt')
                    }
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
                <EmptyState
                  title="Không tìm thấy video phù hợp"
                  description="Chưa có video nào khớp với tiêu chí lọc hiện tại của nhà sáng tạo này."
                />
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
                            <button
                              type="button"
                              onClick={() => setSelectedVideo(v)}
                              className="flex items-start gap-3 text-left group"
                            >
                              <div
                                style={{ backgroundColor: v.thumbnailTone }}
                                className="w-11 h-14 rounded shrink-0 flex flex-col items-center justify-center text-white/90 text-[10px] font-mono"
                              >
                                <Play className="w-3.5 h-3.5 mb-0.5" />
                                {v.durationSec}s
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-medium text-slate-900 group-hover:text-blue-600 line-clamp-2 leading-snug">
                                  {v.caption}
                                </div>
                                <div className="text-[11px] text-slate-500 mt-1">
                                  {v.associatedProducts && v.associatedProducts.length > 0
                                    ? `Sản phẩm: ${v.associatedProducts[0].name}`
                                    : 'Nội dung tự nhiên · Không gắn giỏ hàng'}
                                </div>
                              </div>
                            </button>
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
                            {v.shares !== null ? (
                              formatCompactNumber(v.shares)
                            ) : (
                              <span className="text-xs font-sans text-slate-400">Thiếu dữ liệu</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums font-medium">
                            {v.engagementRate !== null ? (
                              <span className="text-slate-900">{formatPercent(v.engagementRate)}</span>
                            ) : (
                              <span className="text-xs font-sans font-normal text-slate-400">
                                Chưa đủ
                              </span>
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

          {/* SECTION 2: PERFORMANCE */}
          <section
            id="creator-section-performance"
            ref={(el) => {
              sectionRefs.current.performance = el;
            }}
            className="scroll-mt-[156px] space-y-5"
          >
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
                    value={
                      perfData.computed.postingFrequencyPerWeek !== null
                        ? `${perfData.computed.postingFrequencyPerWeek}/tuần`
                        : '—'
                    }
                    unavailable={perfData.computed.postingFrequencyPerWeek === null}
                    subtext={`View TB ${formatCompactNumber(perfData.computed.averageViews)}`}
                  />
                </div>

                {perfData.commerce.availability !== 'available' ? (
                  <SectionCard title="Hiệu suất thương mại TikTok Shop">
                    <EmptyState
                      title="Chưa thu thập dữ liệu thương mại cho kênh này"
                      description="Nhà sáng tạo chưa có dữ liệu bán hàng TikTok Shop trong hệ thống thu thập. Theo nguyên tắc minh bạch dữ liệu, GMV, lượt bán và GPM không bao giờ được suy đoán từ lượt xem hay lượt thích."
                    />
                  </SectionCard>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                      <MetricCard
                        label="GMV 30 ngày"
                        value={formatVnd(perfData.commerce.gmv30dUsd)}
                        unavailable={perfData.commerce.gmv30dUsd === null}
                        tooltip={METRIC_DEFINITIONS.gmv_30d.formula}
                      />
                      <MetricCard
                        label="Lượt bán 30 ngày"
                        value={formatCompactNumber(perfData.commerce.itemsSold30d)}
                        unavailable={perfData.commerce.itemsSold30d === null}
                      />
                      <MetricCard
                        label="GPM tổng"
                        value={formatVnd(perfData.commerce.overallGpmUsd, false)}
                        unavailable={perfData.commerce.overallGpmUsd === null}
                        tooltip={METRIC_DEFINITIONS.gpm.formula}
                      />
                      <MetricCard
                        label="GPM Video"
                        value={formatVnd(perfData.commerce.videoGpmUsd, false)}
                        unavailable={perfData.commerce.videoGpmUsd === null}
                      />
                      <MetricCard
                        label="GPM LIVE"
                        value={formatVnd(perfData.commerce.liveGpmUsd, false)}
                        unavailable={perfData.commerce.liveGpmUsd === null}
                        subtext={
                          perfData.commerce.liveGpmUsd === null ? 'Chưa ghi nhận phiên LIVE' : undefined
                        }
                      />
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      {perfData.commerce.salesChannelSplit && (
                        <SectionCard
                          title="Tỷ trọng doanh thu theo kênh bán"
                          subtitle="Phân bổ GMV 30 ngày theo từng nguồn trên TikTok Shop (%)"
                        >
                          <div className="h-[220px] flex items-center">
                            <ResponsiveContainer width="100%" height="100%">
                              <PieChart>
                                <Pie
                                  data={[
                                    { name: 'Video ngắn', value: perfData.commerce.salesChannelSplit.videoPct },
                                    { name: 'LIVE bán hàng', value: perfData.commerce.salesChannelSplit.livePct },
                                    { name: 'Trưng bày', value: perfData.commerce.salesChannelSplit.showcasePct },
                                  ]}
                                  dataKey="value"
                                  nameKey="name"
                                  innerRadius={52}
                                  outerRadius={82}
                                  paddingAngle={2}
                                >
                                  {[0, 1, 2].map((idx) => (
                                    <Cell key={idx} fill={CHART_COLORS[idx]} />
                                  ))}
                                </Pie>
                                <Tooltip formatter={(val: unknown) => [`${val}%`, 'Tỷ trọng GMV']} />
                              </PieChart>
                            </ResponsiveContainer>
                          </div>
                          <div className="flex items-center justify-center gap-6 text-xs text-slate-600 pt-2">
                            <span>
                              Video:{' '}
                              <strong className="font-mono text-slate-900">
                                {perfData.commerce.salesChannelSplit.videoPct}%
                              </strong>
                            </span>
                            <span>
                              LIVE:{' '}
                              <strong className="font-mono text-slate-900">
                                {perfData.commerce.salesChannelSplit.livePct}%
                              </strong>
                            </span>
                            <span>
                              Trưng bày:{' '}
                              <strong className="font-mono text-slate-900">
                                {perfData.commerce.salesChannelSplit.showcasePct}%
                              </strong>
                            </span>
                          </div>
                        </SectionCard>
                      )}

                      {perfData.commerce.categoryGmvBreakdown && (
                        <SectionCard
                          title="GMV theo nhóm sản phẩm"
                          subtitle="Phân bổ doanh thu 30 ngày theo nhóm sản phẩm (VNĐ)"
                        >
                          <div className="h-[240px]">
                            <ResponsiveContainer width="100%" height="100%">
                              <BarChart
                                data={perfData.commerce.categoryGmvBreakdown.map((item) => ({
                                  ...item,
                                  categoryLabel: translateCategory(item.category),
                                }))}
                                layout="vertical"
                                margin={{ top: 4, right: 20, left: 4, bottom: 4 }}
                              >
                                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                                <XAxis
                                  type="number"
                                  tickFormatter={(v) => formatVnd(Number(v))}
                                  tick={{ fontSize: 11, fill: '#64748B' }}
                                />
                                <YAxis
                                  type="category"
                                  dataKey="categoryLabel"
                                  width={140}
                                  tick={{ fontSize: 11, fill: '#334155' }}
                                />
                                <Tooltip
                                  formatter={(v: unknown) => [formatVnd(Number(v)), 'GMV 30 ngày']}
                                />
                                <Bar dataKey="gmvUsd" fill="#2563EB" radius={[0, 4, 4, 0]} barSize={20} />
                              </BarChart>
                            </ResponsiveContainer>
                          </div>
                        </SectionCard>
                      )}
                    </div>
                  </>
                )}
              </>
            )}
          </section>

          {/* SECTION 3: AUDIENCE */}
          <section
            id="creator-section-audience"
            ref={(el) => {
              sectionRefs.current.audience = el;
            }}
            className="scroll-mt-[156px] space-y-5"
          >
            {audienceLoading || !audienceData ? (
              <SectionCard title="Đang tải dữ liệu khán giả">
                <TableSkeleton rows={4} cols={4} />
              </SectionCard>
            ) : (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <MetricCard
                    label="Lượt xem trung vị"
                    value={formatCompactNumber(audienceData.engagementSummary.medianViews)}
                    unavailable={audienceData.engagementSummary.medianViews === null}
                    tooltip={METRIC_DEFINITIONS.median_views.formula}
                  />
                  <MetricCard
                    label="Lượt thích trung vị"
                    value={formatCompactNumber(audienceData.engagementSummary.medianLikes)}
                    unavailable={audienceData.engagementSummary.medianLikes === null}
                  />
                  <MetricCard
                    label="Bình luận trung vị"
                    value={formatCompactNumber(audienceData.engagementSummary.medianComments)}
                    unavailable={audienceData.engagementSummary.medianComments === null}
                  />
                  <MetricCard
                    label="Chia sẻ trung vị"
                    value={formatCompactNumber(audienceData.engagementSummary.medianShares)}
                    unavailable={audienceData.engagementSummary.medianShares === null}
                  />
                </div>

                <SectionCard
                  title="Lịch sử tăng trưởng Follower"
                  subtitle="Các bản ghi hồ sơ lịch sử được lưu trữ cộng dồn theo thời gian"
                >
                  {audienceData.snapshots.length < 2 ? (
                    <EmptyState
                      title="Chưa đủ bản ghi lịch sử"
                      description="Kênh này mới có 1 bản ghi hồ sơ. Hãy ghi nhận tối thiểu 2 mốc thời gian trong mục Quản lý dữ liệu để vẽ biểu đồ tăng trưởng."
                    />
                  ) : (
                    <div className="h-[240px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart
                          data={audienceData.snapshots.map((s) => ({
                            date: s.capturedAt.slice(5, 10),
                            followers: s.followers,
                          }))}
                          margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                          <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
                          <YAxis
                            tickFormatter={(v) => formatCompactNumber(v)}
                            tick={{ fontSize: 11, fill: '#64748B' }}
                            width={56}
                          />
                          <Tooltip
                            formatter={(v: unknown) => [Number(v).toLocaleString('vi-VN'), 'Follower']}
                          />
                          <Area
                            type="monotone"
                            dataKey="followers"
                            stroke="#2563EB"
                            fill="#DBEAFE"
                            strokeWidth={2}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </SectionCard>

                {audienceData.audience.availability !== 'available' ? (
                  <SectionCard title="Nhân khẩu học khán giả (Độ tuổi & Giới tính)">
                    <EmptyState
                      title="Chưa thu thập dữ liệu nhân khẩu học"
                      description="Phân bổ độ tuổi và giới tính khán giả yêu cầu dữ liệu phân tích được ủy quyền và hiện chưa thu thập cho hồ sơ này. Hệ thống không ước lượng dữ liệu giả."
                    />
                  </SectionCard>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <SectionCard title="Phân bổ độ tuổi" subtitle="Tỷ trọng khán giả theo nhóm tuổi (%)">
                      <div className="h-[190px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={audienceData.audience.ageDistribution ?? []}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                            <XAxis dataKey="bracket" tick={{ fontSize: 11, fill: '#64748B' }} />
                            <YAxis unit="%" tick={{ fontSize: 11, fill: '#64748B' }} width={38} />
                            <Tooltip formatter={(v: unknown) => [`${v}%`, 'Tỷ trọng khán giả']} />
                            <Bar dataKey="pct" fill="#1E3A8A" radius={[4, 4, 0, 0]} barSize={24} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </SectionCard>

                    <SectionCard title="Tỷ lệ giới tính" subtitle="Cơ cấu giới tính khán giả ghi nhận được">
                      <div className="space-y-3 pt-2">
                        {(audienceData.audience.genderDistribution ?? []).map((g) => (
                          <div key={g.label} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-slate-700 font-medium">{translateGender(g.label)}</span>
                              <span className="font-mono tabular-nums text-slate-900">{g.pct}%</span>
                            </div>
                            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-blue-600 rounded-full"
                                style={{ width: `${g.pct}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </SectionCard>
                  </div>
                )}
              </>
            )}
          </section>

          {/* SECTION 4: PRODUCTS */}
          <section
            id="creator-section-products"
            ref={(el) => {
              sectionRefs.current.products = el;
            }}
            className="scroll-mt-[156px]"
          >
            <SectionCard
              title="Sản phẩm quảng bá"
              subtitle="Các sản phẩm TikTok Shop gắn trong video đã thu thập của nhà sáng tạo"
              noPadding
            >
              {productsLoading ? (
                <TableSkeleton rows={4} cols={5} />
              ) : !productsData || productsData.products.length === 0 ? (
                <EmptyState
                  title="Chưa ghi nhận sản phẩm quảng bá"
                  description="Chưa có liên kết sản phẩm TikTok Shop nào được thu thập cho nhà sáng tạo này."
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
                        <th className="py-2.5 pl-3 pr-5 text-right">Hoa hồng</th>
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
                          <td className="py-3 px-3 text-xs text-slate-700">
                            <div className="font-medium text-slate-900">{p.storeName}</div>
                            <div className="text-slate-500">{p.brandName}</div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                            {formatVnd(p.priceUsd, false)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800">
                            {p.salesVolume30d !== null ? (
                              p.salesVolume30d.toLocaleString('vi-VN')
                            ) : (
                              <span className="text-xs font-sans text-slate-400">Chưa có</span>
                            )}
                          </td>
                          <td className="py-3 pl-3 pr-5 text-right font-mono tabular-nums text-slate-800">
                            {p.commissionRatePct !== null ? `${p.commissionRatePct}%` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </SectionCard>
          </section>

          {/* SECTION 5: COLLABORATING STORES */}
          <section
            id="creator-section-collaborations"
            ref={(el) => {
              sectionRefs.current.collaborations = el;
            }}
            className="scroll-mt-[156px]"
          >
            <SectionCard
              title="Cửa hàng & Thương hiệu hợp tác"
              subtitle="Mối liên kết giữa nhà sáng tạo và thương hiệu dựa trên sản phẩm và video đã thu thập"
            >
              {productsLoading ? (
                <TableSkeleton rows={3} cols={4} />
              ) : !productsData || productsData.collaborations.length === 0 ? (
                <EmptyState
                  title="Chưa ghi nhận cửa hàng hợp tác"
                  description="Chưa có dữ liệu hợp tác cửa hàng hoặc thương hiệu TikTok Shop cho nhà sáng tạo này."
                />
              ) : (
                <div className="divide-y divide-slate-200">
                  {productsData.collaborations.map((collab) => (
                    <div key={collab.store.id} className="py-4 first:pt-0 last:pb-0 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-md bg-[#0B1628] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                            {collab.store.logoInitials}
                          </div>
                          <div>
                            <div className="text-sm font-semibold text-slate-900">
                              {collab.store.storeName}
                            </div>
                            <div className="text-xs text-slate-500">
                              {collab.store.brandName} · {translateCategory(collab.store.category)} ·{' '}
                              {collab.store.rating !== null
                                ? `Đánh giá ${collab.store.rating.toFixed(1)}/5`
                                : 'Chưa có đánh giá'}
                            </div>
                          </div>
                        </div>
                        <div className="text-right text-xs text-slate-600 font-mono tabular-nums">
                          <div>
                            {collab.associatedVideoCount} video · {collab.associatedProductCount} SKU
                          </div>
                          <div className="text-slate-400">
                            Gần nhất: {formatShortDate(collab.mostRecentCollaborationAt)}
                          </div>
                        </div>
                      </div>
                      <div className="pl-13 text-xs text-slate-600">
                        Sản phẩm đã gắn:{' '}
                        {collab.products
                          .map((p) => `${p.name} (${formatVnd(p.priceUsd, false)})`)
                          .join(' · ')}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>
          </section>

          {/* SECTION 6: SIMILAR CREATORS */}
          <section
            id="creator-section-similar"
            ref={(el) => {
              sectionRefs.current.similar = el;
            }}
            className="scroll-mt-[156px]"
          >
            <SectionCard
              title="Nhà sáng tạo tương tự (Tính toán)"
              subtitle={
                similarData?.methodology ??
                'Tính toán minh bạch dựa trên ngành hàng, quy mô follower, tỷ lệ tương tác và hashtag chung'
              }
              noPadding
            >
              {similarLoading ? (
                <TableSkeleton rows={4} cols={5} />
              ) : !similarData || similarData.items.length === 0 ? (
                <EmptyState
                  title="Chưa tìm thấy kênh tương tự phù hợp"
                  description="Thu thập thêm dữ liệu nhà sáng tạo để mở rộng gợi ý các kênh cùng phân khúc."
                />
              ) : (
                <div className="divide-y divide-slate-100">
                  {similarData.items.map((match) => (
                    <div
                      key={match.creator.id}
                      className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50/80 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <CreatorAvatar
                          src={match.creator.avatarUrl}
                          name={match.creator.displayName}
                          size="md"
                        />
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => onSelectCreator(match.creator.id)}
                            className="text-sm font-semibold text-slate-900 hover:text-blue-600 text-left"
                          >
                            {match.creator.displayName}
                          </button>
                          <div className="text-xs text-slate-500">
                            @{match.creator.username} · {formatCompactNumber(match.creator.followers)} follower ·{' '}
                            {formatPercent(match.creator.computed.aggregateEr)} ER
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Cơ sở tương đồng: {match.reasons.join(' · ')}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <div className="text-xs font-mono tabular-nums font-semibold text-blue-700">
                            {match.similarityScore}% tương đồng
                          </div>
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

      {/* Individual Video Detail Modal */}
      {selectedVideo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="video-detail-title"
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <h2 id="video-detail-title" className="text-sm font-semibold text-slate-900">
                Chi tiết hiệu suất video
              </h2>
              <button
                type="button"
                onClick={() => setSelectedVideo(null)}
                aria-label="Đóng chi tiết video"
                className="text-slate-400 hover:text-slate-600 p-1 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <p className="text-sm text-slate-900 font-medium leading-relaxed">
                {selectedVideo.caption}
              </p>
              <div className="text-slate-500">
                Đăng ngày {formatShortDate(selectedVideo.publishedAt)} · Thời lượng{' '}
                {selectedVideo.durationSec}s · Âm thanh: {selectedVideo.musicTitle ?? 'Chưa ghi nhận'}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100">
                <div>
                  <div className="text-slate-500">Lượt xem</div>
                  <div className="font-mono tabular-nums text-base font-semibold text-slate-900">
                    {formatCompactNumber(selectedVideo.views)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Lượt thích</div>
                  <div className="font-mono tabular-nums text-base font-semibold text-slate-900">
                    {formatCompactNumber(selectedVideo.likes)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Bình luận</div>
                  <div className="font-mono tabular-nums text-base font-semibold text-slate-900">
                    {formatCompactNumber(selectedVideo.comments)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Chia sẻ</div>
                  <div className="font-mono tabular-nums text-base font-semibold text-slate-900">
                    {selectedVideo.shares !== null ? formatCompactNumber(selectedVideo.shares) : 'Thiếu'}
                  </div>
                </div>
              </div>
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                <span className="text-slate-500">Tỷ lệ tương tác video (ER tính toán)</span>
                <span className="font-mono tabular-nums text-sm font-semibold text-slate-900">
                  {selectedVideo.engagementRate !== null
                    ? formatPercent(selectedVideo.engagementRate)
                    : 'Chưa đủ dữ liệu'}
                </span>
              </div>
              {selectedVideo.associatedProducts && selectedVideo.associatedProducts.length > 0 && (
                <div className="pt-3 border-t border-slate-100">
                  <div className="text-slate-500 mb-1">Sản phẩm gắn kèm</div>
                  {selectedVideo.associatedProducts.map((p) => (
                    <div key={p.id} className="text-slate-900 font-medium">
                      {p.name} — {formatVnd(p.priceUsd, false)} ({translateCategory(p.category)})
                    </div>
                  ))}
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
