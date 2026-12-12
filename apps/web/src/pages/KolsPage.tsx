import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiGetPage, downloadCsv } from '../api/client';
import type { KolSummary } from '../types';
import { AddKolModal } from '../components/AddKolModal';
import { ImportKolModal } from '../components/ImportKolModal';
import { ShortlistButton } from '../components/ShortlistButton';
import { Avatar, Badge, EmptyState, ErrorBox, Growth, Loading } from '../components/ui';
import { estimateCastPrice, viewsPerMillion } from '../utils/analytics';
import {
  dataMaturity,
  formatMoney,
  formatNumber,
  formatPercent,
  statusLabel,
  timeAgo,
} from '../utils/format';

const PAGE_SIZE = 20;

const NICHES = [
  'beauty',
  'food',
  'fashion',
  'lifestyle',
  'family',
  'comedy',
  'education',
  'sports',
  'fitness',
  'travel',
  'tech',
  'mom-baby',
  'entertainment',
  'music',
  'dance',
  'gaming',
  'news',
  'other',
];

function statusTone(status: string): 'green' | 'amber' | 'red' | 'default' {
  if (status === 'active') return 'green';
  if (status === 'paused' || status === 'pending_resolve') return 'amber';
  if (status === 'archived') return 'red';
  return 'default';
}

