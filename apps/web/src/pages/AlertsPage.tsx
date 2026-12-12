import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPatch } from '../api/client';
import type { Alert } from '../types';
import { Badge, EmptyState, ErrorBox, Loading } from '../components/ui';
import { formatDateTime, statusLabel } from '../utils/format';

function severityTone(severity: Alert['severity']): 'red' | 'amber' | 'default' {
  if (severity === 'critical') return 'red';
  if (severity === 'warning') return 'amber';
  return 'default';
}

export function AlertsPage() {
  const queryClient = useQueryClient();
  const alerts = useQuery({
    queryKey: ['alerts'],
    queryFn: () => apiGet<Alert[]>('/alerts?limit=100'),
  });

  const update = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'acknowledged' | 'resolved' }) =>
      apiPatch(`/alerts/${id}`, { status }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['alerts'] }),
  });

  return (
    <div>
      <div className="topbar">
        <div>
          <h1 className="page-title">Cảnh báo</h1>
          <p className="page-sub">Theo dõi KOL tụt hiệu suất, ngừng đăng hoặc lỗi dữ liệu.</p>
        </div>
        <div className="topbar-actions">
          <Badge tone="red">{alerts.data?.filter((alert) => alert.status === 'open').length ?? 0} mở</Badge>
        </div>
      </div>

      {alerts.isLoading ? <Loading rows={5} /> : null}
      {alerts.isError ? <ErrorBox message={(alerts.error as Error).message} /> : null}

      {alerts.data ? (
        alerts.data.length === 0 ? (
          <div className="card">
            <EmptyState title="Không có cảnh báo" hint="Hệ thống đang ổn định." />
          </div>
        ) : (
          <div className="card table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Mức độ</th>
                  <th>Loại</th>
                  <th>Nội dung</th>
                  <th>KOL</th>
                  <th>Trạng thái</th>
                  <th>Thời gian</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {alerts.data.map((alert) => (
                  <tr key={alert.id}>
                    <td>
                      <Badge tone={severityTone(alert.severity)}>{alert.severity}</Badge>
                    </td>
                    <td className="small">{alert.type}</td>
                    <td>{alert.message}</td>
                    <td>
                      {alert.kol_id ? (
                        <Link to={`/kols/${alert.kol_id}`} className="small">
                          Xem KOL
                        </Link>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      <Badge tone={alert.status === 'open' ? 'amber' : 'green'}>
                        {statusLabel(alert.status)}
                      </Badge>
                    </td>
                    <td className="small muted">{formatDateTime(alert.created_at)}</td>
                    <td>
                      {alert.status === 'open' ? (
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            className="btn btn-ghost btn-sm"
                            onClick={() => update.mutate({ id: alert.id, status: 'acknowledged' })}
                          >
                            Đã xem
                          </button>
                          <button
                            className="btn btn-primary btn-sm"
                            onClick={() => update.mutate({ id: alert.id, status: 'resolved' })}
                          >
                            Xử lý
                          </button>
                        </div>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}
    </div>
  );
}
