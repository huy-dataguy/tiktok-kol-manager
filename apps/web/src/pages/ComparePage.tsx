import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQueries, useQuery } from '@tanstack/react-query';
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
import { apiGet } from '../api/client';
import { estimateCastPrice, percentile, viewsPerMillion } from '../utils/analytics';
import type { KolDetail, KolSummary, Video } from '../types';
import { Avatar, Badge, EmptyState, ErrorBox, Loading } from '../components/ui';
import { ShortlistButton } from '../components/ShortlistButton';
import { formatMoney, formatNumber, formatPercent } from '../utils/format';
import { useBrand } from '../brand/BrandProvider';

function MetricBars({
  title,
  items,
  values,
  format,
}: {
  title: string;
  items: Array<{ id: string; nickname: string }>;
  values: Array<number | null>;
  format: (value: number | null) => string;
}) {
  const max = Math.max(1, ...values.map((value) => Math.abs(value ?? 0)));
  return (
    <div className="metric-bars">
      <div className="metric-bars-title">{title}</div>
      {items.map((item, index) => (
        <div className="bar-row" key={item.id}>
          <span className="bar-label">{item.nickname}</span>
          <div className="bar-track">
            <div
              className="bar-fill"
              style={{ width: `${Math.max(2, (Math.abs(values[index] ?? 0) / max) * 100)}%` }}
            />
          </div>
          <strong className="bar-value">{format(values[index])}</strong>
        </div>
      ))}
    </div>
  );
}

