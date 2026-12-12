import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiGet } from '../api/client';
import type { DiscoveryResponse, KolSummary } from '../types';
import { Badge, EmptyState, Loading } from '../components/ui';
import { ShortlistButton } from '../components/ShortlistButton';
import { useBrand } from '../brand/BrandProvider';
import { estimateCastPrice } from '../utils/analytics';
import { formatMoney, formatNumber, formatPercent } from '../utils/format';

const SUGGESTIONS = ['son kem', 'skincare', 'review mỹ phẩm', 'makeup', 'livestream beauty'];
const TIER_LABELS: Record<string, string> = {
  nano: 'Nano',
  micro: 'Micro',
  mid: 'Mid',
  macro: 'Macro',
  mega: 'Mega',
};

function KolCard({ kol, price, compareLink }: { kol: KolSummary; price: number | null; compareLink: string }) {
  return (
    <div className="candidate-card card card-pad">
      <div className="candidate-head">
        <div className="rec-avatar">
          {kol.avatarUrl ? (
            <img src={kol.avatarUrl} alt={kol.nickname} />
          ) : (
            <span>{kol.nickname.slice(0, 1).toUpperCase()}</span>
          )}
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <Link to={`/kols/${kol.id}`} className="rec-name">{kol.nickname}</Link>
          <div className="muted small">@{kol.handle ?? '—'} · {TIER_LABELS[kol.tier ?? ''] ?? 'KOC'}</div>
        </div>
        <Badge tone="brand">{kol.score === null ? '—' : kol.score.toFixed(0)}</Badge>
      </div>
      <div className="candidate-stats">
        <div><span>Followers</span><strong>{formatNumber(kol.followers)}</strong></div>
        <div><span>Median views</span><strong>{formatNumber(kol.medianViews30)}</strong></div>
        <div><span>ER 30d</span><strong>{formatPercent(kol.erMedian30)}</strong></div>
        <div><span>Giá ước tính</span><strong>{formatMoney(price)}</strong></div>
      </div>
      <div className="rec-actions">
        <ShortlistButton kol={kol} label />
        <Link className="btn btn-sm btn-ghost" to={compareLink}>So sánh</Link>
        <Link className="btn btn-sm btn-ghost" to={`/kols/${kol.id}`}>Hồ sơ</Link>
      </div>
    </div>
  );
}

