import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Bookmark,
  Download,
  GitCompare,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { api, type CreatorFiltersPayload } from '../lib/api';
import {
  TIER_META_VI,
  TIER_ORDER,
  translateCategory,
  translateCollaborationFormat,
  translateRevenueSource,
  translateTier,
} from '../lib/i18n';
import {
  formatCompactNumber,
  formatPercent,
  formatVnd,
  USD_TO_VND,
} from '../lib/metrics';
import type {
  CollaborationFormat,
  CreatorComputedSummary,
  CreatorTier,
  PaginatedResponse,
  RevenueSource,
} from '../shared/types';
import {
  CreatorAvatar,
  downloadCsvBlob,
  EmptyState,
  ErrorState,
  PaginationBar,
  SectionCard,
  TableSkeleton,
} from '../components/ui';
import { SaveToShortlistModal } from '../components/SaveToShortlistModal';

interface DiscoverPageProps {
  onSelectCreator: (creatorId: string) => void;
  onCompareCreators: (creatorIds: string[]) => void;
  initialPreset?: Partial<CreatorFiltersPayload> | null;
  onPresetConsumed?: () => void;
}

const DEFAULT_FILTERS: CreatorFiltersPayload = {
  search: '',
  category: 'all',
  tier: 'all',
  collaborationFormat: 'all',
  liveOnly: false,
  maxBookingFeeUsd: '',
  minFollowers: '',
  maxFollowers: '',
  minLikes: '',
  minEr: '',
  maxEr: '',
  minGmv: '',
  maxGmv: '',
  revenueSource: '',
  commerceOnly: false,
  sortBy: 'followers',
  sortDir: 'desc',
  page: 1,
  pageSize: 10,
};

interface QuickGoalPreset {
  id: string;
  label: string;
  patch: Partial<CreatorFiltersPayload>;
}

const QUICK_GOAL_PRESETS: QuickGoalPreset[] = [
  { id: 'all', label: 'Tất cả KOL/KOC', patch: {} },
  {
    id: 'live',
    label: 'LIVE bán hàng',
    patch: { liveOnly: true, sortBy: 'gmv30dUsd', sortDir: 'desc' },
  },
  {
    id: 'video_ads',
    label: 'Video quảng cáo & Gắn giỏ',
    patch: { collaborationFormat: 'video_ads', sortBy: 'gmv30dUsd', sortDir: 'desc' },
  },
  {
    id: 'cosmetics',
    label: 'Mỹ phẩm & Chăm sóc da',
    patch: { category: 'Beauty & Skincare', sortBy: 'gmv30dUsd', sortDir: 'desc' },
  },
  {
    id: 'food',
    label: 'Ẩm thực & Bếp núc',
    patch: { category: 'Food & Kitchen', sortBy: 'gmv30dUsd', sortDir: 'desc' },
  },
  {
    id: 'koc_seeding',
    label: 'Seeding KOC (< 200K)',
    patch: { maxFollowers: '200000', sortBy: 'aggregateEr', sortDir: 'desc' },
  },
];

// Convert million VND user input into stored USD base (1 USD = 25,000 VND -> 1M VND = 40 USD)
function millionVndToUsdString(millionVnd: string): string {
  if (!millionVnd.trim()) return '';
  const n = Number(millionVnd);
  if (!Number.isFinite(n) || n <= 0) return '';
  return String(Math.round((n * 1_000_000) / USD_TO_VND));
}

