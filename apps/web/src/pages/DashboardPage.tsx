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
import { apiGet } from '../api/client';
import type { Campaign, DashboardSummary, KolSummary, TopMover, Video } from '../types';
import { ErrorBox, KpiCard } from '../components/ui';
import { estimateCastPrice, viewsPerMillion } from '../utils/analytics';
import {
  formatMoney,
  formatNumber,
  formatPercent,
  timeAgo,
} from '../utils/format';

const TIERS = ['nano', 'micro', 'mid', 'macro', 'mega'];
const NICHES = ['beauty', 'fashion', 'food', 'lifestyle', 'family', 'entertainment', 'education', 'sports', 'tech', 'travel', 'other'];
const CHART_COLORS = ['#4f46e5', '#0ea5e9', '#12b76a', '#f79009', '#f04438', '#7c3aed', '#0891b2', '#65a30d', '#d946ef', '#64748b'];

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
    niche: string | null;
  };
  return (
    <div className="chart-tooltip">
      <strong>{data.nickname}</strong>
      <div className="muted small">@{data.handle ?? '—'} · {data.niche ?? '—'}</div>
      <div>Followers: {formatNumber(data.followers)}</div>
      <div>Median views: {formatNumber(data.medianViews30)}</div>
      <div>ER: {data.erPct.toFixed(2)}%</div>
      <div>Giá ước tính: {formatMoney(data.price)}</div>
    </div>
  );
}

function GrowthTooltip({ active, payload }: any) {
  if (!active || !payload?.length) return null;
  const data = payload[0].payload as {
    nickname: string;
    handle: string | null;
    growthPct: number;
    consistencyPct: number;
    followers: number | null;
  };
  return (
    <div className="chart-tooltip">
      <strong>{data.nickname}</strong>
      <div className="muted small">@{data.handle ?? '—'}</div>
      <div>Growth 30d: {data.growthPct.toFixed(2)}%</div>
      <div>Độ đều: {data.consistencyPct.toFixed(0)}%</div>
      <div>Followers: {formatNumber(data.followers)}</div>
    </div>
  );
}