export function DiscoveryPage() {
  const { brand } = useBrand();
  const [params, setParams] = useSearchParams();
  const q = (params.get('q') ?? '').trim();
  const [input, setInput] = useState(params.get('q') ?? '');
  const [tier, setTier] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [minEr, setMinEr] = useState('');
  const [visible, setVisible] = useState(18);

  const browse = useQuery({
    queryKey: ['discovery', 'browse'],
    queryFn: () => apiGet<KolSummary[]>('/kols?limit=100&sort=score&order=desc'),
    enabled: q.length < 2,
  });

  const discovery = useQuery({
    queryKey: ['discovery', q],
    queryFn: () => apiGet<DiscoveryResponse>(`/discovery/search?q=${encodeURIComponent(q)}&limit=20`),
    enabled: q.length >= 2,
    retry: false,
  });

  function search(value: string) {
    const next = new URLSearchParams();
    if (value.trim()) next.set('q', value.trim());
    setParams(next);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    search(input);
  }

  const local = (q.length >= 2 ? (discovery.data?.local ?? []) : (browse.data ?? [])) as KolSummary[];

  const filtered = useMemo(() => {
    const priceCap = Number(maxPrice);
    const erFloor = Number(minEr);
    return local.filter((kol) => {
      if (tier && kol.tier !== tier) return false;
      const price = estimateCastPrice(kol.medianViews30, null, brand.cpm);
      if (Number.isFinite(priceCap) && priceCap > 0 && price !== null && price > priceCap) return false;
      if (Number.isFinite(erFloor) && erFloor > 0 && (kol.erMedian30 ?? 0) < erFloor) return false;
      return true;
    });
  }, [local, tier, maxPrice, minEr, brand.cpm]);

  const loading = q.length >= 2 ? discovery.isLoading : browse.isLoading;
  const shown = filtered.slice(0, visible);

  return (
    <div>
      <div className="topbar">
        <div>
          <div className="eyebrow">Discovery</div>
          <h1 className="page-title" style={{ marginTop: 4 }}>Khám phá KOC beauty</h1>
          <p className="page-sub">
            Tìm theo tên, handle hoặc nhóm nội dung. Lọc theo tier, ER và ngân sách — thêm vào
            shortlist ngay trên thẻ.
          </p>
        </div>
        <div className="topbar-actions">
          <Link className="btn btn-ghost" to="/shortlist">Shortlist của bạn</Link>
        </div>
      </div>

      <div className="card card-pad discover-search">
        <form onSubmit={submit} className="discover-form">
          <input
            className="input"
            placeholder="Ví dụ: son kem, skincare, @linhbeauty..."
            value={input}
            onChange={(event) => setInput(event.target.value)}
          />
          <button className="btn btn-primary" disabled={input.trim().length > 0 && input.trim().length < 2}>
            Tìm KOC
          </button>
          {q ? (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setInput('');
                search('');
              }}
            >
              Xoá tìm kiếm
            </button>
          ) : null}
        </form>
        <div className="discover-suggest">
          <span className="muted small">Gợi ý:</span>
          {SUGGESTIONS.map((item) => (
            <button
              key={item}
              className="chip-btn"
              onClick={() => {
                setInput(item);
                search(item);
              }}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      <div className="card card-pad discover-filters">
        <div className="field">
          <label>Tier</label>
          <select className="select" value={tier} onChange={(event) => setTier(event.target.value)}>
            <option value="">Tất cả tier</option>
            {Object.keys(TIER_LABELS).map((item) => (
              <option key={item} value={item}>{TIER_LABELS[item]}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>Ngân sách tối đa / bài</label>
          <input
            className="input"
            type="number"
            placeholder="15000000"
            value={maxPrice}
            onChange={(event) => setMaxPrice(event.target.value)}
          />
        </div>
        <div className="field">
          <label>ER tối thiểu</label>
          <input
            className="input"
            type="number"
            step="0.005"
            placeholder="0.02"
            value={minEr}
            onChange={(event) => setMinEr(event.target.value)}
          />
        </div>
        <div className="discover-count">
          <span className="muted small">Kết quả</span>
          <strong>{filtered.length}</strong>
        </div>
      </div>

      <div className="section-head" style={{ marginTop: 20 }}>
        <div>
          <h2 className="section-title">
            {q.length >= 2 ? `Kết quả cho “${q}”` : 'KOC nổi bật theo điểm phù hợp'}
          </h2>
          <div className="muted small">
            {q.length >= 2
              ? 'Kết quả trong danh mục đang theo dõi. KOC ngoài hệ thống có thể thêm bằng handle.'
              : 'Danh sách gợi ý dựa trên hiệu suất 6 tháng gần nhất.'}
          </div>
        </div>
        <Link className="small muted" to="/kols">Bộ lọc nâng cao →</Link>
      </div>

      {loading ? <Loading rows={6} /> : null}

      {!loading && filtered.length === 0 ? (
        <div className="card">
          <EmptyState
            title="Không có KOC phù hợp"
            hint="Thử nới ngân sách, giảm ER tối thiểu hoặc tìm bằng handle khác."
          />
        </div>
      ) : null}

      <div className="candidate-grid">
        {shown.map((kol) => (
          <KolCard
            key={kol.id}
            kol={kol}
            price={estimateCastPrice(kol.medianViews30, null, brand.cpm)}
            compareLink={`/compare?ids=${kol.id}`}
          />
        ))}
      </div>

      {filtered.length > shown.length ? (
        <div style={{ display: 'flex', justifyContent: 'center', marginTop: 18 }}>
          <button className="btn btn-ghost" onClick={() => setVisible((current) => current + 18)}>
            Xem thêm {Math.min(18, filtered.length - shown.length)} KOC
          </button>
        </div>
      ) : null}
    </div>
  );
}
