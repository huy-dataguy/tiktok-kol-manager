import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Plus, X } from 'lucide-react';
import { api } from '../lib/api';
import {
  translateCategory,
  translateCollaborationFormat,
  translateTier,
} from '../lib/i18n';
import { formatCompactNumber, formatPercent, formatVnd } from '../lib/metrics';
import type { CreatorComputedSummary, CreatorProfileSnapshot } from '../shared/types';
import { CreatorAvatar, EmptyState, ErrorState, SectionCard, TableSkeleton } from '../components/ui';

interface ComparePageProps {
  initialIds: string[];
  onSelectCreator: (id: string) => void;
}

export function ComparePage({ initialIds, onSelectCreator }: ComparePageProps) {
  const [allCreators, setAllCreators] = useState<CreatorComputedSummary[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>(
    initialIds.length > 0 ? initialIds.slice(0, 4) : ['cr-17', 'cr-01', 'cr-19', 'cr-21']
  );
  const [compared, setCompared] = useState<
    Array<CreatorComputedSummary & { snapshots: CreatorProfileSnapshot[] }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pickerId, setPickerId] = useState('');

  useEffect(() => {
    if (initialIds.length > 0) {
      setSelectedIds(initialIds.slice(0, 4));
    }
  }, [initialIds]);

  useEffect(() => {
    api
      .getCreators({ page: 1, pageSize: 50 })
      .then((res) => setAllCreators(res.items))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (selectedIds.length === 0) {
      setCompared([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    api
      .compareCreators(selectedIds)
      .then((res) => setCompared(res.creators))
      .catch((err) => setError(err instanceof Error ? err.message : 'Không thể so sánh các nhà sáng tạo.'))
      .finally(() => setLoading(false));
  }, [selectedIds]);

  function addCreator() {
    if (!pickerId || selectedIds.includes(pickerId) || selectedIds.length >= 4) return;
    setSelectedIds((prev) => [...prev, pickerId]);
    setPickerId('');
  }

  function removeCreator(id: string) {
    setSelectedIds((prev) => prev.filter((x) => x !== id));
  }

  const availableToAdd = allCreators.filter((c) => !selectedIds.includes(c.id));

  const chartData = compared.map((c) => ({
    name: `@${c.username}`,
    avgViewsK: c.computed.averageViews ? Math.round(c.computed.averageViews / 1000) : 0,
    medianViewsK: c.computed.medianViews ? Math.round(c.computed.medianViews / 1000) : 0,
    aggregateEr: c.computed.aggregateEr ?? 0,
  }));

  const metricRows: Array<{
    label: string;
    render: (c: CreatorComputedSummary) => React.ReactNode;
  }> = [
    {
      label: 'Cấp độ KOL/KOC',
      render: (c) => <span className="font-semibold text-slate-900">{translateTier(c.computed.tier)}</span>,
    },
    { label: 'Ngành hàng', render: (c) => translateCategory(c.mainCategory) },
    {
      label: 'Hình thức hợp tác phù hợp',
      render: (c) => translateCollaborationFormat(c.computed.collaborationFormat),
    },
    {
      label: 'Follower',
      render: (c) => <span className="font-mono tabular-nums">{formatCompactNumber(c.followers)}</span>,
    },
    {
      label: 'Lượt xem trung bình',
      render: (c) => (
        <span className="font-mono tabular-nums">{formatCompactNumber(c.computed.averageViews)}</span>
      ),
    },
    {
      label: 'Lượt xem trung vị',
      render: (c) => (
        <span className="font-mono tabular-nums">{formatCompactNumber(c.computed.medianViews)}</span>
      ),
    },
    {
      label: 'ER tổng hợp',
      render: (c) => (
        <span className="font-mono tabular-nums font-medium">{formatPercent(c.computed.aggregateEr)}</span>
      ),
    },
    {
      label: 'ER trung vị video',
      render: (c) => (
        <span className="font-mono tabular-nums">{formatPercent(c.computed.medianVideoEr)}</span>
      ),
    },
    {
      label: 'Tăng trưởng Follower 30 ngày',
      render: (c) =>
        c.computed.followerGrowthRate30d !== null ? (
          <span className="font-mono tabular-nums text-emerald-700">
            {formatPercent(c.computed.followerGrowthRate30d, true)} (
            +{formatCompactNumber(c.computed.followerGrowth30d)})
          </span>
        ) : (
          <span className="text-xs text-slate-400">Chưa đủ lịch sử</span>
        ),
    },
    {
      label: 'GMV 30 ngày (TikTok Shop)',
      render: (c) =>
        c.commerce.gmv30dUsd !== null ? (
          <span className="font-mono tabular-nums font-medium">{formatVnd(c.commerce.gmv30dUsd)}</span>
        ) : (
          <span className="text-xs text-slate-400">Chưa thu thập</span>
        ),
    },
    {
      label: 'GPM tổng / GPM LIVE',
      render: (c) =>
        c.commerce.overallGpmUsd !== null ? (
          <span className="font-mono tabular-nums">
            {formatVnd(c.commerce.overallGpmUsd, false)}
            {c.commerce.liveGpmUsd !== null ? ` · LIVE ${formatVnd(c.commerce.liveGpmUsd, false)}` : ''}
          </span>
        ) : (
          <span className="text-xs text-slate-400">Chưa thu thập</span>
        ),
    },
    {
      label: 'Giá booking tham khảo',
      render: (c) =>
        c.commerce.referenceBookingRateUsd ? (
          <span className="font-mono tabular-nums font-medium">
            {formatVnd(c.commerce.referenceBookingRateUsd.amount)}
          </span>
        ) : (
          <span className="text-xs text-slate-400">Chưa có</span>
        ),
    },
    {
      label: 'CPM tham khảo / 1K view',
      render: (c) =>
        c.computed.estimatedCpmUsd !== null ? (
          <span className="font-mono tabular-nums">
            {formatVnd(c.computed.estimatedCpmUsd, false)}
          </span>
        ) : (
          <span className="text-xs text-slate-400">Chưa đủ dữ liệu</span>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Selector Bar */}
      <SectionCard
        title="So sánh trực tiếp các nhà sáng tạo"
        subtitle="Chọn tối đa 4 nhà sáng tạo để đối chiếu quy mô follower, lượt xem, tương tác và chỉ số thương mại hiện có"
      >
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            {compared.map((c) => (
              <div
                key={c.id}
                className="inline-flex items-center gap-2 pl-2 pr-2.5 py-1.5 rounded-md border border-slate-200 bg-slate-50 text-xs font-medium text-slate-800"
              >
                <CreatorAvatar src={c.avatarUrl} name={c.displayName} size="sm" />
                <span>{c.displayName}</span>
                <button
                  type="button"
                  onClick={() => removeCreator(c.id)}
                  aria-label={`Bỏ ${c.displayName} khỏi bảng so sánh`}
                  className="text-slate-400 hover:text-slate-700 p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          {selectedIds.length < 4 && (
            <div className="flex items-center gap-2 shrink-0">
              <label htmlFor="compare-creator-picker" className="sr-only">
                Thêm nhà sáng tạo để so sánh
              </label>
              <select
                id="compare-creator-picker"
                value={pickerId}
                onChange={(e) => setPickerId(e.target.value)}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 min-w-[210px]"
              >
                <option value="">Thêm nhà sáng tạo để so sánh...</option>
                {availableToAdd.map((c) => (
                  <option key={c.id} value={c.id}>
                    [{translateTier(c.computed.tier)}] {c.displayName} (@{c.username})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={addCreator}
                disabled={!pickerId}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-40 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Thêm
              </button>
            </div>
          )}
        </div>
      </SectionCard>

      {error && <ErrorState message={error} />}

      {loading ? (
        <SectionCard title="Đang tải bảng so sánh">
          <TableSkeleton rows={6} cols={4} />
        </SectionCard>
      ) : compared.length === 0 ? (
        <SectionCard>
          <EmptyState
            title="Chọn nhà sáng tạo để bắt đầu so sánh"
            description="Chọn từ 2 đến 4 nhà sáng tạo bằng danh sách phía trên hoặc chọn trực tiếp từ trang Khám phá."
          />
        </SectionCard>
      ) : (
        <>
          {/* Comparative Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <SectionCard
              title="Lượt xem trung bình và trung vị (Nghìn lượt)"
              subtitle="Giúp nhận biết mức độ ổn định lượt xem so với các video viral đột biến"
            >
              <div className="h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#334155' }} />
                    <YAxis unit="K" tick={{ fontSize: 11, fill: '#64748B' }} width={48} />
                    <Tooltip formatter={(v: unknown) => [`${v}K lượt xem`]} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="avgViewsK" name="Lượt xem TB" fill="#2563EB" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="medianViewsK" name="Lượt xem trung vị" fill="#0F172A" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>

            <SectionCard
              title="So sánh tỷ lệ tương tác tổng hợp (%)"
              subtitle="Tính chính xác bằng tổng tương tác chia cho tổng lượt xem đã thu thập"
            >
              <div className="h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#334155' }} />
                    <YAxis unit="%" tick={{ fontSize: 11, fill: '#64748B' }} width={44} />
                    <Tooltip formatter={(v: unknown) => [`${v}%`, 'ER tổng hợp']} />
                    <Bar dataKey="aggregateEr" name="ER tổng hợp %" fill="#16A34A" radius={[4, 4, 0, 0]} barSize={36} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>
          </div>

          {/* Structured Side-by-Side Table */}
          <SectionCard
            title="Bảng đối chiếu chỉ số chi tiết"
            subtitle="Các chỉ số chưa thu thập hoặc không khả dụng đều hiển thị minh bạch, không ước lượng"
            noPadding
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70">
                    <th className="py-3 pl-5 pr-3 text-xs font-medium text-slate-500 w-52">Chỉ số</th>
                    {compared.map((c) => (
                      <th key={c.id} className="py-3 px-4 text-left">
                        <button
                          type="button"
                          onClick={() => onSelectCreator(c.id)}
                          className="flex items-center gap-2.5 group text-left"
                        >
                          <CreatorAvatar src={c.avatarUrl} name={c.displayName} size="sm" />
                          <div>
                            <div className="text-xs font-semibold text-slate-900 group-hover:text-blue-600">
                              {c.displayName}
                            </div>
                            <div className="text-[11px] font-normal text-slate-500">@{c.username}</div>
                          </div>
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {metricRows.map((row) => (
                    <tr key={row.label} className="hover:bg-slate-50/70">
                      <td className="py-3 pl-5 pr-3 font-medium text-slate-600">{row.label}</td>
                      {compared.map((c) => (
                        <td key={c.id} className="py-3 px-4 text-slate-900">
                          {row.render(c)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </>
      )}
    </div>
  );
}
