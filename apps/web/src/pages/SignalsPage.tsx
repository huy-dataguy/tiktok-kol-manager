import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { apiGet, apiPatch } from '../api/client';
import type { Alert } from '../types';
import { EmptyState, ErrorState, SectionCard, TableSkeleton } from '../components/ui';

const SEVERITY_LABEL: Record<Alert['severity'], string> = {
  critical: 'Cần xử lý',
  warning: 'Cần chú ý',
  info: 'Thông tin',
};

const SEVERITY_CLASS: Record<Alert['severity'], string> = {
  critical: 'text-red-700 bg-red-50 border-red-200',
  warning: 'text-amber-700 bg-amber-50 border-amber-200',
  info: 'text-slate-600 bg-slate-50 border-slate-200',
};

const TYPE_LABEL: Record<string, string> = {
  follower_drop: 'Follower giảm',
  er_drop: 'Engagement giảm',
  no_new_video: 'Không đăng bài',
  breakout: 'Video đột phá',
  growth_up: 'Tăng trưởng',
  data_error: 'Lỗi dữ liệu',
};

const STATUS_LABEL: Record<string, string> = {
  open: 'Đang mở',
  acknowledged: 'Đã xem',
  resolved: 'Đã xử lý',
};

function formatDateTime(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function SignalsPage({ onSelectCreator }: { onSelectCreator: (id: string) => void }) {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'open' | 'acknowledged' | 'resolved'>('all');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    apiGet<Alert[]>('/alerts?limit=100')
      .then(setAlerts)
      .catch((err) => setError(err instanceof Error ? err.message : 'Không tải được tín hiệu.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function updateStatus(id: string, status: 'acknowledged' | 'resolved') {
    setUpdatingId(id);
    setError(null);
    try {
      await apiPatch(`/alerts/${id}`, { status });
      setAlerts((prev) => prev.map((alert) => (alert.id === id ? { ...alert, status } : alert)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không cập nhật được tín hiệu.');
    } finally {
      setUpdatingId(null);
    }
  }

  const filtered = filter === 'all' ? alerts : alerts.filter((alert) => alert.status === filter);
  const openCount = alerts.filter((alert) => alert.status === 'open').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Tín hiệu KOL/KOC</h2>
          <p className="text-xs text-slate-500">
            Biến động đáng chú ý từ dữ liệu công khai: follower, engagement, nhịp đăng bài và video đột phá.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value as typeof filter)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
          >
            <option value="all">Tất cả ({alerts.length})</option>
            <option value="open">Đang mở ({openCount})</option>
            <option value="acknowledged">Đã xem</option>
            <option value="resolved">Đã xử lý</option>
          </select>
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Làm mới
          </button>
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={load} />}

      {loading ? (
        <SectionCard title="Đang tải tín hiệu">
          <TableSkeleton rows={6} cols={5} />
        </SectionCard>
      ) : filtered.length === 0 ? (
        <SectionCard>
          <EmptyState
            title={filter === 'all' ? 'Chưa có tín hiệu nào' : 'Không có tín hiệu ở trạng thái này'}
            description="Tín hiệu được tạo khi chạy đồng bộ và tính metrics dtk."
          />
        </SectionCard>
      ) : (
        <SectionCard noPadding>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 bg-slate-50/70">
                  <th className="py-2.5 pl-5 pr-3">Ưu tiên</th>
                  <th className="py-2.5 px-3">Loại</th>
                  <th className="py-2.5 px-3">Nội dung</th>
                  <th className="py-2.5 px-3">Trạng thái</th>
                  <th className="py-2.5 px-3">Thời gian</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((alert) => (
                  <tr key={alert.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pl-5 pr-3 whitespace-nowrap">
                      <span className={`px-2 py-0.5 rounded-md border font-medium ${SEVERITY_CLASS[alert.severity]}`}>
                        {SEVERITY_LABEL[alert.severity]}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-slate-700">{TYPE_LABEL[alert.type] ?? alert.type}</td>
                    <td className="py-2.5 px-3 text-slate-900">
                      <div>{alert.message}</div>
                      {alert.kol_id && (
                        <button
                          type="button"
                          onClick={() => onSelectCreator(alert.kol_id as string)}
                          className="text-[11px] text-blue-600 hover:underline mt-0.5"
                        >
                          Xem hồ sơ nhà sáng tạo
                        </button>
                      )}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className={alert.status === 'open' ? 'text-amber-700 font-medium' : alert.status === 'resolved' ? 'text-emerald-700 font-medium' : 'text-slate-600'}>
                        {STATUS_LABEL[alert.status] ?? alert.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap font-mono">{formatDateTime(alert.created_at)}</td>
                    <td className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">
                      {alert.status === 'open' ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={updatingId === alert.id}
                            onClick={() => void updateStatus(alert.id, 'acknowledged')}
                            className="px-2.5 py-1 rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                          >
                            Đã xem
                          </button>
                          <button
                            type="button"
                            disabled={updatingId === alert.id}
                            onClick={() => void updateStatus(alert.id, 'resolved')}
                            className="px-2.5 py-1 rounded-md bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40"
                          >
                            Xử lý
                          </button>
                        </div>
                      ) : alert.status === 'acknowledged' ? (
                        <button
                          type="button"
                          disabled={updatingId === alert.id}
                          onClick={() => void updateStatus(alert.id, 'resolved')}
                          className="px-2.5 py-1 rounded-md bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40"
                        >
                          Đánh dấu xử lý
                        </button>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}
    </div>
  );
}
