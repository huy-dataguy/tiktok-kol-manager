import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPatch, apiPost } from '../api/client';
import type { Booking, Campaign, KolSummary } from '../types';
import { Badge, EmptyState, ErrorBox, Loading, Modal } from '../components/ui';
import { formatDate, formatMoney, statusLabel } from '../utils/format';

const COLUMNS: Array<{ key: Booking['status']; label: string }> = [
  { key: 'prospect', label: 'Prospect' },
  { key: 'contacted', label: 'Đã liên hệ' },
  { key: 'negotiating', label: 'Đàm phán' },
  { key: 'booked', label: 'Đã book' },
  { key: 'completed', label: 'Hoàn thành' },
  { key: 'cancelled', label: 'Huỷ' },
];

export function BookingsPage() {
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [completeBooking, setCompleteBooking] = useState<Booking | null>(null);
  const [resultViews, setResultViews] = useState('');
  const [resultEngagement, setResultEngagement] = useState('');
  const [error, setError] = useState<string | null>(null);

  const pipeline = useQuery({
    queryKey: ['pipeline'],
    queryFn: () => apiGet<Record<string, Booking[]>>('/bookings/pipeline'),
  });

  const kols = useQuery({
    queryKey: ['kols', 'bookings'],
    queryFn: () => apiGet<KolSummary[]>('/kols?limit=100'),
  });

  const campaigns = useQuery({
    queryKey: ['campaigns'],
    queryFn: () => apiGet<Campaign[]>('/campaigns'),
  });

  const kolMap = useMemo(
    () => new Map((kols.data ?? []).map((kol) => [kol.id, kol])),
    [kols.data],
  );
  const campaignMap = useMemo(
    () => new Map((campaigns.data ?? []).map((campaign) => [campaign.id, campaign])),
    [campaigns.data],
  );

  const move = useMutation({
    mutationFn: ({ bookingId, status, result }: { bookingId: string; status: string; result?: unknown }) =>
      apiPatch(`/bookings/${bookingId}`, { status, ...(result as object) }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['pipeline'] });
      void queryClient.invalidateQueries({ queryKey: ['kol'] });
    },
    onError: (err) => setError(err instanceof Error ? err.message : 'Không cập nhật được booking'),
  });

  function onDrop(status: Booking['status'], event: React.DragEvent) {
    event.preventDefault();
    const bookingId = event.dataTransfer.getData('text/booking-id');
    if (!bookingId) return;
    setError(null);
    if (status === 'completed') {
      const booking = Object.values(pipeline.data ?? {})
        .flat()
        .find((item) => item.id === bookingId);
      if (booking) {
        setCompleteBooking(booking);
        setResultViews(booking.result_views ? String(booking.result_views) : '');
        setResultEngagement(booking.result_engagement ? String(booking.result_engagement) : '');
      }
      return;
    }
    move.mutate({ bookingId, status });
  }

  return (
    <div>
      <div className="topbar">
        <div>
          <div className="eyebrow">Pipeline</div>
          <h1 className="page-title" style={{ marginTop: 4 }}>Booking & đối soát</h1>
          <p className="page-sub">
            Kéo thả để chuyển trạng thái. Khi hoàn thành, nhập views và engagement thực tế để lưu
            báo cáo chiến dịch.
          </p>
        </div>
        <div className="topbar-actions">
          <button className="btn btn-primary" onClick={() => setShowCreate(true)}>
            + Thêm booking
          </button>
        </div>
      </div>

      {error ? <ErrorBox message={error} /> : null}
      {pipeline.isLoading ? <Loading rows={5} /> : null}
      {pipeline.isError ? <ErrorBox message={(pipeline.error as Error).message} /> : null}

      {pipeline.data ? (
        <div className="kanban">
          {COLUMNS.map((column) => {
            const items = pipeline.data?.[column.key] ?? [];
            return (
              <div
                key={column.key}
                className="kanban-col"
                onDragOver={(event) => {
                  event.preventDefault();
                  event.currentTarget.classList.add('over');
                }}
                onDragLeave={(event) => event.currentTarget.classList.remove('over')}
                onDrop={(event) => {
                  event.currentTarget.classList.remove('over');
                  onDrop(column.key, event);
                }}
              >
                <div className="kanban-head">
                  <span>{column.label}</span>
                  <Badge>{items.length}</Badge>
                </div>
                {items.map((booking) => {
                  const kol = kolMap.get(booking.kol_id);
                  const campaign = booking.campaign_id ? campaignMap.get(booking.campaign_id) : null;
                  return (
                    <div
                      key={booking.id}
                      className="kanban-card"
                      draggable
                      onDragStart={(event) => {
                        event.dataTransfer.setData('text/booking-id', booking.id);
                      }}
                    >
                      <div className="name">{kol?.nickname ?? booking.kol_id.slice(0, 8)}</div>
                      <div className="meta">{campaign?.name ?? 'Chưa gắn campaign'}</div>
                      <div className="meta">
                        {formatMoney(booking.quoted_price, booking.currency)} ·{' '}
                        {booking.start_date ? formatDate(booking.start_date) : '—'}
                      </div>
                      {booking.status === 'completed' ? (
                        <div className="meta">
                          Kết quả: {booking.result_views ?? '—'} view / {booking.result_engagement ?? '—'} engagement
                        </div>
                      ) : null}
                    </div>
                  );
                })}
                {items.length === 0 ? (
                  <div className="muted small" style={{ padding: 8 }}>
                    Trống
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}

      {pipeline.data && Object.values(pipeline.data).every((items) => items.length === 0) ? (
        <div className="card section">
          <EmptyState title="Chưa có booking" hint="Thêm booking đầu tiên để bắt đầu pipeline." />
        </div>
      ) : null}

      {showCreate ? (
        <CreateBookingModal
          kols={kols.data ?? []}
          campaigns={campaigns.data ?? []}
          onClose={() => setShowCreate(false)}
          onCreated={() => {
            void queryClient.invalidateQueries({ queryKey: ['pipeline'] });
            setShowCreate(false);
          }}
        />
      ) : null}

      {completeBooking ? (
        <Modal title="Hoàn thành booking" onClose={() => setCompleteBooking(null)}>
          <div className="muted small" style={{ marginBottom: 12 }}>
            Nhập kết quả thực tế để lưu lịch sử campaign.
          </div>
          <div className="grid grid-2">
            <div className="field">
              <label>Views thực tế</label>
              <input
                className="input"
                type="number"
                value={resultViews}
                onChange={(event) => setResultViews(event.target.value)}
              />
            </div>
            <div className="field">
              <label>Engagement thực tế</label>
              <input
                className="input"
                type="number"
                value={resultEngagement}
                onChange={(event) => setResultEngagement(event.target.value)}
              />
            </div>
          </div>
          <div className="modal-actions">
            <button className="btn btn-ghost" onClick={() => setCompleteBooking(null)}>
              Huỷ
            </button>
            <button
              className="btn btn-primary"
              disabled={!resultViews || !resultEngagement}
              onClick={() => {
                move.mutate({
                  bookingId: completeBooking.id,
                  status: 'completed',
                  result: {
                    resultViews: Number(resultViews),
                    resultEngagement: Number(resultEngagement),
                  },
                });
                setCompleteBooking(null);
              }}
            >
              Lưu kết quả
            </button>
          </div>
        </Modal>
      ) : null}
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
  campaigns: Campaign[];
  onClose: () => void;
  onCreated: () => void;
}) {
  const [kolId, setKolId] = useState(kols[0]?.id ?? '');
  const [campaignId, setCampaignId] = useState(campaigns[0]?.id ?? '');
  const [price, setPrice] = useState('');
  const [deliverables, setDeliverables] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      apiPost<Booking>('/bookings', {
        kolId,
        campaignId: campaignId || null,
        status: 'prospect',
        quotedPrice: price ? Number(price) : null,
        deliverables: deliverables || null,
        startDate: startDate || null,
        endDate: endDate || null,
      }),
    onSuccess: onCreated,
    onError: (err) => setError(err instanceof Error ? err.message : 'Không tạo được booking'),
  });

  return (
    <Modal title="Thêm booking" onClose={onClose}>
      {error ? <div className="banner banner-error">{error}</div> : null}
      <div className="grid grid-2">
        <div className="field">
          <label>KOL</label>
          <select className="select" value={kolId} onChange={(event) => setKolId(event.target.value)}>
            {kols.map((kol) => (
              <option key={kol.id} value={kol.id}>
                {kol.nickname}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>Campaign</label>
          <select
            className="select"
            value={campaignId}
            onChange={(event) => setCampaignId(event.target.value)}
          >
            <option value="">Không gắn campaign</option>
            {campaigns.map((campaign) => (
              <option key={campaign.id} value={campaign.id}>
                {campaign.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>Giá quote (VND)</label>
          <input
            className="input"
            type="number"
            value={price}
            onChange={(event) => setPrice(event.target.value)}
          />
        </div>
        <div className="field">
          <label>Deliverables</label>
          <input
            className="input"
            placeholder="1 video review 60s"
            value={deliverables}
            onChange={(event) => setDeliverables(event.target.value)}
          />
        </div>
        <div className="field">
          <label>Bắt đầu</label>
          <input
            className="input"
            type="date"
            value={startDate}
            onChange={(event) => setStartDate(event.target.value)}
          />
        </div>
        <div className="field">
          <label>Kết thúc</label>
          <input
            className="input"
            type="date"
            value={endDate}
            onChange={(event) => setEndDate(event.target.value)}
          />
        </div>
      </div>
      <div className="modal-actions">
        <button className="btn btn-ghost" onClick={onClose}>
          Huỷ
        </button>
        <button
          className="btn btn-primary"
          disabled={!kolId || mutation.isPending}
          onClick={() => mutation.mutate()}
        >
          {mutation.isPending ? 'Đang tạo...' : 'Tạo booking'}
        </button>
      </div>
    </Modal>
  );
}
