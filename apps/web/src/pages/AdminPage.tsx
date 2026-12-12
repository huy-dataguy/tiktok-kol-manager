import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost, apiPut } from '../api/client';
import type { SyncStatus } from '../types';
import { Badge, ErrorBox, Loading } from '../components/ui';
import { ImportKolModal } from '../components/ImportKolModal';
import { AddKolModal } from '../components/AddKolModal';
import { timeAgo } from '../utils/format';

interface Scoring {
  weights: {
    er: number;
    medianViews: number;
    growth: number;
    consistency: number;
    cadence: number;
  };
  minViewsForScore: number;
}

export function AdminPage() {
  const queryClient = useQueryClient();
  const [scoring, setScoring] = useState<Scoring | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [showAdd, setShowAdd] = useState(false);

  const sync = useQuery({
    queryKey: ['sync-status'],
    queryFn: () => apiGet<SyncStatus>('/sync/status'),
    refetchInterval: 30_000,
  });

  const scoringQuery = useQuery({
    queryKey: ['scoring'],
    queryFn: () => apiGet<Scoring>('/settings/scoring'),
  });

  useEffect(() => {
    if (scoringQuery.data) setScoring(scoringQuery.data);
  }, [scoringQuery.data]);

  const run = useMutation({
    mutationFn: (job: string) => apiPost('/sync/run', { job }),
    onSuccess: () => {
      setMessage('Đã đưa job vào hàng đợi.');
      void queryClient.invalidateQueries({ queryKey: ['sync-status'] });
    },
    onError: (error) => setMessage(error instanceof Error ? error.message : 'Không chạy được sync'),
  });

  const saveScoring = useMutation({
    mutationFn: (payload: Scoring) => apiPut('/settings/scoring', payload),
    onSuccess: () => {
      setMessage('Đã lưu cấu hình scoring.');
      void queryClient.invalidateQueries({ queryKey: ['scoring'] });
    },
    onError: (error) => setMessage(error instanceof Error ? error.message : 'Không lưu được scoring'),
  });

  const totalWeight = scoring
    ? Object.values(scoring.weights).reduce((sum, value) => sum + value, 0)
    : 0;

  return (
    <div>
      <div className="topbar">
        <div>
          <div className="eyebrow" style={{ color: 'var(--red)' }}>Khu vực nội bộ</div>
          <h1 className="page-title" style={{ marginTop: 4 }}>Vận hành dữ liệu</h1>
          <p className="page-sub">
            Đồng bộ nguồn, nhập danh sách KOC và cấu hình scoring. Chỉ admin thấy trang này —
            brand team không cần dùng.
          </p>
        </div>
        <div className="topbar-actions">
          <button className="btn btn-ghost" onClick={() => setShowImport(true)}>Import CSV</button>
          <button className="btn btn-primary" onClick={() => setShowAdd(true)}>+ Thêm KOC</button>
        </div>
      </div>

      {message ? <div className="banner">{message}</div> : null}

      {sync.isLoading ? <Loading rows={4} /> : null}
      {sync.isError ? <ErrorBox message={(sync.error as Error).message} /> : null}

      {sync.data ? (
        <>
          <div className="grid grid-4">
            <div className="card card-pad">
              <div className="kpi-label">DTK database</div>
              <div className="kpi-value" style={{ fontSize: 20 }}>
                <Badge tone={sync.data.dtkDatabase === 'ok' ? 'green' : 'red'}>
                  {sync.data.dtkDatabase}
                </Badge>
              </div>
              <div className="kpi-delta">Lag: {sync.data.lagSeconds ?? '—'} giây</div>
            </div>
            <div className="card card-pad">
              <div className="kpi-label">Watchlist</div>
              <div className="kpi-value" style={{ fontSize: 20 }}>
                {sync.data.watchlist.total}
              </div>
              <div className="kpi-delta">{sync.data.watchlist.failing} entry lỗi</div>
            </div>
            <div className="card card-pad">
              <div className="kpi-label">Snapshots</div>
              <div className="kpi-value" style={{ fontSize: 20 }}>
                <Badge tone={sync.data.snapshots?.status === 'ok' ? 'green' : 'amber'}>
                  {sync.data.snapshots?.status ?? 'idle'}
                </Badge>
              </div>
              <div className="kpi-delta">{timeAgo(sync.data.snapshots?.last_ok_at ?? null)}</div>
            </div>
            <div className="card card-pad">
              <div className="kpi-label">Metrics</div>
              <div className="kpi-value" style={{ fontSize: 20 }}>
                <Badge tone={sync.data.metrics?.status === 'ok' ? 'green' : 'amber'}>
                  {sync.data.metrics?.status ?? 'idle'}
                </Badge>
              </div>
              <div className="kpi-delta">{timeAgo(sync.data.metrics?.last_ok_at ?? null)}</div>
            </div>
          </div>

          <div className="card card-pad section">
            <div className="section-head">
              <h2 className="section-title">Chạy sync thủ công</h2>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn btn-ghost" onClick={() => run.mutate('archive')} disabled={run.isPending}>
                Sync archive
              </button>
              <button className="btn btn-ghost" onClick={() => run.mutate('snapshots')} disabled={run.isPending}>
                Sync snapshots
              </button>
              <button className="btn btn-ghost" onClick={() => run.mutate('metrics')} disabled={run.isPending}>
                Tính metrics
              </button>
              <button className="btn btn-primary" onClick={() => run.mutate('all')} disabled={run.isPending}>
                Chạy tất cả
              </button>
            </div>
            <div className="muted small" style={{ marginTop: 10 }}>
              Trên Vercel scheduler đang tắt — chạy tay tại đây hoặc gọi cron từ ngoài. Khi chạy local, archive/snapshots tự chạy mỗi 15 phút.
            </div>
          </div>

          {sync.data.watchlist.entries.length > 0 ? (
            <div className="card table-wrap section">
              <div className="card-pad" style={{ paddingBottom: 0 }}>
                <h2 className="section-title">Watchlist đang lỗi</h2>
              </div>
              <table>
                <thead>
                  <tr>
                    <th>Target</th>
                    <th>Label</th>
                    <th>Lỗi</th>
                    <th>Fail streak</th>
                  </tr>
                </thead>
                <tbody>
                  {sync.data.watchlist.entries.map((entry) => (
                    <tr key={entry.id}>
                      <td className="small">{entry.targetId.slice(0, 18)}…</td>
                      <td>{entry.label ?? '—'}</td>
                      <td className="small">{entry.lastError ?? '—'}</td>
                      <td>
                        <Badge tone="red">{entry.consecutiveFailures}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </>
      ) : null}

      <div className="card card-pad section">
        <div className="section-head">
          <h2 className="section-title">Scoring weights</h2>
          <Badge tone={Math.abs(totalWeight - 1) < 0.01 ? 'green' : 'amber'}>
            Tổng: {totalWeight.toFixed(2)}
          </Badge>
        </div>

        {scoring ? (
          <div className="grid grid-2">
            {(
              [
                ['er', 'Engagement rate'],
                ['medianViews', 'Median views'],
                ['growth', 'Growth'],
                ['consistency', 'Consistency'],
                ['cadence', 'Posting cadence'],
              ] as const
            ).map(([key, label]) => (
              <div className="field" key={key}>
                <label>
                  {label} ({Math.round(scoring.weights[key] * 100)}%)
                </label>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={scoring.weights[key]}
                  onChange={(event) =>
                    setScoring({
                      ...scoring,
                      weights: { ...scoring.weights, [key]: Number(event.target.value) },
                    })
                  }
                />
              </div>
            ))}
            <div className="field">
              <label>Min views để tính score</label>
              <input
                className="input"
                type="number"
                value={scoring.minViewsForScore}
                onChange={(event) =>
                  setScoring({ ...scoring, minViewsForScore: Number(event.target.value) })
                }
              />
            </div>
          </div>
        ) : (
          <div className="muted">Chưa tải được cấu hình scoring.</div>
        )}

        <div className="modal-actions">
          <button
            className="btn btn-primary"
            disabled={!scoring || saveScoring.isPending}
            onClick={() => scoring && saveScoring.mutate(scoring)}
          >
            Lưu scoring
          </button>
        </div>
      </div>

      {showImport ? <ImportKolModal onClose={() => setShowImport(false)} /> : null}
      {showAdd ? <AddKolModal onClose={() => setShowAdd(false)} /> : null}
    </div>
  );
}
