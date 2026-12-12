import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiGet, apiPatch } from '../api/client';
import type {
  Booking,
  KolAnalytics,
  KolDetail,
  KolInsights,
  KolMetricPoint,
  KolSummary,
  Video,
} from '../types';
import { Avatar, Badge, ErrorBox, Loading } from '../components/ui';
import { budgetScenario, estimateCastPrice, percentile } from '../utils/analytics';
import { useBrand } from '../brand/BrandProvider';
import {
  dataMaturity,
  formatDate,
  formatMoney,
  formatNumber,
  formatPercent,
  statusLabel,
  timeAgo,
} from '../utils/format';

function metricValue(value: number | null | undefined, formatter = formatNumber) {
  return value === null || value === undefined ? '—' : formatter(value);
}

export function KolDetailPage() {
  const { brand } = useBrand();
  const { id = '' } = useParams();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'overview' | 'analytics' | 'insights' | 'videos' | 'booking'>(
    'overview',
  );
  const [budgetPerPost, setBudgetPerPost] = useState('');
  const [totalBudget, setTotalBudget] = useState('100000000');

  const detail = useQuery({
    queryKey: ['kol', id],
    queryFn: () => apiGet<KolDetail>(`/kols/${id}`),
    enabled: Boolean(id),
  });

  const metrics = useQuery({
    queryKey: ['kol', id, 'metrics'],
    queryFn: () => apiGet<KolMetricPoint[]>(`/kols/${id}/metrics`),
    enabled: Boolean(id),
  });

  const videos = useQuery({
    queryKey: ['kol', id, 'videos'],
    queryFn: () => apiGet<Video[]>(`/kols/${id}/videos?limit=50`),
    enabled: Boolean(id),
  });

  const insights = useQuery({
    queryKey: ['kol', id, 'insights'],
    queryFn: () => apiGet<KolInsights>(`/kols/${id}/insights`),
    enabled: Boolean(id) && tab === 'insights',
  });

  const analytics = useQuery({
    queryKey: ['kol', id, 'analytics'],
    queryFn: () => apiGet<KolAnalytics>(`/kols/${id}/analytics`),
    enabled: Boolean(id) && tab === 'analytics',
  });

  const benchmark = useQuery({
    queryKey: ['kol', id, 'benchmark', detail.data?.niche],
    queryFn: () =>
      apiGet<KolSummary[]>(
        `/kols?limit=100&niche=${encodeURIComponent(detail.data?.niche ?? '')}`,
      ),
    enabled: Boolean(detail.data?.niche) && (tab === 'overview' || tab === 'analytics'),
  });

  const bookings = useQuery({
    queryKey: ['kol', id, 'bookings'],
    queryFn: () => apiGet<Booking[]>(`/bookings?kolId=${id}&limit=50`),
    enabled: Boolean(id) && tab === 'booking',
  });

  const shortlist = useMutation({
    mutationFn: () =>
      apiPatch(`/kols/${id}`, { shortlisted: !detail.data?.shortlisted }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['kol', id] });
      void queryClient.invalidateQueries({ queryKey: ['kols'] });
    },
  });

  if (detail.isLoading) return <Loading rows={6} />;
  if (detail.isError) return <ErrorBox message={(detail.error as Error).message} />;
  if (!detail.data) return null;

  const kol = detail.data;
  const latest = kol.metrics;
  const series = metrics.data ?? [];
  const maturity = dataMaturity(kol.firstSeenAt);
  const beautyFit = [kol.niche, ...kol.tags].some((value) =>
    /beauty|makeup|skincare|lipstick|son|mỹ phẩm/i.test(value ?? ''),
  );
  const heatmap = insights.data?.heatmap ?? [];
  const estimatedPrice = estimateCastPrice(
    latest?.medianViews30 ?? null,
    kol.rateQuote,
    brand.cpm,
  );
  const pricePerPost =
    Number(budgetPerPost) || estimatedPrice || 0;
  const scenario = budgetScenario({
    totalBudget: Number(totalBudget) || 0,
    pricePerPost,
    medianViews: latest?.medianViews30 ?? null,
    er: latest?.erMedian30 ?? null,
  });
  const recentVideos = (videos.data ?? [])
    .slice(0, 12)
    .slice()
    .reverse()
    .map((video) => ({
      name: video.createdAt ? formatDate(video.createdAt).slice(0, 5) : '—',
      views: video.views ?? 0,
    }));
  const benchmarkKols = benchmark.data ?? [];
  const nicheEr = percentile(
    benchmarkKols.map((item) => item.erMedian30 ?? 0).filter((value) => value > 0),
    50,
  );
  const nicheMedian = percentile(
    benchmarkKols.map((item) => item.medianViews30 ?? 0).filter((value) => value > 0),
    50,
  );
  const nicheGrowth30 = percentile(
    benchmarkKols.map((item) => item.growth30d ?? 0).filter((value) => Number.isFinite(value)),
    50,
  );
  const nicheConsistency = percentile(
    benchmarkKols.map((item) => item.consistency30 ?? 0).filter((value) => value > 0),
    50,
  );
  const trendLabel: Record<'up' | 'flat' | 'down', string> = {
    up: 'Tăng',
    flat: 'Đi ngang',
    down: 'Giảm',
  };
  const trendTone: Record<'up' | 'flat' | 'down', 'green' | 'default' | 'red'> = {
    up: 'green',
    flat: 'default',
    down: 'red',
  };
  const engagementData = [
    { name: 'Like', value: (videos.data ?? []).reduce((sum, video) => sum + (video.likes ?? 0), 0) },
    { name: 'Comment', value: (videos.data ?? []).reduce((sum, video) => sum + (video.comments ?? 0), 0) },
    { name: 'Share', value: (videos.data ?? []).reduce((sum, video) => sum + (video.shares ?? 0), 0) },
    { name: 'Save', value: (videos.data ?? []).reduce((sum, video) => sum + (video.saves ?? 0), 0) },
  ];
  const maxHeat = Math.max(1, ...heatmap.map((cell) => cell.count));
  const heatmapByKey = new Map(heatmap.map((cell) => [`${cell.weekday}-${cell.hour}`, cell.count]));
  const weekdayLabels = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

  return (
    <div>
      <div className="topbar">
        <div>
          <Link to="/kols" className="muted small">
            ← Danh sách KOC
          </Link>
          <h1 className="page-title" style={{ marginTop: 6 }}>
            {kol.nickname}
          </h1>
          <p className="page-sub">
            @{kol.handle ?? '—'} · {kol.niche ?? 'chưa gắn niche'} · {kol.tier ?? 'chưa xếp tier'} ·
            trong danh mục từ {formatDate(kol.firstSeenAt)}
          </p>
        </div>
        <div className="topbar-actions">
          {kol.webUrl ? (
            <a className="btn btn-ghost" href={kol.webUrl} target="_blank" rel="noreferrer">
              Mở TikTok
            </a>
          ) : null}
          <button className="btn btn-ghost" onClick={() => window.print()}>
            In / PDF
          </button>
          <button
            className="btn btn-ghost"
            disabled={shortlist.isPending}
            onClick={() => shortlist.mutate()}
          >
            {kol.shortlisted ? '★ Bỏ shortlist' : '☆ Shortlist'}
          </button>
          <Badge tone={kol.status === 'active' ? 'green' : kol.status === 'paused' ? 'amber' : 'red'}>
            {statusLabel(kol.status)}
          </Badge>
        </div>
      </div>

      <div className="card card-pad">
        <div className="detail-head">
          <Avatar src={kol.avatarUrl} name={kol.nickname} size="detail" />
          <div style={{ flex: 1 }}>
            <div className="detail-meta">
              <strong style={{ fontSize: 18 }}>{kol.nickname}</strong>
              {kol.verified ? <Badge tone="brand">Verified</Badge> : null}
              <Badge tone={maturity.tone}>{maturity.label}</Badge>
              <Badge tone={beautyFit ? 'green' : 'default'}>
                {beautyFit ? 'Phù hợp beauty' : 'Kiểm tra ngành'}
              </Badge>
              {kol.tags.map((tag) => (
                <Badge key={tag}>{tag}</Badge>
              ))}
              {kol.openAlerts > 0 ? <Badge tone="red">{kol.openAlerts} tín hiệu</Badge> : null}
            </div>
            <div className="muted small" style={{ marginTop: 6 }}>
              {kol.bio ?? 'Chưa có bio'} · Cập nhật {timeAgo(kol.lastSeenAt)}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <Link className="btn btn-ghost btn-sm" to={`/compare?ids=${kol.id}`}>
              So sánh
            </Link>
            <Link className="btn btn-primary btn-sm" to="/bookings">
              Tạo booking
            </Link>
          </div>
        </div>

        <div className="metric-grid">
          <div className="metric-box">
            <div className="label">Followers</div>
            <div className="value">{metricValue(latest?.followers)}</div>
          </div>
          <div className="metric-box">
            <div className="label">Growth 7d</div>
            <div className={`value ${(latest?.growth7d ?? 0) >= 0 ? 'growth-up' : 'growth-down'}`}>
              {latest?.growth7d === null || latest?.growth7d === undefined
                ? '—'
                : formatPercent(latest.growth7d)}
            </div>
          </div>
          <div className="metric-box">
            <div className="label">Median views 30</div>
            <div className="value">{metricValue(latest?.medianViews30)}</div>
          </div>
          <div className="metric-box">
            <div className="label">ER 30d</div>
            <div className="value">{latest?.erMedian30 == null ? '—' : formatPercent(latest.erMedian30)}</div>
          </div>
          <div className="metric-box">
            <div className="label">Consistency</div>
            <div className="value">
              {latest?.consistency30 == null ? '—' : formatPercent(latest.consistency30)}
            </div>
          </div>
          <div className="metric-box">
            <div className="label">Score</div>
            <div className="value">{latest?.score == null ? '—' : latest.score.toFixed(1)}</div>
          </div>
        </div>
      </div>

      <div className="signal-strip">
        <div>
          <span>Giá cast ước tính</span>
          <strong>{formatMoney(estimatedPrice)}</strong>
          <small>
            {kol.rateQuote ? 'Theo rate đã đàm phán' : `Median views × CPM ${new Intl.NumberFormat('vi-VN').format(brand.cpm)}đ/1.000 views`}
          </small>
        </div>
        <div>
          <span>ER 30d</span>
          <strong>{formatPercent(latest?.erMedian30 ?? null)}</strong>
          <small>Trung vị 30 bài gần nhất</small>
        </div>
        <div>
          <span>Median views</span>
          <strong>{formatNumber(latest?.medianViews30 ?? null)}</strong>
          <small>Chống outlier</small>
        </div>
        <div>
          <span>Followers</span>
          <strong>{formatNumber(latest?.followers ?? null)}</strong>
          <small>Snapshot gần nhất</small>
        </div>
        <div className="signal-actions">
          <button
            className="btn btn-ghost"
            disabled={shortlist.isPending}
            onClick={() => shortlist.mutate()}
          >
            {kol.shortlisted ? '★ Bỏ shortlist' : '☆ Shortlist'}
          </button>
          <Link className="btn btn-primary" to="/bookings">
            Tạo booking
          </Link>
        </div>
      </div>

      <div className="tabs">
        <button className={`tab ${tab === 'overview' ? 'active' : ''}`} onClick={() => setTab('overview')}>
          Tổng quan
        </button>
        <button className={`tab ${tab === 'analytics' ? 'active' : ''}`} onClick={() => setTab('analytics')}>
          Phân tích
        </button>
        <button className={`tab ${tab === 'insights' ? 'active' : ''}`} onClick={() => setTab('insights')}>
          Nội dung
        </button>
        <button className={`tab ${tab === 'videos' ? 'active' : ''}`} onClick={() => setTab('videos')}>
          Bài đăng ({videos.data?.length ?? 0})
        </button>
        <button className={`tab ${tab === 'booking' ? 'active' : ''}`} onClick={() => setTab('booking')}>
          Booking
        </button>
      </div>

      {tab === 'overview' ? (
        <div className="grid grid-2">
          <div className="card chart-card">
            <h3 className="chart-title">Follower growth</h3>
            <div className="chart">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={series}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eef1f6" />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} minTickGap={24} />
                  <YAxis tickFormatter={(value) => formatNumber(Number(value))} tick={{ fontSize: 11 }} width={54} />
                  <Tooltip formatter={(value) => formatNumber(Number(value))} />
                  <Area type="monotone" dataKey="followers" stroke="#4f46e5" fill="#c7d2fe" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card chart-card">
            <h3 className="chart-title">Median views & ER</h3>
            <div className="chart">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eef1f6" />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} minTickGap={24} />
                  <YAxis
                    yAxisId="views"
                    tickFormatter={(value) => formatNumber(Number(value))}
                    tick={{ fontSize: 11 }}
                    width={54}
                  />
                  <YAxis
                    yAxisId="er"
                    orientation="right"
                    tickFormatter={(value) => `${(Number(value) * 100).toFixed(0)}%`}
                    tick={{ fontSize: 11 }}
                    width={44}
                  />
                  <Tooltip
                    formatter={(value, name) =>
                      name === 'erMedian30'
                        ? formatPercent(Number(value))
                        : formatNumber(Number(value))
                    }
                  />
                  <Line
                    yAxisId="views"
                    type="monotone"
                    dataKey="medianViews30"
                    stroke="#0ea5e9"
                    strokeWidth={2}
                    dot={false}
                  />
                  <Line
                    yAxisId="er"
                    type="monotone"
                    dataKey="erMedian30"
                    stroke="#f59e0b"
                    strokeWidth={2}
                    dot={false}
                  />
                  {nicheEr !== null ? (
                    <ReferenceLine
                      yAxisId="er"
                      y={nicheEr}
                      stroke="#f04438"
                      strokeDasharray="4 4"
                      label={{ value: 'Median niche', fontSize: 10, fill: '#f04438' }}
                    />
                  ) : null}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      ) : null}

      {tab === 'overview' ? (
        <div className="grid grid-2 section">
          <div className="card chart-card">
            <h3 className="chart-title">View 12 bài gần nhất</h3>
            <div className="chart" style={{ height: 230 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={recentVideos} margin={{ top: 8, right: 8, bottom: 4, left: -12 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eef1f6" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 9 }} interval={0} />
                  <YAxis tickFormatter={(value) => formatNumber(Number(value))} tick={{ fontSize: 10 }} />
                  <Tooltip formatter={(value) => [formatNumber(Number(value)), 'Views']} />
                  <Bar dataKey="views" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card chart-card">
            <h3 className="chart-title">Cơ cấu tương tác</h3>
            <div className="chart" style={{ height: 230 }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={engagementData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={45}
                    outerRadius={78}
                    paddingAngle={2}
                  >
                    {engagementData.map((entry, index) => (
                      <Cell
                        key={entry.name}
                        fill={['#4f46e5', '#0ea5e9', '#12b76a', '#f79009'][index % 4]}
                      />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => formatNumber(Number(value))} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      ) : null}

      {tab === 'overview' ? (
        <div className="card card-pad section">
          <div className="section-head">
            <div>
              <h2 className="section-title">Mô phỏng ngân sách</h2>
              <div className="muted small">
                Ước tính số bài, reach và engagement từ median views + ER. Bạn tự quyết theo
                ngân sách thực tế.
              </div>
            </div>
          </div>
          <div className="grid grid-2">
            <div className="field">
              <label>Ngân sách cho 1 bài (VND)</label>
              <input
                className="input"
                type="number"
                placeholder={estimatedPrice ? String(estimatedPrice) : '10000000'}
                value={budgetPerPost}
                onChange={(event) => setBudgetPerPost(event.target.value)}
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
              <span>Bài có thể book</span>
              <strong>{scenario.posts}</strong>
            </div>
            <div>
              <span>Reach dự kiến</span>
              <strong>{formatNumber(scenario.reach)}</strong>
            </div>
            <div>
              <span>Engagement dự kiến</span>
              <strong>{formatNumber(Math.round(scenario.engagements))}</strong>
            </div>
            <div>
              <span>Cost / 1K views</span>
              <strong>{formatMoney(scenario.costPerThousandViews)}</strong>
            </div>
            <div>
              <span>Giá tham khảo / bài</span>
              <strong>{formatMoney(estimatedPrice)}</strong>
            </div>
          </div>
        </div>
      ) : null}

      {tab === 'analytics' ? (
        analytics.isLoading ? (
          <Loading rows={5} />
        ) : analytics.isError ? (
          <ErrorBox message={(analytics.error as Error).message} />
        ) : analytics.data ? (
          <>
            <div className="grid grid-2">
              <div className="card chart-card">
                <h3 className="chart-title">Tốc độ tăng follower (180 ngày)</h3>
                <div className="chart" style={{ height: 280 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={analytics.data.growth.series}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#eef1f6" />
                      <XAxis dataKey="day" tick={{ fontSize: 10 }} minTickGap={26} />
                      <YAxis
                        tickFormatter={(value) => formatNumber(Number(value))}
                        tick={{ fontSize: 10 }}
                        width={54}
                      />
                      <Tooltip formatter={(value) => formatNumber(Number(value))} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Line type="monotone" dataKey="followers" name="Followers" stroke="#4f46e5" strokeWidth={2} dot={false} />
                      <Line type="monotone" dataKey="ma7" name="MA 7 ngày" stroke="#0ea5e9" strokeWidth={1.5} dot={false} />
                      <Line type="monotone" dataKey="ma30" name="MA 30 ngày" stroke="#f79009" strokeWidth={1.5} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="card card-pad">
                <div className="section-head">
                  <div>
                    <h3 className="chart-title">Chỉ số tăng trưởng</h3>
                    <div className="muted small">Tốc độ và độ ổn định của follower.</div>
                  </div>
                  <Badge tone={trendTone[analytics.data.growth.trend]}>
                    {trendLabel[analytics.data.growth.trend]}
                  </Badge>
                </div>
                <div className="metric-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
                  <div className="metric-box"><div className="label">Growth 7d</div><div className="value">{formatPercent(analytics.data.growth.growth7d)}</div></div>
                  <div className="metric-box"><div className="label">Growth 30d</div><div className="value">{formatPercent(analytics.data.growth.growth30d)}</div></div>
                  <div className="metric-box"><div className="label">Growth 90d</div><div className="value">{formatPercent(analytics.data.growth.growth90d)}</div></div>
                  <div className="metric-box"><div className="label">TB/ngày 30d</div><div className="value">{formatPercent(analytics.data.growth.avgDailyGrowth30, 2)}</div></div>
                  <div className="metric-box"><div className="label">Ngày tăng /30</div><div className="value">{analytics.data.growth.positiveDays30}/30</div></div>
                  <div className="metric-box"><div className="label">Biến động 30d</div><div className="value">{formatPercent(analytics.data.growth.volatility30, 2)}</div></div>
                </div>
                <div className="muted small" style={{ marginTop: 10 }}>
                  Biến động càng thấp, growth càng đều. Growth 90d cần ít nhất 90 ngày tracking.
                </div>
              </div>
            </div>

            <div className="card card-pad section">
              <div className="section-head">
                <div>
                  <h3 className="chart-title">So với niche {kol.niche ?? '—'}</h3>
                  <div className="muted small">
                    {benchmarkKols.length} KOL cùng ngành · so sánh với trung vị ngành
                  </div>
                </div>
              </div>
              <div className="benchmark-grid">
                <div>
                  <span>ER 30d</span>
                  <strong>{formatPercent(latest?.erMedian30 ?? null)}</strong>
                  <small>Niche: {formatPercent(nicheEr)}</small>
                </div>
                <div>
                  <span>Median views</span>
                  <strong>{formatNumber(latest?.medianViews30 ?? null)}</strong>
                  <small>Niche: {formatNumber(nicheMedian)}</small>
                </div>
                <div>
                  <span>Growth 30d</span>
                  <strong>{formatPercent(latest?.growth30d ?? null)}</strong>
                  <small>Niche: {formatPercent(nicheGrowth30)}</small>
                </div>
                <div>
                  <span>Độ đều</span>
                  <strong>{formatPercent(latest?.consistency30 ?? null)}</strong>
                  <small>Niche: {formatPercent(nicheConsistency)}</small>
                </div>
                <div>
                  <span>Half-life view</span>
                  <strong>{analytics.data.durability.halfLifeDays ?? '—'} ngày</strong>
                  <small>Tham khảo: 3–7 ngày là bền</small>
                </div>
              </div>
            </div>

            <div className="grid grid-2 section">
              <div className="card chart-card">
                <h3 className="chart-title">Nhịp đăng bài 12 tuần</h3>
                <div className="chart" style={{ height: 220 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.data.cadence.weekly.map((item) => ({ name: item.week.slice(5), posts: item.posts }))}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#eef1f6" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 9 }} interval={0} />
                      <YAxis tick={{ fontSize: 10 }} allowDecimals={false} />
                      <Tooltip formatter={(value) => [`${value} bài`, 'Số bài']} />
                      <Bar dataKey="posts" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="card card-pad">
                <h3 className="chart-title">Độ đều đặn</h3>
                <div className="metric-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
                  <div className="metric-box"><div className="label">Bài / 30 ngày</div><div className="value">{analytics.data.cadence.posts30d}</div></div>
                  <div className="metric-box"><div className="label">Bài / tuần</div><div className="value">{analytics.data.cadence.postsPerWeek30}</div></div>
                  <div className="metric-box"><div className="label">Gap TB 30d</div><div className="value">{analytics.data.cadence.avgGapDays30 ?? '—'} ngày</div></div>
                  <div className="metric-box"><div className="label">Gap lớn nhất</div><div className="value">{analytics.data.cadence.maxGapDays30 ?? '—'} ngày</div></div>
                  <div className="metric-box"><div className="label">Bài / 90 ngày</div><div className="value">{analytics.data.cadence.posts90d}</div></div>
                  <div className="metric-box"><div className="label">Gần nhất</div><div className="value">{analytics.data.cadence.daysSinceLastPost ?? '—'} ngày trước</div></div>
                </div>
                <div className="muted small" style={{ marginTop: 10 }}>
                  Gap càng lớn, kênh càng ít duy trì. Xem thêm heatmap giờ đăng ở tab Nội dung.
                </div>
              </div>
            </div>

            <div className="grid grid-2 section">
              <div className="card chart-card">
                <h3 className="chart-title">Độ bền view — proxy từ snapshot</h3>
                <div className="chart" style={{ height: 230 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={analytics.data.durability.curve.map((item) => ({ day: item.day, share: Number((item.share * 100).toFixed(1)) }))}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#eef1f6" />
                      <XAxis dataKey="day" tick={{ fontSize: 10 }} unit="d" />
                      <YAxis tick={{ fontSize: 10 }} unit="%" />
                      <Tooltip formatter={(value) => [`${value}%`, 'Tỷ lệ view']} />
                      <Line type="monotone" dataKey="share" stroke="#12b76a" strokeWidth={2} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="card card-pad">
                <h3 className="chart-title">Giữ người xem / độ bền</h3>
                <div className="metric-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
                  <div className="metric-box"><div className="label">Half-life view</div><div className="value">{analytics.data.durability.halfLifeDays ?? '—'} ngày</div></div>
                  <div className="metric-box"><div className="label">View ngày 1</div><div className="value">{formatPercent(analytics.data.durability.day1Share)}</div></div>
                  <div className="metric-box"><div className="label">View ngày 3</div><div className="value">{formatPercent(analytics.data.durability.day3Share)}</div></div>
                  <div className="metric-box"><div className="label">View ngày 7</div><div className="value">{formatPercent(analytics.data.durability.day7Share)}</div></div>
                  <div className="metric-box"><div className="label">Mẫu video</div><div className="value">{analytics.data.durability.sampleVideos}</div></div>
                  <div className="metric-box"><div className="label">View CV 30</div><div className="value">{analytics.data.consistency.viewCv30 === null ? '—' : `${(analytics.data.consistency.viewCv30 * 100).toFixed(0)}%`}</div></div>
                </div>
                <div className="muted small" style={{ marginTop: 10 }}>
                  Đây là proxy từ tốc độ tích lũy view, không phải watch-time/retention thật của TikTok.
                </div>
              </div>
            </div>

            <div className="card card-pad section">
              <h3 className="chart-title">Breakout — bài vượt trội</h3>
              <div className="metric-grid" style={{ gridTemplateColumns: 'repeat(5, minmax(0, 1fr))' }}>
                <div className="metric-box"><div className="label">Mẫu video</div><div className="value">{analytics.data.breakout.sampleVideos}</div></div>
                <div className="metric-box"><div className="label">Median views</div><div className="value">{formatNumber(analytics.data.breakout.medianViews)}</div></div>
                <div className="metric-box"><div className="label">Bài &gt;3× median</div><div className="value">{formatPercent(analytics.data.breakout.breakout3xRatio)}</div></div>
                <div className="metric-box"><div className="label">Bài &gt;10× median</div><div className="value">{formatPercent(analytics.data.breakout.breakout10xRatio)}</div></div>
                <div className="metric-box"><div className="label">Top view</div><div className="value">{formatNumber(analytics.data.breakout.topVideoViews)}</div></div>
              </div>
              <div className="muted small" style={{ marginTop: 10 }}>
                Tỷ lệ bài vượt 3× / 10× median cho biết khả năng tạo breakout, không chỉ view trung bình.
              </div>
            </div>

            <div className="card card-pad section">
              <h3 className="chart-title">Xu hướng hiệu suất</h3>
              <div className="metric-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
                <div className="metric-box"><div className="label">Median views 30</div><div className="value"><Badge tone={trendTone[analytics.data.performance.medianViewsTrend]}>{trendLabel[analytics.data.performance.medianViewsTrend]}</Badge></div></div>
                <div className="metric-box"><div className="label">ER 30d</div><div className="value"><Badge tone={trendTone[analytics.data.performance.erTrend]}>{trendLabel[analytics.data.performance.erTrend]}</Badge></div></div>
                <div className="metric-box"><div className="label">Độ ổn định view</div><div className="value">{analytics.data.consistency.score === null ? '—' : `${(analytics.data.consistency.score * 100).toFixed(0)}%`}</div></div>
              </div>
            </div>
          </>
        ) : null
      ) : null}

      {tab === 'insights' ? (
        insights.isLoading ? (
          <Loading rows={4} />
        ) : insights.isError ? (
          <ErrorBox message={(insights.error as Error).message} />
        ) : insights.data ? (
          <div className="grid grid-2">
            <div className="card card-pad">
              <h3 className="chart-title">Top bài theo view</h3>
              {insights.data.topByViews.length === 0 ? (
                <div className="muted">Chưa có dữ liệu bài đăng.</div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Caption</th>
                        <th>View</th>
                        <th>ER</th>
                        <th>Ngày</th>
                      </tr>
                    </thead>
                    <tbody>
                      {insights.data.topByViews.map((video) => (
                        <tr key={video.id}>
                          <td style={{ maxWidth: 280, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            <a href={video.webUrl} target="_blank" rel="noreferrer">
                              {video.description || video.videoId}
                            </a>
                          </td>
                          <td className="num">{formatNumber(video.views)}</td>
                          <td className="num">{formatPercent(video.er)}</td>
                          <td className="muted small">{formatDate(video.createdAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="card card-pad">
              <h3 className="chart-title">Hashtag chủ đạo</h3>
              {insights.data.hashtags.length === 0 ? (
                <div className="muted">Chưa có hashtag.</div>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {insights.data.hashtags.map((tag) => (
                    <Badge key={tag.tag} tone="brand">
                      #{tag.tag} · {tag.count}
                    </Badge>
                  ))}
                </div>
              )}

              <h3 className="chart-title" style={{ marginTop: 18 }}>
                Giờ đăng bài
              </h3>
              <div className="heatmap">
                <div className="heatmap-hours">
                  <span />
                  {Array.from({ length: 24 }).map((_, hour) => (
                    <span key={hour}>{hour % 3 === 0 ? hour : ''}</span>
                  ))}
                </div>
                {weekdayLabels.map((label, weekday) => (
                  <div className="heatmap-row" key={label}>
                    <span className="heatmap-label">{label}</span>
                    {Array.from({ length: 24 }).map((_, hour) => {
                      const count = heatmapByKey.get(`${weekday}-${hour}`) ?? 0;
                      return (
                        <span
                          key={hour}
                          className="heatmap-cell"
                          title={`${label} ${hour}:00 · ${count} bài`}
                          style={{
                            background:
                              count === 0
                                ? '#f2f4f7'
                                : `rgba(37, 99, 235, ${0.15 + (count / maxHeat) * 0.85})`,
                          }}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
              <div className="muted small" style={{ marginTop: 6 }}>
                {insights.data.totalVideos} bài gần nhất · giờ Việt Nam
              </div>
            </div>
          </div>
        ) : null
      ) : null}

      {tab === 'videos' ? (
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>Ngày đăng</th>
                <th>Caption</th>
                <th>View</th>
                <th>Like</th>
                <th>Comment</th>
                <th>Share</th>
                <th>Save</th>
                <th>ER</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {(videos.data ?? []).map((video) => (
                <tr key={video.id}>
                  <td className="small">{formatDate(video.createdAt)}</td>
                  <td style={{ maxWidth: 320, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {video.description ?? '—'}
                  </td>
                  <td className="num">{formatNumber(video.views)}</td>
                  <td className="num">{formatNumber(video.likes)}</td>
                  <td className="num">{formatNumber(video.comments)}</td>
                  <td className="num">{formatNumber(video.shares)}</td>
                  <td className="num">{formatNumber(video.saves)}</td>
                  <td className="num">{formatPercent(video.er)}</td>
                  <td>
                    <a className="small" href={video.webUrl} target="_blank" rel="noreferrer">
                      Mở
                    </a>
                  </td>
                </tr>
              ))}
              {videos.data?.length === 0 ? (
                <tr>
                  <td colSpan={9} className="muted" style={{ textAlign: 'center', padding: 24 }}>
                    Chưa có bài nào được crawl.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      ) : null}

      {tab === 'booking' ? (
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>Campaign</th>
                <th>Trạng thái</th>
                <th>Giá quote</th>
                <th>Deliverables</th>
                <th>Thời gian</th>
                <th>Kết quả</th>
              </tr>
            </thead>
            <tbody>
              {(bookings.data ?? []).map((booking) => (
                <tr key={booking.id}>
                  <td>{booking.campaign_id ?? '—'}</td>
                  <td>
                    <Badge>{statusLabel(booking.status)}</Badge>
                  </td>
                  <td className="num">{booking.quoted_price ?? '—'}</td>
                  <td>{booking.deliverables ?? '—'}</td>
                  <td className="small">
                    {formatDate(booking.start_date)} → {formatDate(booking.end_date)}
                  </td>
                  <td className="small">
                    {booking.result_views ? `${formatNumber(booking.result_views)} view` : '—'}
                  </td>
                </tr>
              ))}
              {bookings.data?.length === 0 ? (
                <tr>
                  <td colSpan={6} className="muted" style={{ textAlign: 'center', padding: 24 }}>
                    Chưa có booking nào.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
