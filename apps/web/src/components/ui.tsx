import type { ReactNode } from 'react';
import { formatDelta, initials } from '../utils/format';

export function Badge({
  children,
  tone = 'default',
}: {
  children: ReactNode;
  tone?: 'default' | 'green' | 'amber' | 'red' | 'brand';
}) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function Avatar({
  src,
  name,
  size = 'normal',
}: {
  src?: string | null;
  name: string;
  size?: 'normal' | 'detail';
}) {
  return (
    <div className={`avatar ${size === 'detail' ? 'detail-avatar' : ''}`}>
      {src ? <img src={src} alt={name} /> : initials(name)}
    </div>
  );
}

export function Growth({ value }: { value: number | null | undefined }) {
  if (value === null || value === undefined) return <span className="muted">—</span>;
  const className = value > 0 ? 'growth-up' : value < 0 ? 'growth-down' : 'muted';
  return <span className={className}>{formatDelta(value)}</span>;
}

export function KpiCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
}) {
  return (
    <div className="card card-pad">
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{value}</div>
      {hint ? <div className="kpi-delta">{hint}</div> : null}
    </div>
  );
}

export function Loading({ rows = 4 }: { rows?: number }) {
  return (
    <div className="card card-pad">
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className="skeleton"
          style={{ height: 18, marginBottom: 12, width: `${90 - index * 8}%` }}
        />
      ))}
    </div>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="banner banner-error">
      <strong>Lỗi: </strong>
      {message}
      {onRetry ? (
        <button className="btn btn-ghost btn-sm" style={{ marginLeft: 12 }} onClick={onRetry}>
          Thử lại
        </button>
      ) : null}
    </div>
  );
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="empty">
      <div style={{ fontSize: 16, fontWeight: 700, color: '#344054' }}>{title}</div>
      {hint ? <div style={{ marginTop: 6 }}>{hint}</div> : null}
    </div>
  );
}

export function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(event) => event.stopPropagation()}>
        <div className="modal-head">
          <h2 className="modal-title">{title}</h2>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>
            Đóng
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
