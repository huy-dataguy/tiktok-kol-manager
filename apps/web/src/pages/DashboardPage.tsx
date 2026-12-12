import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { apiGet, apiGetPage } from '../api/client';
import type { Alert, Booking, Campaign, DashboardSummary, KolSummary, TopMover } from '../types';
import { Badge, ErrorBox, KpiCard, Loading } from '../components/ui';
import { ShortlistButton } from '../components/ShortlistButton';
import { useBrand } from '../brand/BrandProvider';
import { estimateCastPrice } from '../utils/analytics';
import {
  formatMoney,
  formatMoneyShort,
  formatNumber,
  formatPercent,
} from '../utils/format';

const CHART_COLORS = ['#6d5efc', '#22d3ee', '#12b76a', '#f79009', '#f04438'];
const SIGNAL_TYPE_LABELS: Record<string, string> = {
  follower_drop: 'Follower giảm',
  er_drop: 'Engagement giảm',
  no_new_video: 'Không đăng bài',
  breakout: 'Video breakout',
  growth_up: 'Tăng trưởng',
  data_error: 'Lỗi dữ liệu',
};

const TIER_LABELS: Record<string, string> = {
  nano: 'Nano',
  micro: 'Micro',
  mid: 'Mid',
  macro: 'Macro',
  mega: 'Mega',
};

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function ScatterTooltip({ active, payload }: any) {
  if (!active || !payload?.length) return null;
  const data = payload[0].payload as {
    nickname: string;
    handle: string | null;
    followers: number | null;
    medianViews30: number | null;
    erPct: number;
    price: number | null;
  };
  return (
    <div className="chart-tooltip">
      <strong>{data.nickname}</strong>
      <div className="muted small">@{data.handle ?? '—'}</div>
      <div>Followers: {formatNumber(data.followers)}</div>
      <div>Median views: {formatNumber(data.medianViews30)}</div>
      <div>ER: {data.erPct.toFixed(2)}%</div>
      <div>Giá ước tính: {formatMoney(data.price)}</div>
    </div>
  );
}

