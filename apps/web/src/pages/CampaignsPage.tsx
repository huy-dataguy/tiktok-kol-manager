import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost } from '../api/client';
import type { Booking, Campaign } from '../types';
import { Badge, EmptyState, ErrorBox, Loading, Modal } from '../components/ui';
import { formatDate, formatMoney, formatMoneyShort, formatNumber, statusLabel } from '../utils/format';

export function CampaignsPage() {
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);

  const campaigns = useQuery({
    queryKey: ['campaigns'],
    queryFn: () => apiGet<Campaign[]>('/campaigns'),
  });

  const pipeline = useQuery({
    queryKey: ['campaigns', 'pipeline'],
    queryFn: () => apiGet<Record<string, Booking[]>>('/bookings/pipeline'),
  });

  const stats = useMemo(() => {
    const map = new Map<string, { bookings: number; completed: number; views: number; value: number }>();
    for (const booking of Object.values(pipeline.data ?? {}).flat()) {
      if (!booking.campaign_id) continue;
      const current = map.get(booking.campaign_id) ?? { bookings: 0, completed: 0, views: 0, value: 0 };
      current.bookings += 1;
      if (booking.status === 'completed') {
        current.completed += 1;
        current.views += Number(booking.result_views ?? 0);
      }
      current.value += Number(booking.quoted_price ?? 0);
      map.set(booking.campaign_id, current);
    }
    return map;
  }, [pipeline.data]);

  const totals = useMemo(() => {
    const all = [...stats.values()];
    return {
      bookings: all.reduce((sum, item) => sum + item.bookings, 0),
      completed: all.reduce((sum, item) => sum + item.completed, 0),
      views: all.reduce((sum, item) => sum + item.views, 0),
      value: all.reduce((sum, item) => sum + item.value, 0),
    };
  }, [stats]);

  return (
    <div>
      <div className="topbar">
        <div>
          <div className="eyebrow">Kế hoạch</div>
          <h1 className="page-title" style={{ marginTop: 4 }}>Chiến dịch & ngân sách</h1>
          <p className="page-sub">
            Gắn KOC, booking và kết quả về cùng một chiến dịch để biết ngân sách nào đang sinh
            hiệu quả.
          </p>
        </div>
        <div className="topbar-actions">
          <button className="btn btn-primary" onClick={() => setShowCreate(true)}>
            + Tạo campaign
          </button>
        </div>
      </div>

      <div className="guide-banner" style={{ marginBottom: 16 }}>
        <strong>{campaigns.data?.length ?? 0} campaign</strong> · {totals.bookings} booking ·{' '}
        {totals.completed} hoàn thành · {formatNumber(totals.views)} views ghi nhận · giá trị
        booking {formatMoney(totals.value)}
      </div>

      {campaigns.isLoading ? <Loading rows={5} /> : null}
      {campaigns.isError ? <ErrorBox message={(campaigns.error as Error).message} /> : null}

      {campaigns.data ? (
        campaigns.data.length === 0 ? (
          <div className="card">
            <EmptyState title="Chưa có campaign" hint="Tạo campaign đầu tiên để gắn booking." />
          </div>
        ) : (
          <div className="card table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Chiến dịch</th>
                  <th>Ngân sách</th>
                  <th>Booking</th>
                  <th>Views</th>
                  <th>CPM</th>
                  <th>Thời gian</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {campaigns.data.map((campaign) => {
                  const item = stats.get(campaign.id) ?? {
                    bookings: 0,
                    completed: 0,
                    views: 0,
                    value: 0,
                  };
                  const cpm = item.views > 0 ? (item.value / item.views) * 1000 : null;
                  return (
                    <tr key={campaign.id}>
                      <td>
                        <div style={{ fontWeight: 700 }}>{campaign.name}</div>
                        <div className="muted small">
                          {campaign.product ?? '—'} · {campaign.objective ?? '—'}
                        </div>
                      </td>
                      <td className="num">{formatMoneyShort(Number(campaign.budget ?? 0))}</td>
                      <td className="num">
                        {item.bookings}
                        <div className="muted small">{item.completed} hoàn thành</div>
                      </td>
                      <td className="num">{formatNumber(item.views)}</td>
                      <td className="num">{cpm === null ? '—' : formatMoneyShort(cpm)}</td>
                      <td className="small">
                        {formatDate(campaign.start_date).slice(0, 5)} →{' '}
                        {formatDate(campaign.end_date).slice(0, 5)}
                      </td>
                      <td>
                        <Badge tone={campaign.status === 'active' ? 'green' : 'default'}>
                          {statusLabel(campaign.status)}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      ) : null}

      {showCreate ? (
        <CreateCampaignModal
          onClose={() => setShowCreate(false)}
          onCreated={() => {
            void queryClient.invalidateQueries({ queryKey: ['campaigns'] });
            setShowCreate(false);
          }}
        />
      ) : null}
    </div>
  );
}

function CreateCampaignModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}) {
  const [name, setName] = useState('');
  const [product, setProduct] = useState('');
  const [objective, setObjective] = useState('');
  const [budget, setBudget] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      apiPost<Campaign>('/campaigns', {
        name,
        product: product || null,
        objective: objective || null,
        budget: budget ? Number(budget) : null,
        startDate: startDate || null,
        endDate: endDate || null,
      }),
    onSuccess: onCreated,
    onError: (err) => setError(err instanceof Error ? err.message : 'Không tạo được campaign'),
  });

  return (
    <Modal title="Tạo campaign" onClose={onClose}>
      {error ? <div className="banner banner-error">{error}</div> : null}
      <div className="grid grid-2">
        <div className="field">
          <label>Tên campaign</label>
          <input className="input" value={name} onChange={(event) => setName(event.target.value)} />
        </div>
        <div className="field">
          <label>Sản phẩm</label>
          <input className="input" value={product} onChange={(event) => setProduct(event.target.value)} />
        </div>
        <div className="field">
          <label>Mục tiêu</label>
          <input
            className="input"
            placeholder="awareness, conversion..."
            value={objective}
            onChange={(event) => setObjective(event.target.value)}
          />
        </div>
        <div className="field">
          <label>Ngân sách (VND)</label>
          <input
            className="input"
            type="number"
            value={budget}
            onChange={(event) => setBudget(event.target.value)}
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
          disabled={!name || mutation.isPending}
          onClick={() => mutation.mutate()}
        >
          {mutation.isPending ? 'Đang tạo...' : 'Tạo campaign'}
        </button>
      </div>
    </Modal>
  );
}