function BucketBar({
  data,
  color = '#4f46e5',
}: {
  data: Array<{ name: string; count: number }>;
  color?: string;
}) {
  return (
    <div className="chart" style={{ height: 220 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 4, left: -18 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#eef1f6" vertical={false} />
          <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} />
          <YAxis tick={{ fontSize: 10 }} allowDecimals={false} />
          <Tooltip formatter={(value) => [`${value} KOL`, 'Số lượng']} />
          <Bar dataKey="count" radius={[5, 5, 0, 0]}>
            {data.map((_, index) => (
              <Cell key={index} fill={color} opacity={0.55 + (index % 3) * 0.15} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DashboardPage() {
  const [niche, setNiche] = useState('');
  const [tier, setTier] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [minEr, setMinEr] = useState('');
  const [metric, setMetric] = useState<'followers' | 'medianViews' | 'er' | 'growth7d' | 'growth30d' | 'price'>('medianViews');
  const [budgetPerKol, setBudgetPerKol] = useState('10000000');
  const [totalBudget, setTotalBudget] = useState('100000000');

  const summary = useQuery({
    queryKey: ['dashboard', 'summary'],
    queryFn: () => apiGet<DashboardSummary>('/dashboard/summary'),
    refetchInterval: 60_000,
  });

  const kols = useQuery({
    queryKey: ['dashboard', 'kols'],
    queryFn: () => apiGet<KolSummary[]>('/kols?limit=100&sort=followers&order=desc'),
  });

  const movers = useQuery({
    queryKey: ['dashboard', 'movers'],
    queryFn: () => apiGet<TopMover[]>('/dashboard/top-movers?metric=followers&window=7d&limit=6'),
  });

  const videos = useQuery({
    queryKey: ['dashboard', 'videos'],
    queryFn: () => apiGet<Video[]>('/dashboard/new-videos?hours=48&limit=8'),
  });

  const campaigns = useQuery({
    queryKey: ['dashboard', 'campaigns'],
    queryFn: () => apiGet<Campaign[]>('/campaigns?limit=10'),
  });

  const filtered = useMemo(() => {
    const max = Number(maxPrice);
    const minErValue = Number(minEr);
    return (kols.data ?? []).filter((kol) => {
      if (niche && kol.niche !== niche) return false;
      if (tier && kol.tier !== tier) return false;
      const price = estimateCastPrice(kol.medianViews30);
      if (Number.isFinite(max) && max > 0 && price !== null && price > max) return false;
      if (Number.isFinite(minErValue) && minErValue > 0 && (kol.erMedian30 ?? 0) < minErValue) return false;
      return true;
    });
  }, [kols.data, niche, tier, maxPrice, minEr]);

  const withPrice = filtered.map((kol) => ({
    ...kol,
    price: estimateCastPrice(kol.medianViews30),
  }));

  const scatterData = withPrice
    .filter((kol) => (kol.medianViews30 ?? 0) > 0 && kol.erMedian30 !== null)
    .map((kol) => ({
      ...kol,
      erPct: (kol.erMedian30 ?? 0) * 100,
    }));
  const scatterNiches = [...new Set(scatterData.map((kol) => kol.niche ?? 'other'))];
  const growthData = withPrice
    .filter((kol) => kol.growth30d !== null && kol.consistency30 !== null)
    .map((kol) => ({
      ...kol,
      growthPct: (kol.growth30d ?? 0) * 100,
      consistencyPct: (kol.consistency30 ?? 0) * 100,
    }));

  const followerBuckets = [
    { name: '<10K', min: 0, max: 10_000 },
    { name: '10–100K', min: 10_000, max: 100_000 },
    { name: '100–500K', min: 100_000, max: 500_000 },
    { name: '500K–1M', min: 500_000, max: 1_000_000 },
    { name: '1–10M', min: 1_000_000, max: 10_000_000 },
    { name: '10M+', min: 10_000_000, max: Number.POSITIVE_INFINITY },
  ].map((bucket) => ({
    name: bucket.name,
    count: withPrice.filter(
      (kol) => (kol.followers ?? 0) >= bucket.min && (kol.followers ?? 0) < bucket.max,
    ).length,
  }));

  const priceBuckets = [
    { name: '<5M', min: 0, max: 5_000_000 },
    { name: '5–10M', min: 5_000_000, max: 10_000_000 },
    { name: '10–20M', min: 10_000_000, max: 20_000_000 },
    { name: '20–50M', min: 20_000_000, max: 50_000_000 },
    { name: '50M+', min: 50_000_000, max: Number.POSITIVE_INFINITY },
  ].map((bucket) => ({
    name: bucket.name,
    count: withPrice.filter(
      (kol) => (kol.price ?? 0) >= bucket.min && (kol.price ?? 0) < bucket.max,
    ).length,
  }));

  const ranked = useMemo(() => {
    const list = [...withPrice];
    list.sort((a, b) => {
      if (metric === 'price') return (a.price ?? Infinity) - (b.price ?? Infinity);
      if (metric === 'er') return (b.erMedian30 ?? 0) - (a.erMedian30 ?? 0);
      if (metric === 'growth7d') return (b.growth7d ?? 0) - (a.growth7d ?? 0);
      if (metric === 'growth30d') return (b.growth30d ?? 0) - (a.growth30d ?? 0);
      if (metric === 'followers') return (b.followers ?? 0) - (a.followers ?? 0);
      return (b.medianViews30 ?? 0) - (a.medianViews30 ?? 0);
    });
    return list.slice(0, 10);
  }, [withPrice, metric]);

  const budget = Number(budgetPerKol);
  const budgetKols = withPrice
    .filter((kol) => budget > 0 && kol.price !== null && kol.price <= budget)
    .sort((a, b) => (viewsPerMillion(b.medianViews30, b.price) ?? 0) - (viewsPerMillion(a.medianViews30, a.price) ?? 0));
  const budgetReach = budgetKols.reduce((sum, kol) => sum + (kol.medianViews30 ?? 0), 0);
  const budgetEngagement = budgetKols.reduce(
    (sum, kol) => sum + (kol.medianViews30 ?? 0) * (kol.erMedian30 ?? 0),
    0,
  );
  const budgetSpend = budgetKols.reduce((sum, kol) => sum + (kol.price ?? 0), 0);
  const budgetPosts = Number(totalBudget) > 0 && budget > 0 ? Math.floor(Number(totalBudget) / budget) : 0;
  const budgetCpm = budgetReach > 0 ? budgetSpend / (budgetReach / 1000) : null;

  const medianEr = median(withPrice.map((kol) => kol.erMedian30 ?? 0).filter((value) => value > 0));
  const medianPrice = median(withPrice.map((kol) => kol.price ?? 0).filter((value) => value > 0));

  return (
    <div>
      <div className="topbar">
        <div>
          <div className="eyebrow" style={{ color: 'var(--brand)' }}>MARKET EXPLORER</div>
          <h1 className="page-title" style={{ marginTop: 6 }}>Thị trường KOC</h1>
          <p className="page-sub">
            Dữ liệu trực quan để bạn tự đánh giá, lọc và so sánh theo sản phẩm, ngân sách và
            quy mô chiến dịch.
          </p>
        </div>
        <div className="topbar-actions">
          <Link className="btn btn-ghost" to="/discovery">
            Tìm KOC
          </Link>
          <Link className="btn btn-primary" to="/kols">
            Danh sách KOC
          </Link>
        </div>
      </div>

      {summary.isError ? (
        <ErrorBox message={(summary.error as Error).message} onRetry={() => void summary.refetch()} />
      ) : null}

      <div className="grid grid-4">
        <KpiCard
          label="KOL trong bộ lọc"
          value={formatNumber(withPrice.length)}
          hint={`${kols.data?.length ?? 0} KOL tổng cộng`}
        />
        <KpiCard
          label="Follower portfolio"
          value={formatNumber(withPrice.reduce((sum, kol) => sum + (kol.followers ?? 0), 0))}
          hint="Tổng follower của bộ lọc"
        />
        <KpiCard
          label="ER trung vị"
          value={formatPercent(medianEr)}
          hint="Median ER 30 bài"
        />
        <KpiCard
          label="Giá cast trung vị"
          value={formatMoney(medianPrice)}
          hint="Từ median views × CPM 200k/1.000 views"
        />
      </div>

      <div className="card card-pad section">
        <div className="filters" style={{ gridTemplateColumns: '1.2fr 1fr 1fr 1fr' }}>
          <div className="field">
            <label>Ngành hàng</label>
            <select className="select" value={niche} onChange={(event) => setNiche(event.target.value)}>
              <option value="">Tất cả ngành</option>
              {NICHES.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Tier</label>
            <select className="select" value={tier} onChange={(event) => setTier(event.target.value)}>
              <option value="">Tất cả tier</option>
              {TIERS.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Ngân sách tối đa / KOL</label>
            <input
              className="input"
              type="number"
              placeholder="10000000"
              value={maxPrice}
              onChange={(event) => setMaxPrice(event.target.value)}
            />
          </div>
          <div className="field">
            <label>ER tối thiểu</label>
            <input
              className="input"
              type="number"
              step="0.01"
              placeholder="0.03"
              value={minEr}
              onChange={(event) => setMinEr(event.target.value)}
            />
          </div>
        </div>
        <div className="muted small" style={{ marginTop: 8 }}>
          Giá cast là ước tính từ median views, dùng để so sánh tương đối — không phải báo giá.
        </div>
      </div>

      <div className="grid grid-2 section">
        <div className="card chart-card">
          <div className="section-head">
            <div>
              <h2 className="chart-title">Bản đồ hiệu suất</h2>
              <div className="muted small">ER (%) × median views · bong bóng = follower</div>
            </div>
          </div>
          <div className="chart" style={{ height: 340 }}>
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
                <YAxis
                  type="number"
                  dataKey="erPct"
                  name="ER"
                  unit="%"
                  tick={{ fontSize: 10 }}
                  width={42}
                />
                <ZAxis type="number" dataKey="followers" range={[40, 320]} />
                <Tooltip content={<ScatterTooltip />} />
                {scatterNiches.map((item, index) => (
                  <Scatter
                    key={item}
                    name={item}
                    data={scatterData.filter((kol) => (kol.niche ?? 'other') === item)}
                    fill={CHART_COLORS[index % CHART_COLORS.length]}
                    fillOpacity={0.75}
                  />
                ))}
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card chart-card">
          <div className="section-head">
            <div>
              <h2 className="chart-title">Phân bố follower</h2>
              <div className="muted small">Số KOL theo dải follower</div>
            </div>
          </div>
          <BucketBar data={followerBuckets} />
          <div className="section-head" style={{ marginTop: 10 }}>
            <div>
              <h2 className="chart-title">Phân bố giá cast ước tính</h2>
              <div className="muted small">Số KOL theo dải giá</div>
            </div>
          </div>
          <BucketBar data={priceBuckets} color="#0ea5e9" />
        </div>
      </div>

      <div className="card chart-card section">
        <div className="section-head">
          <div>
            <h2 className="chart-title">Tăng trưởng 30 ngày × độ đều</h2>
            <div className="muted small">
              Góc trên phải = tăng nhanh và giữ hiệu suất ổn định; bong bóng = follower.
            </div>
          </div>
        </div>
        <div className="chart" style={{ height: 280 }}>
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 10, right: 12, bottom: 8, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#eef1f6" />
              <XAxis
                type="number"
                dataKey="growthPct"
                name="Growth 30d"
                unit="%"
                tick={{ fontSize: 10 }}
              />
              <YAxis
                type="number"
                dataKey="consistencyPct"
                name="Độ đều"
                unit="%"
                tick={{ fontSize: 10 }}
                width={42}
              />
              <ZAxis type="number" dataKey="followers" range={[40, 300]} />
              <Tooltip content={<GrowthTooltip />} />
              <Scatter data={growthData} fill="#12b76a" fillOpacity={0.7} />
            </ScatterChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid grid-2 section">
        <div className="card">
          <div className="card-pad" style={{ paddingBottom: 0 }}>
            <div className="section-head">
              <div>
                <h2 className="section-title">Xếp hạng theo chỉ số</h2>
                <div className="muted small">Chọn chỉ số bạn quan tâm để xếp hạng.</div>
              </div>
              <select
                className="select"
                style={{ width: 170 }}
                value={metric}
                onChange={(event) => setMetric(event.target.value as typeof metric)}
              >
                <option value="medianViews">Median views</option>
                <option value="er">ER</option>
                <option value="followers">Followers</option>
                <option value="growth7d">Growth 7d</option>
                <option value="growth30d">Growth 30d</option>
                <option value="price">Giá thấp</option>
              </select>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>KOL</th>
                  <th>Followers</th>
                  <th>Median views</th>
                  <th>ER</th>
                  <th>Growth 7d / 30d</th>
                  <th>Giá ước tính</th>
                </tr>
              </thead>
              <tbody>
                {ranked.map((kol) => (
                  <tr key={kol.id}>
                    <td>
                      <Link to={`/kols/${kol.id}`} style={{ fontWeight: 600 }}>
                        {kol.nickname}
                      </Link>
                      <div className="muted small">@{kol.handle ?? '—'} · {kol.niche ?? '—'}</div>
                    </td>
                    <td className="num">{formatNumber(kol.followers)}</td>
                    <td className="num">{formatNumber(kol.medianViews30)}</td>
                    <td className="num">{formatPercent(kol.erMedian30)}</td>
                    <td className="num">
                      <div>{formatPercent(kol.growth7d)}</div>
                      <div className="muted small">{formatPercent(kol.growth30d)}</div>
                    </td>
                    <td className="num">{formatMoney(kol.price)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card card-pad">
          <div className="section-head">
            <div>
              <h2 className="section-title">Mô phỏng ngân sách</h2>
              <div className="muted small">Ước tính số KOL, reach và engagement theo ngân sách.</div>
            </div>
          </div>
          <div className="grid grid-2">
            <div className="field">
              <label>Ngân sách / KOL (VND)</label>
              <input
                className="input"
                type="number"
                value={budgetPerKol}
                onChange={(event) => setBudgetPerKol(event.target.value)}
              />
            </div>
            <div className="field">
              <label>Tổng ngân sách (VND)</label>
              <input
                className="input"
                type="number"
                value={totalBudget}
                onChange={(event) => setTotalBudget(event.target.value)}
              />
            </div>
          </div>
          <div className="scenario-metrics" style={{ marginTop: 14 }}>
            <div>
              <span>KOL phù hợp</span>
              <strong>{budgetKols.length}</strong>
            </div>
            <div>
              <span>Bài có thể book</span>
              <strong>{budgetPosts}</strong>
            </div>
            <div>
              <span>Reach 1 bài/KOL</span>
              <strong>{formatNumber(budgetReach)}</strong>
            </div>
            <div>
              <span>Engagement dự kiến</span>
              <strong>{formatNumber(Math.round(budgetEngagement))}</strong>
            </div>
            <div>
              <span>CPM thực tế</span>
              <strong>{budgetCpm === null ? '—' : formatMoney(Math.round(budgetCpm))}</strong>
            </div>
          </div>
          <div className="muted small" style={{ margin: '10px 0' }}>
            {budgetKols.length > 0
              ? `Với ${formatMoney(budget)}/KOL, có ${budgetKols.length} KOL trong bộ lọc phù hợp.`
              : 'Chưa có KOL nào phù hợp ngân sách này.'}
          </div>
          <div className="table-wrap" style={{ maxHeight: 240, overflow: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <th>KOL</th>
                  <th>Median views</th>
                  <th>Giá</th>
                  <th>Views/1Mđ</th>
                </tr>
              </thead>
              <tbody>
                {budgetKols.slice(0, 8).map((kol) => (
                  <tr key={kol.id}>
                    <td>
                      <Link to={`/kols/${kol.id}`}>{kol.nickname}</Link>
                    </td>
                    <td className="num">{formatNumber(kol.medianViews30)}</td>
                    <td className="num">{formatMoney(kol.price)}</td>
                    <td className="num">{formatNumber(viewsPerMillion(kol.medianViews30, kol.price))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="grid grid-2 section">
        <div className="card">
          <div className="card-pad" style={{ paddingBottom: 0 }}>
            <div className="section-head">
              <div>
                <h2 className="section-title">Top tăng follower 7 ngày</h2>
                <div className="muted small">Dữ liệu tham khảo, không phải khuyến nghị.</div>
              </div>
              <Link className="small muted" to="/compare">So sánh →</Link>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>KOL</th><th>Follower</th><th>Growth</th></tr>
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

        <div className="card">
          <div className="card-pad" style={{ paddingBottom: 0 }}>
            <div className="section-head">
              <div>
                <h2 className="section-title">Bài mới 48 giờ</h2>
                <div className="muted small">Tín hiệu nội dung mới để đối chiếu.</div>
              </div>
              <span className="muted small">{videos.data?.length ?? 0} bài</span>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>KOL</th><th>Caption</th><th>View</th><th>ER</th><th>Đăng</th></tr>
              </thead>
              <tbody>
                {(videos.data ?? []).map((video) => (
                  <tr key={video.id}>
                    <td style={{ fontWeight: 600 }}>{video.kolNickname ?? '—'}</td>
                    <td style={{ maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {video.description ?? '—'}
                    </td>
                    <td className="num">{formatNumber(video.views)}</td>
                    <td className="num">{formatPercent(video.er)}</td>
                    <td className="muted small">{timeAgo(video.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="data-health section">
        <div>
          <strong>Data health</strong>
          <span className="muted small">
            Sync gần nhất {timeAgo(summary.data?.lastSyncAt ?? null)} · {summary.data?.openAlerts ?? 0} cảnh báo
          </span>
        </div>
        <Link className="btn btn-sm btn-ghost" to="/settings">Kiểm tra sync</Link>
      </div>
    </div>
  );
}