export function DashboardPage() {
  const { brand } = useBrand();
  const [budgetInput, setBudgetInput] = useState('');
  const [tier, setTier] = useState('');

  const summary = useQuery({
    queryKey: ['dashboard', 'summary'],
    queryFn: () => apiGet<DashboardSummary>('/dashboard/summary'),
    refetchInterval: 60_000,
  });

  const kols = useQuery({
    queryKey: ['dashboard', 'kols'],
    queryFn: () => apiGet<KolSummary[]>('/kols?limit=100&sort=score&order=desc'),
  });

  const shortlist = useQuery({
    queryKey: ['dashboard', 'shortlist'],
    queryFn: () => apiGetPage<KolSummary[]>('/kols?shortlisted=true&limit=100'),
  });

  const campaigns = useQuery({
    queryKey: ['dashboard', 'campaigns'],
    queryFn: () => apiGet<Campaign[]>('/campaigns'),
  });

  const pipeline = useQuery({
    queryKey: ['dashboard', 'pipeline'],
    queryFn: () => apiGet<Record<string, Booking[]>>('/bookings/pipeline'),
  });

  const movers = useQuery({
    queryKey: ['dashboard', 'movers'],
    queryFn: () => apiGet<TopMover[]>('/dashboard/top-movers?metric=followers&window=7d&limit=5'),
  });

  const alerts = useQuery({
    queryKey: ['dashboard', 'alerts'],
    queryFn: () => apiGet<Alert[]>('/alerts?limit=50'),
  });

  const list = kols.data ?? [];
  const shortlistedIds = useMemo(
    () => new Set((shortlist.data?.data ?? []).map((kol) => kol.id)),
    [shortlist.data],
  );

  const priceOf = (kol: KolSummary) => estimateCastPrice(kol.medianViews30, null, brand.cpm);

  const recommended = useMemo(() => {
    const cap = brand.monthlyBudget ? brand.monthlyBudget / 3 : null;
    return list
      .filter((kol) => !shortlistedIds.has(kol.id))
      .filter((kol) => (cap === null ? true : (priceOf(kol) ?? Infinity) <= cap))
      .slice(0, 6);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, shortlistedIds, brand.cpm, brand.monthlyBudget]);

  const bookings = useMemo(() => Object.values(pipeline.data ?? {}).flat(), [pipeline.data]);
  const inProgress = bookings.filter((booking) =>
    ['prospect', 'contacted', 'negotiating', 'booked'].includes(booking.status),
  );
  const completed = bookings.filter((booking) => booking.status === 'completed');
  const deliveredViews = completed.reduce((sum, booking) => sum + Number(booking.result_views ?? 0), 0);
  const deliveredSpend = completed.reduce((sum, booking) => sum + Number(booking.quoted_price ?? 0), 0);
  const deliveredCpm = deliveredViews > 0 ? (deliveredSpend / deliveredViews) * 1000 : null;

  const activeCampaigns = (campaigns.data ?? []).filter((campaign) => campaign.status === 'active');
  const activeBudget = activeCampaigns.reduce((sum, campaign) => sum + Number(campaign.budget ?? 0), 0);

  const avgEr = median(list.map((kol) => kol.erMedian30 ?? 0).filter((value) => value > 0));
  const medianPrice = median(list.map((kol) => priceOf(kol) ?? 0).filter((value) => value > 0));

  const chartKols = list.filter(
    (kol) => (kol.medianViews30 ?? 0) > 0 && kol.erMedian30 !== null && (!tier || kol.tier === tier),
  );
  const scatterData = chartKols.map((kol) => ({
    ...kol,
    erPct: (kol.erMedian30 ?? 0) * 100,
  }));

  const tierBuckets = ['nano', 'micro', 'mid', 'macro', 'mega'].map((key) => ({
    name: TIER_LABELS[key],
    count: list.filter((kol) => kol.tier === key).length,
  }));

  const budget = Number(budgetInput) || brand.monthlyBudget || 300_000_000;
  const affordable = list
    .filter((kol) => (priceOf(kol) ?? Infinity) <= budget)
    .sort((a, b) => (b.medianViews30 ?? 0) - (a.medianViews30 ?? 0));
  const budgetReach = affordable.reduce((sum, kol) => sum + (kol.medianViews30 ?? 0), 0);
  const budgetEngagement = affordable.reduce(
    (sum, kol) => sum + (kol.medianViews30 ?? 0) * (kol.erMedian30 ?? 0),
    0,
  );
  const budgetSpend = affordable.reduce((sum, kol) => sum + (priceOf(kol) ?? 0), 0);
  const budgetCpm = budgetReach > 0 ? (budgetSpend / budgetReach) * 1000 : null;

  const openSignals = (alerts.data ?? []).filter((alert) => alert.status === 'open').slice(0, 4);

  return (
    <div>
      <div className="topbar">
        <div>
          <div className="eyebrow">Trung tâm điều hành · {brand.name}</div>
          <h1 className="page-title" style={{ marginTop: 4 }}>Hôm nay bạn cần chọn ai?</h1>
          <p className="page-sub">
            Tổng hợp danh mục KOC beauty, chiến dịch đang chạy và tín hiệu mới để team brand
            ra quyết định nhanh.
          </p>
        </div>
        <div className="topbar-actions">
          <Link className="btn btn-ghost" to="/campaigns">Quản lý chiến dịch</Link>
          <Link className="btn btn-primary" to="/discovery">Khám phá KOC →</Link>
        </div>
      </div>

      {summary.isError ? (
        <ErrorBox message={(summary.error as Error).message} onRetry={() => void summary.refetch()} />
      ) : null}

      <div className="grid grid-4">
        <KpiCard
          label="KOC trong danh mục"
          value={formatNumber(summary.data?.totalKols ?? list.length)}
          hint={`${shortlist.data?.meta.total ?? 0} KOC trong shortlist`}
        />
        <KpiCard
          label="Booking đang xử lý"
          value={inProgress.length}
          hint={`${completed.length} booking đã hoàn thành`}
        />
        <KpiCard
          label="Ngân sách đang chạy"
          value={formatMoneyShort(activeBudget)}
          hint={`${activeCampaigns.length} chiến dịch active`}
        />
        <KpiCard
          label="Views đã giao"
          value={formatNumber(deliveredViews)}
          hint={deliveredCpm === null ? 'Chưa có kết quả' : `CPM thực tế ${formatMoney(Math.round(deliveredCpm))}`}
        />
      </div>

      <div className="dashboard-split section">
        <div className="card card-pad">
          <div className="section-head">
            <div>
              <h2 className="section-title">Gợi ý cho {brand.name}</h2>
              <div className="muted small">
                KOC beauty có score cao, trong tầm ngân sách {brand.monthlyBudget ? formatMoneyShort(brand.monthlyBudget / 3) : 'linh hoạt'}/KOC.
                Bấm ☆ để đưa vào shortlist.
              </div>
            </div>
            <Link className="small muted" to="/discovery">Xem tất cả →</Link>
          </div>

          {kols.isLoading ? <Loading rows={4} /> : null}
          <div className="rec-grid">
            {recommended.map((kol) => {
              const price = priceOf(kol);
              return (
                <div className="rec-card" key={kol.id}>
                  <div className="rec-head">
                    <Link to={`/kols/${kol.id}`} className="rec-avatar">
                      {kol.avatarUrl ? (
                        <img src={kol.avatarUrl} alt={kol.nickname} />
                      ) : (
                        <span>{kol.nickname.slice(0, 1).toUpperCase()}</span>
                      )}
                    </Link>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <Link to={`/kols/${kol.id}`} className="rec-name">{kol.nickname}</Link>
                      <div className="muted small">@{kol.handle ?? '—'} · {TIER_LABELS[kol.tier ?? ''] ?? 'KOC'}</div>
                    </div>
                    <Badge tone="brand">{kol.score === null ? '—' : kol.score.toFixed(0)}</Badge>
                  </div>
                  <div className="rec-stats">
                    <div><span>Followers</span><strong>{formatNumber(kol.followers)}</strong></div>
                    <div><span>Median views</span><strong>{formatNumber(kol.medianViews30)}</strong></div>
                    <div><span>ER 30d</span><strong>{formatPercent(kol.erMedian30)}</strong></div>
                    <div><span>Giá ước tính</span><strong>{formatMoney(price)}</strong></div>
                  </div>
                  <div className="rec-actions">
                    <ShortlistButton kol={kol} label />
                    <Link className="btn btn-sm btn-ghost" to={`/kols/${kol.id}`}>Xem hồ sơ</Link>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="dashboard-side">
          <div className="card card-pad">
            <div className="section-head">
              <div>
                <h2 className="section-title">Shortlist của bạn</h2>
                <div className="muted small">{shortlist.data?.meta.total ?? 0} KOC đang cân nhắc</div>
              </div>
              <Link className="small muted" to="/shortlist">Mở →</Link>
            </div>
            {(shortlist.data?.data ?? []).slice(0, 5).map((kol) => (
              <div className="mini-row" key={kol.id}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <Link to={`/kols/${kol.id}`} style={{ fontWeight: 600 }}>{kol.nickname}</Link>
                  <div className="muted small">@{kol.handle ?? '—'}</div>
                </div>
                <div className="mini-metric">
                  <span>{formatNumber(kol.followers)} fl</span>
                  <strong>{formatMoney(priceOf(kol))}</strong>
                </div>
              </div>
            ))}
            {(shortlist.data?.data ?? []).length === 0 ? (
              <div className="muted small">Chưa có KOC nào. Thêm từ gợi ý bên trái.</div>
            ) : null}
          </div>

          <div className="card card-pad">
            <div className="section-head">
              <div>
                <h2 className="section-title">Chiến dịch đang chạy</h2>
                <div className="muted small">Ngân sách và tiến độ booking</div>
              </div>
              <Link className="small muted" to="/campaigns">Tất cả →</Link>
            </div>
            {activeCampaigns.slice(0, 3).map((campaign) => {
              const related = bookings.filter((booking) => booking.campaign_id === campaign.id);
              const done = related.filter((booking) => booking.status === 'completed').length;
              return (
                <div className="campaign-row" key={campaign.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                    <strong style={{ fontSize: 13 }}>{campaign.name}</strong>
                    <span className="muted small">{formatMoneyShort(Number(campaign.budget ?? 0))}</span>
                  </div>
                  <div className="campaign-progress">
                    <div style={{ width: `${Math.min(100, related.length === 0 ? 0 : (done / related.length) * 100)}%` }} />
                  </div>
                  <div className="muted small">{done}/{related.length} booking hoàn thành</div>
                </div>
              );
            })}
            {activeCampaigns.length === 0 ? (
              <div className="muted small">Chưa có chiến dịch active.</div>
            ) : null}
          </div>
        </div>
      </div>

      <div className="card card-pad section">
        <div className="section-head">
          <div>
            <h2 className="section-title">Toàn cảnh thị trường beauty</h2>
            <div className="muted small">
              ER × median views · {scatterData.length} KOC · trung vị ER {formatPercent(avgEr)} · giá
              cast trung vị {formatMoney(medianPrice)}
            </div>
          </div>
          <select className="select" style={{ width: 150 }} value={tier} onChange={(event) => setTier(event.target.value)}>
            <option value="">Tất cả tier</option>
            {['nano', 'micro', 'mid', 'macro', 'mega'].map((item) => (
              <option key={item} value={item}>{TIER_LABELS[item]}</option>
            ))}
          </select>
        </div>
        <div className="market-grid">
          <div className="chart" style={{ height: 300 }}>
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 10, right: 12, bottom: 8, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#eef1f6" />
                <XAxis
                  type="number"
                  dataKey="medianViews30"
                  name="Median views"
                  scale="log"
                  domain={[100, 'auto']}
                  tick={{ fontSize: 10 }}
                  tickFormatter={(value) => formatNumber(Number(value))}
                />
                <YAxis type="number" dataKey="erPct" name="ER" unit="%" tick={{ fontSize: 10 }} width={42} />
                <ZAxis type="number" dataKey="followers" range={[40, 300]} />
                <Tooltip content={<ScatterTooltip />} />
                <Scatter data={scatterData} fill="#6d5efc" fillOpacity={0.65} />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
          <div>
            <div className="chart-title" style={{ marginBottom: 6 }}>Phân bố theo tier</div>
            <div className="chart" style={{ height: 190 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={tierBuckets} margin={{ top: 8, right: 8, bottom: 4, left: -20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eef1f6" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} allowDecimals={false} />
                  <Tooltip formatter={(value) => [`${value} KOC`, 'Số lượng']} />
                  <Bar dataKey="count" radius={[5, 5, 0, 0]}>
                    {tierBuckets.map((_, index) => (
                      <Cell key={index} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="budget-sim">
              <label className="muted small">Mô phỏng ngân sách / KOC</label>
              <input
                className="input"
                type="number"
                placeholder={String(brand.monthlyBudget ?? 300_000_000)}
                value={budgetInput}
                onChange={(event) => setBudgetInput(event.target.value)}
              />
              <div className="budget-sim-row">
                <span>{affordable.length} KOC phù hợp</span>
                <span>{formatNumber(budgetReach)} reach</span>
                <span>{formatNumber(Math.round(budgetEngagement))} engage</span>
                <span>{budgetCpm === null ? '—' : `${formatMoney(Math.round(budgetCpm))} CPM`}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-2 section">
        <div className="card">
          <div className="card-pad" style={{ paddingBottom: 0 }}>
            <div className="section-head">
              <div>
                <h2 className="section-title">KOC đang lên</h2>
                <div className="muted small">Follower tăng nhanh nhất 7 ngày qua</div>
              </div>
              <Link className="small muted" to="/kols">Danh sách →</Link>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>KOC</th><th>Followers</th><th>Growth 7d</th></tr>
              </thead>
              <tbody>
                {(movers.data ?? []).map((mover) => (
                  <tr key={mover.kolId}>
                    <td>
                      <Link to={`/kols/${mover.kolId}`} style={{ fontWeight: 600 }}>{mover.nickname}</Link>
                      <div className="muted small">@{mover.handle ?? '—'}</div>
                    </td>
                    <td className="num">{formatNumber(mover.value)}</td>
                    <td className={mover.delta && mover.delta > 0 ? 'growth-up' : 'growth-down'}>
                      {mover.delta === null ? '—' : formatPercent(mover.delta)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card card-pad">
          <div className="section-head">
            <div>
              <h2 className="section-title">Tín hiệu cần chú ý</h2>
              <div className="muted small">Biến động của KOC trong danh mục</div>
            </div>
            <Link className="small muted" to="/alerts">Tất cả →</Link>
          </div>
          {openSignals.length === 0 ? (
            <div className="muted small">Không có tín hiệu mở. Danh mục đang ổn định.</div>
          ) : (
            <div className="signal-list">
              {openSignals.map((alert) => (
                <div className="signal-row" key={alert.id}>
                  <span className={`signal-dot ${alert.severity}`} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{alert.message}</div>
                    <div className="muted small">{SIGNAL_TYPE_LABELS[alert.type] ?? alert.type}</div>
                  </div>
                  {alert.kol_id ? <Link className="small" to={`/kols/${alert.kol_id}`}>Xem →</Link> : null}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