export function DiscoverPage({
  onSelectCreator,
  onCompareCreators,
  initialPreset,
  onPresetConsumed,
}: DiscoverPageProps) {
  const [filters, setFilters] = useState<CreatorFiltersPayload>(DEFAULT_FILTERS);
  const [activeGoalId, setActiveGoalId] = useState<string>('all');
  const [searchInput, setSearchInput] = useState('');
  const [minGmvMillionInput, setMinGmvMillionInput] = useState('');
  const [maxBookingMillionInput, setMaxBookingMillionInput] = useState('');
  const [showFilters, setShowFilters] = useState(true);
  const [options, setOptions] = useState<{
    categories: string[];
    revenueSources: RevenueSource[];
  }>({ categories: [], revenueSources: ['video', 'live', 'showcase', 'mixed'] });

  const [result, setResult] = useState<PaginatedResponse<CreatorComputedSummary> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [exporting, setExporting] = useState(false);
  const [shortlistTarget, setShortlistTarget] = useState<{ ids: string[]; label: string } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    api.getFilterOptions().then(setOptions).catch(() => {});
  }, []);

  // Apply one-click preset coming from Overview Tier cards
  useEffect(() => {
    if (!initialPreset) return;
    setSearchInput(initialPreset.search ?? '');
    setMinGmvMillionInput('');
    setMaxBookingMillionInput('');
    setActiveGoalId(initialPreset.liveOnly ? 'live' : 'custom');
    setFilters({ ...DEFAULT_FILTERS, ...initialPreset, page: 1 });
    onPresetConsumed?.();
  }, [initialPreset, onPresetConsumed]);

  // Debounce search input by 250ms
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setFilters((prev) =>
        prev.search === searchInput ? prev : { ...prev, search: searchInput, page: 1 }
      );
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const fetchCreators = useCallback(() => {
    setLoading(true);
    setError(null);
    api
      .getCreators(filters)
      .then(setResult)
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Không thể tải danh sách nhà sáng tạo.')
      )
      .finally(() => setLoading(false));
  }, [filters]);

  useEffect(() => {
    fetchCreators();
  }, [fetchCreators]);

  function updateFilter<K extends keyof CreatorFiltersPayload>(key: K, value: CreatorFiltersPayload[K]) {
    setActiveGoalId('custom');
    setFilters((prev) => ({ ...prev, [key]: value, page: 1 }));
  }

  function applyQuickGoal(preset: QuickGoalPreset) {
    setActiveGoalId(preset.id);
    setSearchInput('');
    setMinGmvMillionInput('');
    setMaxBookingMillionInput('');
    setFilters({ ...DEFAULT_FILTERS, ...preset.patch, page: 1 });
  }

  function handleSort(column: string) {
    setFilters((prev) => ({
      ...prev,
      sortBy: column,
      sortDir: prev.sortBy === column && prev.sortDir === 'desc' ? 'asc' : 'desc',
      page: 1,
    }));
  }

  function resetFilters() {
    setSearchInput('');
    setMinGmvMillionInput('');
    setMaxBookingMillionInput('');
    setActiveGoalId('all');
    setFilters(DEFAULT_FILTERS);
  }

  const activeFilters = useMemo(() => {
    const chips: Array<{ key: keyof CreatorFiltersPayload; label: string }> = [];
    if (filters.search) chips.push({ key: 'search', label: `Từ khóa: "${filters.search}"` });
    if (filters.tier && filters.tier !== 'all')
      chips.push({ key: 'tier', label: `Cấp độ: ${translateTier(filters.tier as CreatorTier)}` });
    if (filters.category && filters.category !== 'all')
      chips.push({ key: 'category', label: `Ngành hàng: ${translateCategory(filters.category)}` });
    if (filters.collaborationFormat && filters.collaborationFormat !== 'all')
      chips.push({
        key: 'collaborationFormat',
        label: `Hình thức: ${translateCollaborationFormat(filters.collaborationFormat as CollaborationFormat)}`,
      });
    if (filters.liveOnly) chips.push({ key: 'liveOnly', label: 'Sẵn sàng LIVE bán hàng' });
    if (filters.maxBookingFeeUsd)
      chips.push({
        key: 'maxBookingFeeUsd',
        label: `Booking ≤ ${formatVnd(Number(filters.maxBookingFeeUsd))}`,
      });
    if (filters.minFollowers)
      chips.push({
        key: 'minFollowers',
        label: `Follower ≥ ${Number(filters.minFollowers).toLocaleString('vi-VN')}`,
      });
    if (filters.maxFollowers)
      chips.push({
        key: 'maxFollowers',
        label: `Follower ≤ ${Number(filters.maxFollowers).toLocaleString('vi-VN')}`,
      });
    if (filters.minEr) chips.push({ key: 'minEr', label: `ER ≥ ${filters.minEr}%` });
    if (filters.minGmv)
      chips.push({ key: 'minGmv', label: `GMV ≥ ${formatVnd(Number(filters.minGmv))}` });
    if (filters.revenueSource)
      chips.push({
        key: 'revenueSource',
        label: `Nguồn doanh thu: ${translateRevenueSource(filters.revenueSource as RevenueSource)}`,
      });
    if (filters.commerceOnly)
      chips.push({ key: 'commerceOnly', label: 'Chỉ kênh có dữ liệu GMV Shop' });
    return chips;
  }, [filters]);

  function clearSingleFilter(key: keyof CreatorFiltersPayload) {
    if (key === 'search') setSearchInput('');
    if (key === 'minGmv') setMinGmvMillionInput('');
    if (key === 'maxBookingFeeUsd') setMaxBookingMillionInput('');
    updateFilter(key, DEFAULT_FILTERS[key]);
  }

  function toggleRowSelection(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function toggleSelectAllPage() {
    if (!result) return;
    const pageIds = result.items.map((c) => c.id);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  }

  async function handleExport(onlySelected: boolean) {
    setExporting(true);
    try {
      const payload = onlySelected
        ? { creatorIds: selectedIds }
        : {
            ...filters,
            minFollowers: filters.minFollowers ? Number(filters.minFollowers) : undefined,
            maxFollowers: filters.maxFollowers ? Number(filters.maxFollowers) : undefined,
            minLikes: filters.minLikes ? Number(filters.minLikes) : undefined,
            minEr: filters.minEr ? Number(filters.minEr) : undefined,
            minGmv: filters.minGmv ? Number(filters.minGmv) : undefined,
            maxBookingFeeUsd: filters.maxBookingFeeUsd ? Number(filters.maxBookingFeeUsd) : undefined,
          };
      const blob = await api.exportCreatorsCsv(payload);
      downloadCsvBlob(blob, onlySelected ? 'kol-koc-da-chon.csv' : 'danh-sach-kol-koc.csv');
      setFeedback(
        onlySelected
          ? `Đã xuất ${selectedIds.length} KOL/KOC đã chọn ra file CSV.`
          : `Đã xuất ${result?.total ?? 0} KOL/KOC phù hợp ra file CSV.`
      );
      window.setTimeout(() => setFeedback(null), 4000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Xuất file CSV thất bại.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Enterprise Campaign Goal Presets */}
      <div className="bg-white border border-slate-200 rounded-lg p-3 flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-slate-500 mr-1">Mục tiêu chiến dịch:</span>
        {QUICK_GOAL_PRESETS.map((preset) => {
          const active = activeGoalId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyQuickGoal(preset)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#0B1628] text-white'
                  : 'bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {/* Top Search & Action Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <label htmlFor="creator-search-input" className="sr-only">
            Tìm KOL/KOC theo tên, username, mã TikTok hoặc hashtag
          </label>
          <input
            id="creator-search-input"
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Tìm username, tên kênh, TikTok ID hoặc hashtag (#megalive, #skincare)..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
              showFilters
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Bộ lọc{activeFilters.length > 0 ? ` (${activeFilters.length})` : ''}
          </button>

          <button
            type="button"
            onClick={() => handleExport(false)}
            disabled={exporting || !result || result.total === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            {exporting ? 'Đang xuất...' : 'Xuất CSV'}
          </button>
        </div>
      </div>

      {/* Bulk Action Bar when creators selected */}
      {selectedIds.length > 0 && (
        <div className="bg-[#0B1628] text-white rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="font-medium font-mono tabular-nums">
            Đã chọn {selectedIds.length} KOL/KOC
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onCompareCreators(selectedIds)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 text-white font-medium transition-colors whitespace-nowrap"
            >
              <GitCompare className="w-3.5 h-3.5" />
              So sánh đã chọn
            </button>
            <button
              type="button"
              onClick={() =>
                setShortlistTarget({
                  ids: selectedIds,
                  label: `${selectedIds.length} KOL/KOC đã chọn`,
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-white font-medium transition-colors whitespace-nowrap"
            >
              <Bookmark className="w-3.5 h-3.5" />
              Lưu danh sách
            </button>
            <button
              type="button"
              onClick={() => handleExport(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-white font-medium transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Xuất mục đã chọn
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="text-slate-300 hover:text-white px-2 py-1"
            >
              Bỏ chọn
            </button>
          </div>
        </div>
      )}

      {feedback && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg px-4 py-2.5 text-xs font-medium">
          {feedback}
        </div>
      )}

      {/* Active Filter Controls */}
      {activeFilters.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500">Bộ lọc đang bật:</span>
          {activeFilters.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => clearSingleFilter(chip.key)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-white border border-slate-300 text-slate-800 rounded-md hover:bg-slate-50 transition-colors"
            >
              <span>{chip.label}</span>
              <X className="w-3 h-3 text-slate-400" />
            </button>
          ))}
          <button
            type="button"
            onClick={resetFilters}
            className="text-xs font-medium text-blue-600 hover:text-blue-800 px-1.5 py-1"
          >
            Xóa tất cả
          </button>
        </div>
      )}

      {/* Main Split: Filter Sidebar + Creator Table */}
      <div className="flex flex-col lg:flex-row gap-5 items-start">
        {showFilters && (
          <aside className="w-full lg:w-[244px] shrink-0 bg-white border border-slate-200 rounded-lg p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-slate-900">Tiêu chí tuyển chọn KOL/KOC</h2>
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs text-blue-600 hover:text-blue-800 font-medium"
              >
                Đặt lại
              </button>
            </div>

            <div>
              <label htmlFor="filter-tier" className="block text-xs font-medium text-slate-700 mb-1">
                Cấp độ KOL/KOC
              </label>
              <select
                id="filter-tier"
                value={filters.tier ?? 'all'}
                onChange={(e) => updateFilter('tier', e.target.value as CreatorTier | 'all')}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="all">Tất cả cấp độ</option>
                {TIER_ORDER.map((t) => (
                  <option key={t} value={t}>
                    {TIER_META_VI[t].label} ({TIER_META_VI[t].range})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="filter-category" className="block text-xs font-medium text-slate-700 mb-1">
                Ngành hàng
              </label>
              <select
                id="filter-category"
                value={filters.category}
                onChange={(e) => updateFilter('category', e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="all">Tất cả ngành hàng</option>
                {options.categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {translateCategory(cat)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="filter-collab-format"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Hình thức hợp tác phù hợp
              </label>
              <select
                id="filter-collab-format"
                value={filters.collaborationFormat ?? 'all'}
                onChange={(e) =>
                  updateFilter('collaborationFormat', e.target.value as CollaborationFormat | 'all')
                }
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="all">Tất cả hình thức</option>
                <option value="live_commerce">LIVE bán hàng chủ lực</option>
                <option value="video_ads">Video quảng cáo & Gắn giỏ</option>
                <option value="multi_channel">Đa kênh Video + LIVE</option>
                <option value="brand_seeding">Seeding & Phủ nhận diện</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor="filter-min-followers"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Follower từ
                </label>
                <input
                  id="filter-min-followers"
                  type="number"
                  min={0}
                  step={10000}
                  value={filters.minFollowers}
                  onChange={(e) => updateFilter('minFollowers', e.target.value)}
                  placeholder="50000"
                  className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-xs font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="filter-max-followers"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Follower đến
                </label>
                <input
                  id="filter-max-followers"
                  type="number"
                  min={0}
                  step={10000}
                  value={filters.maxFollowers}
                  onChange={(e) => updateFilter('maxFollowers', e.target.value)}
                  placeholder="Bất kỳ"
                  className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-xs font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="filter-min-er" className="block text-xs font-medium text-slate-700 mb-1">
                  ER tối thiểu (%)
                </label>
                <input
                  id="filter-min-er"
                  type="number"
                  min={0}
                  step={0.5}
                  value={filters.minEr}
                  onChange={(e) => updateFilter('minEr', e.target.value)}
                  placeholder="8"
                  className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-xs font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="filter-max-booking"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Booking ≤ (tr ₫)
                </label>
                <input
                  id="filter-max-booking"
                  type="number"
                  min={0}
                  step={5}
                  value={maxBookingMillionInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setMaxBookingMillionInput(val);
                    updateFilter('maxBookingFeeUsd', millionVndToUsdString(val));
                  }}
                  placeholder="50"
                  className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-xs font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-3">
              <div className="text-xs font-semibold text-slate-800">
                Hiệu suất bán hàng & LIVE
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(filters.liveOnly)}
                  onChange={(e) => updateFilter('liveOnly', e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                />
                <span>Chỉ kênh có hiệu suất LIVE</span>
              </label>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(filters.commerceOnly)}
                  onChange={(e) => updateFilter('commerceOnly', e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                />
                <span>Chỉ kênh đã có GMV Shop</span>
              </label>

              <div>
                <label htmlFor="filter-min-gmv" className="block text-xs font-medium text-slate-700 mb-1">
                  GMV 30 ngày từ (triệu ₫)
                </label>
                <input
                  id="filter-min-gmv"
                  type="number"
                  min={0}
                  step={100}
                  value={minGmvMillionInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setMinGmvMillionInput(val);
                    updateFilter('minGmv', millionVndToUsdString(val));
                  }}
                  placeholder="500"
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="filter-revenue-source"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Nguồn doanh thu chính
                </label>
                <select
                  id="filter-revenue-source"
                  value={filters.revenueSource}
                  onChange={(e) => updateFilter('revenueSource', e.target.value as RevenueSource | '')}
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="">Tất cả nguồn doanh thu</option>
                  <option value="live">LIVE bán hàng</option>
                  <option value="video">Video ngắn</option>
                  <option value="mixed">Kết hợp Video & LIVE</option>
                  <option value="showcase">Trưng bày hồ sơ</option>
                </select>
              </div>
            </div>
          </aside>
        )}

        <div className="flex-1 min-w-0 w-full">
          <SectionCard
            title={`Danh sách KOL/KOC${result ? ` (${result.total})` : ''}`}
            subtitle="Phân tầng tự động theo quy mô follower; giá booking & CPM tham khảo tính từ dữ liệu đã xác thực"
            noPadding
            action={
              <div className="flex items-center gap-2 text-xs">
                <label htmlFor="discover-sort-select" className="text-slate-500 whitespace-nowrap">
                  Sắp xếp:
                </label>
                <select
                  id="discover-sort-select"
                  value={`${filters.sortBy}:${filters.sortDir}`}
                  onChange={(e) => {
                    const [sortBy, sortDir] = e.target.value.split(':') as [string, 'asc' | 'desc'];
                    setFilters((prev) => ({ ...prev, sortBy, sortDir, page: 1 }));
                  }}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="followers:desc">Follower (Cao đến thấp)</option>
                  <option value="gmv30dUsd:desc">GMV 30 ngày (Cao đến thấp)</option>
                  <option value="aggregateEr:desc">Tỷ lệ tương tác ER (Cao đến thấp)</option>
                  <option value="estimatedCpmUsd:asc">CPM tham khảo (Thấp đến cao)</option>
                  <option value="averageViews:desc">Lượt xem TB (Cao đến thấp)</option>
                  <option value="followerGrowthRate30d:desc">Tăng trưởng 30 ngày (Cao đến thấp)</option>
                </select>
              </div>
            }
          >
            {error ? (
              <div className="p-5">
                <ErrorState message={error} onRetry={fetchCreators} />
              </div>
            ) : loading ? (
              <TableSkeleton rows={8} cols={7} />
            ) : !result || result.items.length === 0 ? (
              <EmptyState
                title="Không tìm thấy KOL/KOC phù hợp"
                description="Thử mở rộng cấp độ follower, nâng mức ngân sách booking hoặc đặt lại bộ lọc mục tiêu."
                action={
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700"
                  >
                    Đặt lại bộ lọc
                  </button>
                }
              />
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                        <th className="py-2.5 pl-4 pr-1.5 w-8">
                          <input
                            type="checkbox"
                            aria-label="Chọn tất cả KOL/KOC trên trang"
                            checked={
                              result.items.length > 0 &&
                              result.items.every((c) => selectedIds.includes(c.id))
                            }
                            onChange={toggleSelectAllPage}
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                          />
                        </th>
                        <th className="py-2.5 px-2.5 whitespace-nowrap">Nhà sáng tạo / Cấp độ</th>
                        <th className="py-2.5 px-2.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleSort('followers')}
                            className="inline-flex items-center gap-1 hover:text-slate-900 whitespace-nowrap"
                          >
                            Follower
                            <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                        <th className="py-2.5 px-2.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleSort('averageViews')}
                            className="inline-flex items-center gap-1 hover:text-slate-900 whitespace-nowrap"
                          >
                            View TB
                            <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                        <th className="py-2.5 px-2.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleSort('aggregateEr')}
                            className="inline-flex items-center gap-1 hover:text-slate-900 whitespace-nowrap"
                          >
                            ER tổng
                            <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                        <th className="py-2.5 px-2.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleSort('gmv30dUsd')}
                            className="inline-flex items-center gap-1 hover:text-slate-900 whitespace-nowrap"
                          >
                            GMV 30 ngày
                            <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                        <th className="py-2.5 px-2.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleSort('estimatedCpmUsd')}
                            className="inline-flex items-center gap-1 hover:text-slate-900 whitespace-nowrap"
                          >
                            Booking / CPM
                            <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                        <th className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {result.items.map((creator) => {
                        const isChecked = selectedIds.includes(creator.id);
                        return (
                          <tr
                            key={creator.id}
                            className={`transition-colors ${
                              isChecked ? 'bg-blue-50/50' : 'hover:bg-slate-50/80'
                            }`}
                          >
                            <td className="py-2.5 pl-4 pr-1.5">
                              <input
                                type="checkbox"
                                aria-label={`Chọn ${creator.displayName}`}
                                checked={isChecked}
                                onChange={() => toggleRowSelection(creator.id)}
                                className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                              />
                            </td>
                            <td className="py-2.5 px-2.5 max-w-[250px]">
                              <button
                                type="button"
                                onClick={() => onSelectCreator(creator.id)}
                                className="flex items-center gap-2.5 text-left group focus-visible:outline-none min-w-0"
                              >
                                <CreatorAvatar
                                  src={creator.avatarUrl}
                                  name={creator.displayName}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-slate-900 group-hover:text-blue-600 truncate">
                                    {creator.displayName}
                                  </div>
                                  <div className="text-[11px] text-slate-500 truncate">
                                    <span className="font-medium text-slate-700">
                                      {translateTier(creator.computed.tier)}
                                    </span>
                                    {' · '}
                                    {translateCategory(creator.mainCategory)}
                                  </div>
                                </div>
                              </button>
                            </td>
                            <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-xs text-slate-900 whitespace-nowrap">
                              <div className="font-medium">{formatCompactNumber(creator.followers)}</div>
                              <div className="text-[11px] text-slate-400 font-sans">
                                {creator.computed.liveReady ? 'Có LIVE' : 'Chuyên Video'}
                              </div>
                            </td>
                            <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-xs text-slate-800 whitespace-nowrap">
                              {formatCompactNumber(creator.computed.averageViews)}
                            </td>
                            <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                              <span
                                className={
                                  creator.computed.aggregateEr !== null
                                    ? 'text-slate-900 font-medium'
                                    : 'text-slate-400'
                                }
                              >
                                {formatPercent(creator.computed.aggregateEr)}
                              </span>
                            </td>
                            <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                              {creator.commerce.gmv30dUsd !== null ? (
                                <div>
                                  <div className="text-slate-900 font-medium">
                                    {formatVnd(creator.commerce.gmv30dUsd)}
                                  </div>
                                  <div className="text-[11px] text-slate-500 font-sans">
                                    {translateRevenueSource(creator.commerce.primaryRevenueSource)}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-[11px] text-slate-400 font-sans">Chưa thu thập</span>
                              )}
                            </td>
                            <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                              {creator.commerce.referenceBookingRateUsd ? (
                                <div>
                                  <div className="text-slate-900 font-medium">
                                    {formatVnd(creator.commerce.referenceBookingRateUsd.amount)}
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    {creator.computed.estimatedCpmUsd !== null
                                      ? `CPM ${formatVnd(creator.computed.estimatedCpmUsd, false)}`
                                      : 'CPM —'}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-[11px] text-slate-400 font-sans">Chưa có báo giá</span>
                              )}
                            </td>
                            <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setShortlistTarget({
                                      ids: [creator.id],
                                      label: `${creator.displayName} (@${creator.username})`,
                                    })
                                  }
                                  aria-label={`Lưu ${creator.displayName} vào danh sách`}
                                  className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
                                >
                                  <Bookmark className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onSelectCreator(creator.id)}
                                  className="px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors"
                                >
                                  Hồ sơ
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <PaginationBar
                  page={result.page}
                  totalPages={result.totalPages}
                  total={result.total}
                  pageSize={result.pageSize}
                  onPageChange={(nextPage) => setFilters((prev) => ({ ...prev, page: nextPage }))}
                />
              </>
            )}
          </SectionCard>
        </div>
      </div>

      {shortlistTarget && (
        <SaveToShortlistModal
          creatorIds={shortlistTarget.ids}
          creatorLabel={shortlistTarget.label}
          onClose={() => setShortlistTarget(null)}
          onSaved={() => {
            setFeedback(`Đã lưu ${shortlistTarget.label} vào danh sách.`);
            window.setTimeout(() => setFeedback(null), 4000);
          }}
        />
      )}
    </div>
  );
}