export function ComparePage() {
  const { brand } = useBrand();
  const [params, setParams] = useSearchParams();
  const [selected, setSelected] = useState<string[]>(
    (params.get('ids') ?? '').split(',').filter(Boolean).slice(0, 5),
  );

  const kols = useQuery({
    queryKey: ['kols', 'compare-list'],
    queryFn: () => apiGet<KolSummary[]>('/kols?limit=100&sort=score'),
  });

  const ids = selected.join(',');
  const compare = useQuery({
    queryKey: ['compare', ids],
    queryFn: () => apiGet<KolDetail[]>(`/kols/compare?ids=${ids}`),
    enabled: ids.length > 0,
  });

  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const rows = compare.data ?? [];
  const prices = rows.map((kol) => estimateCastPrice(kol.metrics?.medianViews30 ?? null, kol.rateQuote, brand.cpm));

  const videoQueries = useQueries({
    queries: rows.map((kol) => ({
      queryKey: ['kol', kol.id, 'compare-videos'],
      queryFn: () => apiGet<Video[]>(`/kols/${kol.id}/videos?limit=50`),
      enabled: rows.length > 0,
    })),
  });

  const distribution = rows.map((kol, index) => {
    const views = (videoQueries[index]?.data ?? [])
      .map((video) => video.views)
      .filter((value): value is number => value !== null && value > 0);
    return {
      name: kol.nickname,
      p25: percentile(views, 25) ?? 0,
      median: percentile(views, 50) ?? 0,
      p75: percentile(views, 75) ?? 0,
      max: views.length > 0 ? Math.max(...views) : 0,
    };
  });

  function toggle(id: string) {
    setSelected((current) => {
      const next = current.includes(id)
        ? current.filter((item) => item !== id)
        : current.length >= 5
          ? current
          : [...current, id];
      const nextParams = new URLSearchParams(params);
      if (next.length > 0) nextParams.set('ids', next.join(','));
      else nextParams.delete('ids');
      setParams(nextParams);
      return next;
    });
  }

  return (
    <div>
      <div className="topbar">
        <div>
          <div className="eyebrow">Đối chiếu</div>
          <h1 className="page-title" style={{ marginTop: 4 }}>So sánh KOC</h1>
          <p className="page-sub">
            Chọn 2–5 KOC, đối chiếu phân bố view, ER và giá ước tính theo CPM của thương hiệu.
          </p>
        </div>
        <div className="topbar-actions">
          <button className="btn btn-ghost" onClick={() => window.print()}>
            In / PDF
          </button>
        </div>
      </div>

      {kols.isLoading ? <Loading rows={5} /> : null}
      {kols.isError ? <ErrorBox message={(kols.error as Error).message} /> : null}

      {kols.data ? (
        <div className="card card-pad" style={{ marginBottom: 16 }}>
          <div className="field">
            <label>Chọn KOL ({selected.length}/5)</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
              {kols.data.map((kol) => (
                <button
                  key={kol.id}
                  className={`btn btn-sm ${selectedSet.has(kol.id) ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => toggle(kol.id)}
                >
                  {kol.nickname}
                </button>
              ))}
              {kols.data.length === 0 ? <span className="muted">Chưa có KOL.</span> : null}
            </div>
          </div>
        </div>
      ) : null}

      {compare.isLoading ? <Loading rows={6} /> : null}
      {compare.isError ? <ErrorBox message={(compare.error as Error).message} /> : null}

      {compare.data ? (
        rows.length === 0 ? (
          <div className="card">
            <EmptyState title="Chưa chọn KOL" hint="Chọn ít nhất 1 KOL ở trên để so sánh." />
          </div>
        ) : (
          <>
            <div className="compare-grid">
              {rows.map((kol, index) => (
                <div className="card card-pad compare-card" key={kol.id}>
                  <div className="compare-card-head">
                    <Avatar src={kol.avatarUrl} name={kol.nickname} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <Link to={`/kols/${kol.id}`} style={{ fontWeight: 700 }}>
                        {kol.nickname}
                      </Link>
                      <div className="muted small">@{kol.handle ?? '—'} · {kol.niche ?? '—'}</div>
                    </div>
                    <ShortlistButton kol={kol} />
                  </div>
                  <div className="compare-stat-grid">
                    <div><span>Followers</span><strong>{formatNumber(kol.metrics?.followers ?? null)}</strong></div>
                    <div><span>Median views</span><strong>{formatNumber(kol.metrics?.medianViews30 ?? null)}</strong></div>
                    <div><span>ER 30d</span><strong>{formatPercent(kol.metrics?.erMedian30 ?? null)}</strong></div>
                    <div><span>Growth 7d</span><strong>{formatPercent(kol.metrics?.growth7d ?? null)}</strong></div>
                    <div><span>Giá ước tính</span><strong>{formatMoney(prices[index])}</strong></div>
                    <div><span>Views/1Mđ</span><strong>{formatNumber(viewsPerMillion(kol.metrics?.medianViews30 ?? null, prices[index]))}</strong></div>
                  </div>
                  <Link className="btn btn-sm btn-primary" to="/bookings">
                    Book KOL
                  </Link>
                </div>
              ))}
            </div>

            <div className="grid grid-2 section">
              <div className="card card-pad">
                <MetricBars
                  title="ER 30d"
                  items={rows.map((kol) => ({ id: kol.id, nickname: kol.nickname }))}
                  values={rows.map((kol) => kol.metrics?.erMedian30 ?? null)}
                  format={formatPercent}
                />
                <MetricBars
                  title="Median views"
                  items={rows.map((kol) => ({ id: kol.id, nickname: kol.nickname }))}
                  values={rows.map((kol) => kol.metrics?.medianViews30 ?? null)}
                  format={formatNumber}
                />
              </div>
              <div className="card card-pad">
                <MetricBars
                  title="Followers"
                  items={rows.map((kol) => ({ id: kol.id, nickname: kol.nickname }))}
                  values={rows.map((kol) => kol.metrics?.followers ?? null)}
                  format={formatNumber}
                />
                <MetricBars
                  title="Giá cast ước tính"
                  items={rows.map((kol) => ({ id: kol.id, nickname: kol.nickname }))}
                  values={prices}
                  format={(value) => formatMoney(value)}
                />
              </div>
            </div>

            <div className="card chart-card section">
              <h3 className="chart-title">Phân bố view 50 bài gần nhất</h3>
              <div className="chart" style={{ height: 300 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={distribution} margin={{ top: 8, right: 12, bottom: 8, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#eef1f6" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                    <YAxis
                      tickFormatter={(value) => formatNumber(Number(value))}
                      tick={{ fontSize: 10 }}
                      width={54}
                    />
                    <Tooltip formatter={(value) => formatNumber(Number(value))} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="p25" name="P25" fill="#c7d2fe" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="median" name="Median" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="p75" name="P75" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card table-wrap section">
              <table>
                <thead>
                  <tr>
                    <th>Metric</th>
                    {rows.map((kol) => (
                      <th key={kol.id}>
                        <Link to={`/kols/${kol.id}`}>{kol.nickname}</Link>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Followers</td>
                    {rows.map((kol) => (
                      <td key={kol.id} className="num">{formatNumber(kol.metrics?.followers ?? null)}</td>
                    ))}
                  </tr>
                  <tr>
                    <td>Growth 7d</td>
                    {rows.map((kol) => (
                      <td key={kol.id} className="num">{formatPercent(kol.metrics?.growth7d ?? null)}</td>
                    ))}
                  </tr>
                  <tr>
                    <td>Growth 30d</td>
                    {rows.map((kol) => (
                      <td key={kol.id} className="num">{formatPercent(kol.metrics?.growth30d ?? null)}</td>
                    ))}
                  </tr>
                  <tr>
                    <td>Median views 30</td>
                    {rows.map((kol) => (
                      <td key={kol.id} className="num">{formatNumber(kol.metrics?.medianViews30 ?? null)}</td>
                    ))}
                  </tr>
                  <tr>
                    <td>ER 30d</td>
                    {rows.map((kol) => (
                      <td key={kol.id} className="num">{formatPercent(kol.metrics?.erMedian30 ?? null)}</td>
                    ))}
                  </tr>
                  <tr>
                    <td>Consistency</td>
                    {rows.map((kol) => (
                      <td key={kol.id} className="num">{formatPercent(kol.metrics?.consistency30 ?? null)}</td>
                    ))}
                  </tr>
                  <tr>
                    <td>Score</td>
                    {rows.map((kol) => (
                      <td key={kol.id} className="num">
                        {kol.metrics?.score === null || kol.metrics?.score === undefined
                          ? '—'
                          : kol.metrics.score.toFixed(1)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td>Giá ước tính</td>
                    {prices.map((price, index) => (
                      <td key={rows[index].id} className="num">{formatMoney(price)}</td>
                    ))}
                  </tr>
                  <tr>
                    <td>Niche</td>
                    {rows.map((kol) => (
                      <td key={kol.id}>
                        {kol.niche ? <Badge tone="brand">{kol.niche}</Badge> : '—'}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </>
        )
      ) : null}
    </div>
  );
}
