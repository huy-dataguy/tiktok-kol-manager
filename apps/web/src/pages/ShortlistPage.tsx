import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiGetPage, apiPatch } from '../api/client';
import type { Campaign, KolSummary } from '../types';
import { Avatar, Badge, EmptyState, ErrorBox, Loading } from '../components/ui';
import { useBrand } from '../brand/BrandProvider';
import { estimateCastPrice } from '../utils/analytics';
import { formatMoney, formatMoneyShort, formatNumber, formatPercent, formatDate } from '../utils/format';

export function ShortlistPage() {
  const { brand } = useBrand();
  const queryClient = useQueryClient();
  const [sort, setSort] = useState<'score' | 'price' | 'er' | 'followers'>('score');

  const shortlist = useQuery({
    queryKey: ['shortlist'],
    queryFn: () => apiGetPage<KolSummary[]>('/kols?shortlisted=true&limit=100&sort=score&order=desc'),
  });

  const campaigns = useQuery({
    queryKey: ['campaigns', 'shortlist'],
    queryFn: () => apiGet<Campaign[]>('/campaigns'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => apiPatch(`/kols/${id}`, { shortlisted: false }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['shortlist'] });
      void queryClient.invalidateQueries({ queryKey: ['kols'] });
      void queryClient.invalidateQueries({ queryKey: ['shortlist-count'] });
    },
  });

  const items = useMemo(() => {
    const list = [...(shortlist.data?.data ?? [])];
    list.sort((a, b) => {
      if (sort === 'price') {
        return (
          (estimateCastPrice(a.medianViews30, null, brand.cpm) ?? Infinity) -
          (estimateCastPrice(b.medianViews30, null, brand.cpm) ?? Infinity)
        );
      }
      if (sort === 'er') return (b.erMedian30 ?? 0) - (a.erMedian30 ?? 0);
      if (sort === 'followers') return (b.followers ?? 0) - (a.followers ?? 0);
      return (b.score ?? 0) - (a.score ?? 0);
    });
    return list;
  }, [shortlist.data, sort, brand.cpm]);

  const totals = useMemo(() => {
    const prices = items.map((kol) => estimateCastPrice(kol.medianViews30, null, brand.cpm) ?? 0);
    const reach = items.reduce((sum, kol) => sum + (kol.medianViews30 ?? 0), 0);
    const engagement = items.reduce(
      (sum, kol) => sum + (kol.medianViews30 ?? 0) * (kol.erMedian30 ?? 0),
      0,
    );
    return {
      cost: prices.reduce((sum, value) => sum + value, 0),
      reach,
      engagement,
      avgEr:
        items.filter((kol) => kol.erMedian30 !== null).reduce((sum, kol) => sum + (kol.erMedian30 ?? 0), 0) /
        Math.max(1, items.filter((kol) => kol.erMedian30 !== null).length),
    };
  }, [items, brand.cpm]);

  const activeCampaigns = (campaigns.data ?? []).filter((campaign) => campaign.status === 'active');

  return (
    <div>
      <div className="topbar">
        <div>
          <div className="eyebrow">Danh sách của {brand.name}</div>
          <h1 className="page-title" style={{ marginTop: 4 }}>Shortlist KOC</h1>
          <p className="page-sub">
            Những KOC bạn đang cân nhắc. Ước tính ngân sách một lượt book và so sánh trước khi
            chốt với team.
          </p>
        </div>
        <div className="topbar-actions">
          <select
            className="select"
            style={{ width: 170 }}
            value={sort}
            onChange={(event) => setSort(event.target.value as typeof sort)}
          >
            <option value="score">Ưu tiên phù hợp</option>
            <option value="er">ER cao nhất</option>
            <option value="followers">Follower lớn nhất</option>
            <option value="price">Giá thấp nhất</option>
          </select>
          <Link className="btn btn-ghost" to="/discovery">+ Thêm KOC</Link>
          <Link className="btn btn-primary" to="/bookings">Tạo booking</Link>
        </div>
      </div>

      <div className="grid grid-4">
        <div className="card card-pad">
          <div className="kpi-label">KOC trong shortlist</div>
          <div className="kpi-value">{items.length}</div>
          <div className="kpi-delta">Sẵn sàng để liên hệ</div>
        </div>
        <div className="card card-pad">
          <div className="kpi-label">Ngân sách 1 lượt book</div>
          <div className="kpi-value">{formatMoneyShort(totals.cost)}</div>
          <div className="kpi-delta">1 video/KOC theo CPM hiện tại</div>
        </div>
        <div className="card card-pad">
          <div className="kpi-label">Reach dự kiến</div>
          <div className="kpi-value">{formatNumber(totals.reach)}</div>
          <div className="kpi-delta">Tổng median views 30 ngày</div>
        </div>
        <div className="card card-pad">
          <div className="kpi-label">ER trung bình</div>
          <div className="kpi-value">{formatPercent(totals.avgEr)}</div>
          <div className="kpi-delta">Engagement dự kiến {formatNumber(Math.round(totals.engagement))}</div>
        </div>
      </div>

      {activeCampaigns.length > 0 ? (
        <div className="card card-pad section shortlist-campaigns">
          <div className="section-head">
            <div>
              <h2 className="section-title">Gắn vào chiến dịch đang chạy</h2>
              <div className="muted small">Chọn campaign rồi thêm KOC từ trang chiến dịch hoặc booking.</div>
            </div>
            <Link className="small muted" to="/campaigns">Xem chiến dịch →</Link>
          </div>
          <div className="chip-row">
            {activeCampaigns.map((campaign) => (
              <div className="campaign-chip" key={campaign.id}>
                <span>{campaign.name}</span>
                <small>{formatMoney(campaign.budget, campaign.currency)} · đến {formatDate(campaign.end_date)}</small>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {shortlist.isLoading ? <Loading rows={6} /> : null}
      {shortlist.isError ? (
        <ErrorBox message={(shortlist.error as Error).message} onRetry={() => void shortlist.refetch()} />
      ) : null}

      {shortlist.data && items.length === 0 ? (
        <div className="card">
          <EmptyState
            title="Shortlist đang trống"
            hint="Khám phá KOC beauty và bấm ☆ để thêm vào danh sách cân nhắc."
          />
          <div style={{ padding: '0 20px 20px' }}>
            <Link className="btn btn-primary" to="/discovery">Khám phá KOC →</Link>
          </div>
        </div>
      ) : null}

      <div className="shortlist-grid">
        {items.map((kol) => {
          const price = estimateCastPrice(kol.medianViews30, null, brand.cpm);
          return (
            <div className="card shortlist-card" key={kol.id}>
              <div className="shortlist-head">
                <Avatar src={kol.avatarUrl} name={kol.nickname} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <Link to={`/kols/${kol.id}`} className="shortlist-name">{kol.nickname}</Link>
                  <div className="muted small">@{kol.handle ?? '—'} · {kol.niche ?? 'beauty'}</div>
                </div>
                <Badge tone="brand">Score {kol.score === null ? '—' : kol.score.toFixed(0)}</Badge>
              </div>
              <div className="shortlist-stats">
                <div><span>Followers</span><strong>{formatNumber(kol.followers)}</strong></div>
                <div><span>Median views</span><strong>{formatNumber(kol.medianViews30)}</strong></div>
                <div><span>ER 30d</span><strong>{formatPercent(kol.erMedian30)}</strong></div>
                <div><span>Giá ước tính</span><strong>{formatMoney(price)}</strong></div>
              </div>
              <div className="shortlist-actions">
                <Link className="btn btn-sm btn-ghost" to={`/compare?ids=${kol.id}`}>So sánh</Link>
                <Link className="btn btn-sm btn-ghost" to={`/kols/${kol.id}`}>Hồ sơ</Link>
                <button
                  className="btn btn-sm btn-ghost shortlist-remove"
                  disabled={remove.isPending}
                  onClick={() => remove.mutate(kol.id)}
                >
                  Bỏ khỏi shortlist
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
