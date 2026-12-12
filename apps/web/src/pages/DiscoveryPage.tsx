import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost } from '../api/client';
import type { DiscoveryExternalItem, DiscoveryResponse } from '../types';
import { Avatar, Badge, EmptyState, ErrorBox, Loading } from '../components/ui';
import { formatNumber, formatPercent } from '../utils/format';

const SUGGESTIONS = ['son kem', 'skincare', 'review mỹ phẩm', 'makeup', 'livestream beauty'];

function AddExternalButton({ item }: { item: DiscoveryExternalItem }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const mutation = useMutation({
    mutationFn: () =>
      apiPost<{ kol: { id: string; nickname: string }; warnings: string[] }>('/kols', {
        input: item.handle ? `@${item.handle}` : item.webUrl || item.secUid,
        autoWatch: true,
        backfillPages: 0,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['discovery'] });
      void queryClient.invalidateQueries({ queryKey: ['kols'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => setError(err instanceof Error ? err.message : 'Không thêm được KOL'),
  });

  if (item.tracked) {
    return item.kolId ? (
      <Link className="btn btn-sm btn-ghost" to={`/kols/${item.kolId}`}>
        Đã theo dõi · Xem hồ sơ
      </Link>
    ) : (
      <Badge tone="green">Đã theo dõi</Badge>
    );
  }

  return (
    <div>
      <button
        className="btn btn-sm btn-primary"
        disabled={mutation.isPending}
        onClick={() => {
          setError(null);
          mutation.mutate();
        }}
      >
        {mutation.isPending ? 'Đang thêm...' : 'Thêm & theo dõi'}
      </button>
      {error ? (
        <div className="muted small" style={{ color: 'var(--red)', marginTop: 6 }}>
          {error}
        </div>
      ) : null}
    </div>
  );
}

export function DiscoveryPage() {
  const [params, setParams] = useSearchParams();
  const q = (params.get('q') ?? '').trim();
  const [input, setInput] = useState(params.get('q') ?? '');

  const discovery = useQuery({
    queryKey: ['discovery', q],
    queryFn: () =>
      apiGet<DiscoveryResponse>(`/discovery/search?q=${encodeURIComponent(q)}&limit=20`),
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

  const local = discovery.data?.local ?? [];
  const external = discovery.data?.tiktok ?? [];
  const warnings = discovery.data?.warnings ?? [];

  return (
    <div>
      <div className="topbar">
        <div>
          <h1 className="page-title">Tìm KOC</h1>
          <p className="page-sub">
            Tìm người bán hàng theo sản phẩm, ngành hàng, tên hoặc handle — rồi đưa vào danh sách
            theo dõi.
          </p>
        </div>
      </div>

      <div className="card card-pad" style={{ marginBottom: 18 }}>
        <form onSubmit={submit} style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <input
            className="input"
            style={{ flex: '1 1 420px' }}
            placeholder="Ví dụ: son kem, skincare, review mỹ phẩm, @bethibang..."
            value={input}
            onChange={(event) => setInput(event.target.value)}
          />
          <button className="btn btn-primary" disabled={input.trim().length < 2}>
            Tìm KOC
          </button>
        </form>
        <div className="muted small" style={{ marginTop: 10 }}>
          Gợi ý:{' '}
          {SUGGESTIONS.map((item) => (
            <button
              key={item}
              className="btn btn-sm btn-ghost"
              style={{ marginRight: 6, marginTop: 4 }}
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

      {q.length < 2 ? (
        <div className="card card-pad">
          <EmptyState
            title="Nhập từ khoá để bắt đầu"
            hint="Hệ thống tìm trong KOL bạn đã theo dõi trước, sau đó tìm thêm trên TikTok qua dtk."
          />
        </div>
      ) : null}

      {warnings.length > 0 ? (
        <div className="banner" style={{ marginBottom: 14 }}>
          {warnings.map((warning) => (
            <div key={warning}>{warning}</div>
          ))}
        </div>
      ) : null}

      {discovery.isLoading ? <Loading rows={4} /> : null}
      {discovery.isError ? (
        <ErrorBox
          message={(discovery.error as Error).message}
          onRetry={() => void discovery.refetch()}
        />
      ) : null}

      {discovery.data ? (
        <>
          <div className="section-head">
            <h2 className="section-title">Trong dữ liệu của bạn</h2>
            <span className="muted small">{local.length} kết quả</span>
          </div>
          {local.length === 0 ? (
            <div className="card card-pad muted" style={{ marginBottom: 18 }}>
              Chưa có KOL nào trong dữ liệu khớp từ khoá này.
            </div>
          ) : (
            <div className="candidate-grid" style={{ marginBottom: 22 }}>
              {local.map((item) => (
                <div key={item.id} className="card card-pad candidate-card">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <Avatar src={item.avatarUrl} name={item.nickname} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <Link to={`/kols/${item.id}`} style={{ fontWeight: 700 }}>
                        {item.nickname}
                      </Link>
                      <div className="muted small">@{item.handle ?? '—'}</div>
                    </div>
                    {item.niche ? <Badge tone="brand">{item.niche}</Badge> : null}
                  </div>
                  <div className="candidate-stats">
                    <div>
                      <div className="muted small">Followers</div>
                      <strong>{formatNumber(item.followers)}</strong>
                    </div>
                    <div>
                      <div className="muted small">Median views</div>
                      <strong>{formatNumber(item.medianViews30)}</strong>
                    </div>
                    <div>
                      <div className="muted small">ER 30d</div>
                      <strong>{formatPercent(item.erMedian30)}</strong>
                    </div>
                    <div>
                      <div className="muted small">Score</div>
                      <strong>{item.score === null ? '—' : item.score.toFixed(1)}</strong>
                    </div>
                  </div>
                  <Link className="btn btn-sm btn-ghost" to={`/kols/${item.id}`}>
                    Xem hồ sơ
                  </Link>
                </div>
              ))}
            </div>
          )}

          <div className="section-head">
            <h2 className="section-title">Trên TikTok</h2>
            <span className="muted small">
              {external.length} kết quả · tối đa 10 tài khoản mỗi từ khoá
            </span>
          </div>
          {external.length === 0 ? (
            <div className="card card-pad muted">
              Không tìm thấy tài khoản mới. Thử từ khoá khác hoặc thêm handle trực tiếp ở trang
              KOL/KOC.
            </div>
          ) : (
            <div className="candidate-grid">
              {external.map((item) => (
                <div key={item.secUid} className="card card-pad candidate-card">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <Avatar src={item.avatarUrl} name={item.nickname} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontWeight: 700 }}>
                        {item.nickname} {item.verified ? '✓' : ''}
                      </div>
                      <div className="muted small">@{item.handle ?? '—'}</div>
                    </div>
                    {item.tracked ? <Badge tone="green">Đã theo dõi</Badge> : null}
                  </div>
                  <div className="muted small" style={{ minHeight: 34, overflow: 'hidden' }}>
                    {item.bio || 'Chưa có bio.'}
                  </div>
                  <div className="candidate-stats">
                    <div>
                      <div className="muted small">Followers</div>
                      <strong>{formatNumber(item.followers)}</strong>
                    </div>
                    <div>
                      <div className="muted small">Tổng tim</div>
                      <strong>{formatNumber(item.totalLikes)}</strong>
                    </div>
                  </div>
                  <AddExternalButton item={item} />
                </div>
              ))}
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
