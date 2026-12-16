import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { apiGet, apiPatch, apiPost } from '../api/client';
import { api } from '../lib/api';
import type { Booking, KolSummary } from '../types';
import { CreatorAvatar, EmptyState, ErrorState, SectionCard, TableSkeleton } from '../components/ui';

const COLUMNS: Array<{ key: Booking['status']; label: string }> = [
  { key: 'prospect', label: 'Prospect' },
  { key: 'contacted', label: 'Đã liên hệ' },
  { key: 'negotiating', label: 'Đàm phán' },
  { key: 'booked', label: 'Đã book' },
  { key: 'completed', label: 'Hoàn thành' },
  { key: 'cancelled', label: 'Huỷ' },
];

function formatDate(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(date);
}

export function BookingsPage({ onSelectCreator }: { onSelectCreator: (id: string) => void }) {
  const [pipeline, setPipeline] = useState<Record<string, Booking[]> | null>(null);
  const [kols, setKols] = useState<KolSummary[]>([]);
  const [campaigns, setCampaigns] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [completeBooking, setCompleteBooking] = useState<Booking | null>(null);
  const [resultViews, setResultViews] = useState('');
  const [resultEngagement, setResultEngagement] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    Promise.all([
      apiGet<Record<string, Booking[]>>('/bookings/pipeline'),
      apiGet<KolSummary[]>('/kols?limit=100'),
      api.getCampaigns().then((res) => res.items.map((c) => ({ id: c.id, name: c.name }))),
    ])
      .then(([pipelineRes, kolsRes, campaignsRes]) => {
        setPipeline(pipelineRes);
        setKols(kolsRes);
        setCampaigns(campaignsRes);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Không tải được pipeline booking.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const kolMap = useMemo(() => new Map(kols.map((kol) => [kol.id, kol])), [kols]);
  const campaignMap = useMemo(() => new Map(campaigns.map((campaign) => [campaign.id, campaign])), [campaigns]);
  const allBookings = Object.values(pipeline ?? {}).flat();

  async function moveBooking(bookingId: string, status: Booking['status'], result?: { resultViews: number; resultEngagement: number }) {
    setBusyId(bookingId);
    setError(null);
    try {
      await apiPatch(`/bookings/${bookingId}`, { status, ...(result ?? {}) });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không cập nhật được booking.');
    } finally {
      setBusyId(null);
    }
  }

  function handleStatusChange(booking: Booking, status: Booking['status']) {
    if (status === booking.status) return;
    if (status === 'completed') {
      setCompleteBooking(booking);
      setResultViews(booking.result_views ? String(booking.result_views) : '');
      setResultEngagement(booking.result_engagement ? String(booking.result_engagement) : '');
      return;
    }
    void moveBooking(booking.id, status);
  }

  function handleDrop(status: Booking['status'], event: React.DragEvent) {
    event.preventDefault();
    event.currentTarget.classList.remove('ring-2');
    const bookingId = event.dataTransfer.getData('text/booking-id');
    if (!bookingId) return;
    const booking = allBookings.find((item) => item.id === bookingId);
    if (!booking || booking.status === status) return;
    handleStatusChange(booking, status);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Booking &amp; đối soát kết quả</h2>
          <p className="text-xs text-slate-500">
            Kéo thả hoặc đổi trạng thái để theo dõi pipeline booking; khi hoàn thành nhập views và engagement thực tế.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          Thêm booking
        </button>
      </div>

      {error && <ErrorState message={error} onRetry={load} />}

      {loading ? (
        <SectionCard title="Đang tải pipeline booking">
          <TableSkeleton rows={5} cols={4} />
        </SectionCard>
      ) : allBookings.length === 0 ? (
        <SectionCard>
          <EmptyState title="Chưa có booking nào" description="Thêm booking đầu tiên để bắt đầu theo dõi pipeline với nhà sáng tạo." />
        </SectionCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-6 gap-3 items-start">
          {COLUMNS.map((column) => {
            const items = pipeline?.[column.key] ?? [];
            return (
              <div
                key={column.key}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.currentTarget.classList.add('ring-2');
                }}
                onDragLeave={(e) => e.currentTarget.classList.remove('ring-2')}
                onDrop={(e) => handleDrop(column.key, e)}
                className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 space-y-2.5 min-h-[140px] ring-blue-300"
              >
                <div className="flex items-center justify-between gap-2 px-1">
                  <span className="text-xs font-semibold text-slate-800">{column.label}</span>
                  <span className="text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                    {items.length}
                  </span>
                </div>
                {items.map((booking) => {
                  const kol = kolMap.get(booking.kol_id);
                  const campaign = booking.campaign_id ? campaignMap.get(booking.campaign_id) : null;
                  return (
                    <div
                      key={booking.id}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData('text/booking-id', booking.id)}
                      className="bg-white border border-slate-200 rounded-md p-3 space-y-1.5 text-xs shadow-sm cursor-grab active:cursor-grabbing"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectCreator(booking.kol_id)}
                        className="flex items-center gap-2 text-left w-full min-w-0 group"
                      >
                        <CreatorAvatar src={kol?.avatarUrl ?? null} name={kol?.nickname ?? 'KOL'} size="sm" />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 group-hover:text-blue-600 truncate">
                            {kol?.nickname ?? booking.kol_id.slice(0, 8)}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">@{kol?.handle ?? '—'}</div>
                        </div>
                      </button>
                      <div className="text-[11px] text-slate-600 line-clamp-2">{campaign?.name ?? 'Chưa gắn chiến dịch'}</div>
                      {booking.deliverables && <div className="text-[11px] text-slate-500 line-clamp-2">{booking.deliverables}</div>}
                      <div className="text-[11px] text-slate-400 font-mono">
                        {formatDate(booking.start_date)} → {formatDate(booking.end_date)}
                      </div>
                      {booking.status === 'completed' && (
                        <div className="text-[11px] bg-emerald-50 border border-emerald-100 text-emerald-800 rounded px-2 py-1">
                          Kết quả: {booking.result_views ?? '—'} view / {booking.result_engagement ?? '—'} engagement
                        </div>
                      )}
                      <select
                        aria-label={`Trạng thái booking của ${kol?.nickname ?? 'KOL'}`}
                        value={booking.status}
                        disabled={busyId === booking.id}
                        onChange={(e) => handleStatusChange(booking, e.target.value as Booking['status'])}
                        className="w-full rounded border border-slate-200 bg-slate-50 px-1.5 py-1 text-[11px] text-slate-700 disabled:opacity-50"
                      >
                        {COLUMNS.map((opt) => (
                          <option key={opt.key} value={opt.key}>{opt.label}</option>
                        ))}
                      </select>
                    </div>
                  );
                })}
                {items.length === 0 && <div className="text-[11px] text-slate-400 px-1 py-3 text-center">Trống</div>}
              </div>
            );
          })}
        </div>
      )}

      {showCreate && (
        <CreateBookingModal
          kols={kols}
          campaigns={campaigns}
          onClose={() => setShowCreate(false)}
          onCreated={() => {
            setShowCreate(false);
            load();
          }}
        />
      )}

      {completeBooking && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Hoàn thành booking</h2>
              <button type="button" onClick={() => setCompleteBooking(null)} className="text-slate-400 hover:text-slate-600 p-1" aria-label="Đóng">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <p className="text-slate-500">Nhập kết quả thực tế để lưu lịch sử chiến dịch.</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="booking-result-views" className="block font-medium text-slate-700 mb-1">Views thực tế</label>
                  <input id="booking-result-views" type="number" value={resultViews} onChange={(e) => setResultViews(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900" />
                </div>
                <div>
                  <label htmlFor="booking-result-eng" className="block font-medium text-slate-700 mb-1">Engagement thực tế</label>
                  <input id="booking-result-eng" type="number" value={resultEngagement} onChange={(e) => setResultEngagement(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setCompleteBooking(null)} className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md">Hủy</button>
                <button
                  type="button"
                  disabled={!resultViews || !resultEngagement || busyId === completeBooking.id}
                  onClick={() => {
                    void moveBooking(completeBooking.id, 'completed', {
                      resultViews: Number(resultViews),
                      resultEngagement: Number(resultEngagement),
                    });
                    setCompleteBooking(null);
                  }}
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-40"
                >
                  Lưu kết quả
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function CreateBookingModal({
  kols,
  campaigns,
  onClose,
  onCreated,
}: {
  kols: KolSummary[];
  campaigns: Array<{ id: string; name: string }>;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [kolId, setKolId] = useState(kols[0]?.id ?? '');
  const [campaignId, setCampaignId] = useState('');
  const [deliverables, setDeliverables] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setSubmitting(true);
    setError(null);
    try {
      await apiPost<Booking>('/bookings', {
        kolId,
        campaignId: campaignId || null,
        status: 'prospect',
        deliverables: deliverables || null,
        startDate: startDate || null,
        endDate: endDate || null,
      });
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tạo được booking');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Thêm booking</h2>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1" aria-label="Đóng">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-4 text-xs">
          {error && <div className="bg-red-50 border border-red-200 text-red-800 rounded-md px-3 py-2">{error}</div>}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="booking-kol" className="block font-medium text-slate-700 mb-1">KOL/KOC</label>
              <select id="booking-kol" value={kolId} onChange={(e) => setKolId(e.target.value)} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900">
                {kols.map((kol) => (
                  <option key={kol.id} value={kol.id}>{kol.nickname} (@{kol.handle ?? '—'})</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="booking-campaign" className="block font-medium text-slate-700 mb-1">Chiến dịch</label>
              <select id="booking-campaign" value={campaignId} onChange={(e) => setCampaignId(e.target.value)} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900">
                <option value="">Không gắn chiến dịch</option>
                {campaigns.map((campaign) => (
                  <option key={campaign.id} value={campaign.id}>{campaign.name}</option>
                ))}
              </select>
            </div>
            <div className="col-span-2">
              <label htmlFor="booking-deliverables" className="block font-medium text-slate-700 mb-1">Deliverables</label>
              <input id="booking-deliverables" type="text" placeholder="VD: 1 video review 60s" value={deliverables} onChange={(e) => setDeliverables(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900" />
            </div>
            <div>
              <label htmlFor="booking-start" className="block font-medium text-slate-700 mb-1">Bắt đầu</label>
              <input id="booking-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900" />
            </div>
            <div>
              <label htmlFor="booking-end" className="block font-medium text-slate-700 mb-1">Kết thúc</label>
              <input id="booking-end" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" onClick={onClose} className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md">Hủy</button>
            <button type="button" disabled={!kolId || submitting} onClick={() => void submit()} className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-40">
              {submitting ? 'Đang tạo...' : 'Tạo booking'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