export function KolsPage() {
  const [params, setParams] = useSearchParams();
  const [showAdd, setShowAdd] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const q = params.get('q') ?? '';
  const niche = params.get('niche') ?? '';
  const status = params.get('status') ?? '';
  const sort = params.get('sort') ?? 'score';
  const page = Math.max(1, Number(params.get('page') ?? 1) || 1);
  const minFollowers = params.get('minFollowers') ?? '';
  const minEr = params.get('minEr') ?? '';
  const minMedianViews = params.get('minMedianViews') ?? '';
  const maxPrice = params.get('maxPrice') ?? '';
  const minScore = params.get('minScore') ?? '';
  const shortlisted = params.get('shortlisted') ?? '';

  const queryString = new URLSearchParams({
    limit: String(PAGE_SIZE),
    page: String(page),
    ...(q ? { q } : {}),
    ...(niche ? { niche } : {}),
    ...(status ? { status } : {}),
    ...(minFollowers ? { minFollowers } : {}),
    ...(minEr ? { minEr } : {}),
    ...(minMedianViews ? { minMedianViews } : {}),
    ...(maxPrice ? { maxPrice } : {}),
    ...(minScore ? { minScore } : {}),
    ...(shortlisted ? { shortlisted } : {}),
    sort,
    order: 'desc',
  }).toString();

  const kols = useQuery({
    queryKey: ['kols', queryString],
    queryFn: () => apiGetPage<KolSummary[]>(`/kols?${queryString}`),
  });

  const items = kols.data?.data ?? [];
  const total = kols.data?.meta.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next);
  }

  function goToPage(nextPage: number) {
    const next = new URLSearchParams(params);
    if (nextPage <= 1) next.delete('page');
    else next.set('page', String(nextPage));
    setParams(next);
  }

  function toggleCompare(id: string) {
    setCompareIds((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : current.length >= 5
          ? current
          : [...current, id],
    );
  }

  async function exportCsv() {
    setExporting(true);
    setExportError(null);
    try {
      const params = new URLSearchParams(queryString);
      params.set('limit', '100');
      params.delete('page');
      await downloadCsv(
        `/export/kols.csv?${params.toString()}`,
        `kols-${new Date().toISOString().slice(0, 10)}.csv`,
      );
    } catch (error) {
      setExportError(error instanceof Error ? error.message : 'Không export được CSV');
    } finally {
      setExporting(false);
    }
  }

  return (
    <div>
      <div className="topbar">
        <div>
          <h1 className="page-title">Danh sách KOC</h1>
          <p className="page-sub">
            Xếp hạng theo hiệu suất 30 ngày, kèm giá cast ước tính và bộ lọc theo ngân sách.
          </p>
        </div>
        <div className="topbar-actions">
          <button className="btn btn-ghost" disabled={exporting} onClick={() => void exportCsv()}>
            {exporting ? 'Đang export...' : 'Export CSV'}
          </button>
          <button className="btn btn-ghost" onClick={() => setShowImport(true)}>
            Import CSV
          </button>
          <button className="btn btn-primary" onClick={() => setShowAdd(true)}>
            + Thêm KOL
          </button>
        </div>
      </div>

      <div className="guide-banner">
        <strong>Dữ liệu để bạn tự đánh giá:</strong> lọc theo ngành, follower, ER, median
        views và ngân sách; tick 2–5 KOL để so sánh. Giá cast chỉ là ước tính từ median views.
      </div>

      {exportError ? <div className="banner banner-error">{exportError}</div> : null}

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <div className="filters">
          <div className="field">
            <label>Tìm kiếm</label>
            <input
              className="input"
              placeholder="Tên hoặc handle"
              value={q}
              onChange={(event) => update('q', event.target.value)}
            />
          </div>
          <div className="field">
            <label>Ngành hàng</label>
            <select className="select" value={niche} onChange={(event) => update('niche', event.target.value)}>
              <option value="">Tất cả</option>
              {NICHES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Trạng thái</label>
            <select className="select" value={status} onChange={(event) => update('status', event.target.value)}>
              <option value="">Tất cả</option>
              <option value="active">Đang theo dõi</option>
              <option value="paused">Tạm dừng</option>
              <option value="archived">Lưu trữ</option>
            </select>
          </div>
          <div className="field">
            <label>Shortlist</label>
            <select
              className="select"
              value={shortlisted}
              onChange={(event) => update('shortlisted', event.target.value)}
            >
              <option value="">Tất cả</option>
              <option value="true">Chỉ shortlist</option>
            </select>
          </div>
          <div className="field">
            <label>Followers từ</label>
            <input
              className="input"
              type="number"
              placeholder="100000"
              value={minFollowers}
              onChange={(event) => update('minFollowers', event.target.value)}
            />
          </div>
          <div className="field">
            <label>ER từ</label>
            <input
              className="input"
              type="number"
              step="0.001"
              placeholder="0.02"
              value={minEr}
              onChange={(event) => update('minEr', event.target.value)}
            />
          </div>
          <div className="field">
            <label>Median views từ</label>
            <input
              className="input"
              type="number"
              placeholder="10000"
              value={minMedianViews}
              onChange={(event) => update('minMedianViews', event.target.value)}
            />
          </div>
          <div className="field">
            <label>Ngân sách tối đa/KOL</label>
            <input
              className="input"
              type="number"
              placeholder="10000000"
              value={maxPrice}
              onChange={(event) => update('maxPrice', event.target.value)}
            />
          </div>
          <div className="field">
            <label>Score từ</label>
            <input
              className="input"
              type="number"
              placeholder="50"
              value={minScore}
              onChange={(event) => update('minScore', event.target.value)}
            />
          </div>
          <div className="field">
            <label>Sắp xếp</label>
            <select className="select" value={sort} onChange={(event) => update('sort', event.target.value)}>
              <option value="score">Score</option>
              <option value="followers">Followers</option>
              <option value="er">ER</option>
              <option value="growth7d">Growth 7d</option>
              <option value="medianViews">Median views</option>
              <option value="lastSeen">Mới cập nhật</option>
            </select>
          </div>
        </div>
      </div>

      {kols.isLoading ? <Loading rows={8} /> : null}
      {kols.isError ? (
        <ErrorBox message={(kols.error as Error).message} onRetry={() => void kols.refetch()} />
      ) : null}

      {kols.data ? (
        <div className="card table-wrap">
          {items.length === 0 ? (
            <EmptyState title="Chưa có KOL" hint="Thêm KOL đầu tiên để bắt đầu theo dõi." />
          ) : (
            <table>
              <thead>
                <tr>
                  <th aria-label="Chọn so sánh" />
                  <th>KOL</th>
                  <th>Niche</th>
                  <th>Followers</th>
                  <th>Median views</th>
                  <th>ER 30d</th>
                  <th>Growth 7d / 30d</th>
                  <th>Giá ước tính</th>
                  <th>Views/1Mđ</th>
                  <th>Bài mới 7d</th>
                  <th>Alert</th>
                  <th>Cập nhật</th>
                </tr>
              </thead>
              <tbody>
                {items.map((kol) => {
                  const price = estimateCastPrice(kol.medianViews30);
                  const vpm = viewsPerMillion(kol.medianViews30, price);
                  const maturity = dataMaturity(kol.firstSeenAt);
                  const checked = compareIds.includes(kol.id);
                  return (
                    <tr key={kol.id}>
                      <td>
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={!checked && compareIds.length >= 5}
                          onChange={() => toggleCompare(kol.id)}
                          title="Chọn để so sánh"
                        />
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <Link to={`/kols/${kol.id}`} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <Avatar src={kol.avatarUrl} name={kol.nickname} />
                            <span>
                              <span style={{ fontWeight: 700 }}>{kol.nickname}</span>
                              <span className="muted small" style={{ display: 'block' }}>
                                @{kol.handle ?? '—'} · Score {kol.score === null ? '—' : kol.score.toFixed(1)}
                              </span>
                            </span>
                          </Link>
                          <ShortlistButton kol={kol} />
                        </div>
                      </td>
                      <td>{kol.niche ? <Badge tone="brand">{kol.niche}</Badge> : '—'}</td>
                      <td className="num">{formatNumber(kol.followers)}</td>
                      <td className="num">{formatNumber(kol.medianViews30)}</td>
                      <td className="num">{formatPercent(kol.erMedian30)}</td>
                      <td className="num">
                        <div><Growth value={kol.growth7d} /></div>
                        <div className="muted small"><Growth value={kol.growth30d} /></div>
                      </td>
                      <td className="num">{formatMoney(price)}</td>
                      <td className="num">{formatNumber(vpm)}</td>
                      <td className="num">{kol.newVideos7d}</td>
                      <td>{kol.openAlerts > 0 ? <Badge tone="red">{kol.openAlerts}</Badge> : '—'}</td>
                      <td className="muted small">
                        {timeAgo(kol.lastSeenAt)}
                        <div style={{ marginTop: 4 }}>
                          <Badge tone={maturity.tone}>{maturity.label}</Badge>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {total > 0 ? (
            <div className="pager">
              <span className="muted small">
                Trang {page}/{totalPages} · {total} KOL
              </span>
              <div className="pager-actions">
                <button
                  className="btn btn-sm btn-ghost"
                  disabled={page <= 1}
                  onClick={() => goToPage(page - 1)}
                >
                  ← Trước
                </button>
                <button
                  className="btn btn-sm btn-ghost"
                  disabled={page >= totalPages}
                  onClick={() => goToPage(page + 1)}
                >
                  Sau →
                </button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {compareIds.length > 0 ? (
        <div className="compare-bar">
          <span>
            Đã chọn <strong>{compareIds.length}</strong>/5 KOL
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-sm btn-ghost" onClick={() => setCompareIds([])}>
              Bỏ chọn
            </button>
            <Link className="btn btn-sm btn-primary" to={`/compare?ids=${compareIds.join(',')}`}>
              So sánh ngay →
            </Link>
          </div>
        </div>
      ) : null}

      {showAdd ? (
        <AddKolModal onClose={() => setShowAdd(false)} />
      ) : null}
      {showImport ? (
        <ImportKolModal onClose={() => setShowImport(false)} />
      ) : null}
    </div>
  );
}
