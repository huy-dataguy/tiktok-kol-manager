export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}B`;
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return String(Math.round(value));
}

export function formatPercent(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return `${(value * 100).toFixed(digits)}%`;
}

export function formatDelta(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const sign = value > 0 ? '+' : '';
  return `${sign}${(value * 100).toFixed(1)}%`;
}

export function formatMoney(value: number | string | null | undefined, currency = 'VND'): string {
  if (value === null || value === undefined || value === '') return '—';
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency }).format(number);
}

/** Compact money for KPI cards: 450 tr, 1,2 tỷ. */
export function formatMoneyShort(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(abs >= 10_000_000_000 ? 0 : 1)} tỷ`;
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1)} tr`;
  if (abs >= 1_000) return `${(value / 1_000).toFixed(0)}K`;
  return String(Math.round(value));
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function timeAgo(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const seconds = Math.max(0, Math.round((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return `${seconds} giây trước`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} ngày trước`;
  return formatDate(date);
}

export function initials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export type MaturityTone = 'default' | 'green' | 'amber' | 'red' | 'brand';

export function dataMaturity(
  firstSeenAt: string | Date | null | undefined,
): { label: string; tone: MaturityTone; days: number | null } {
  if (!firstSeenAt) return { label: 'unknown', tone: 'default', days: null };
  const date = firstSeenAt instanceof Date ? firstSeenAt : new Date(firstSeenAt);
  if (Number.isNaN(date.getTime())) return { label: 'unknown', tone: 'default', days: null };
  const days = Math.max(0, Math.floor((Date.now() - date.getTime()) / 86_400_000));
  if (days < 30) return { label: 'Chưa đủ dữ liệu', tone: 'amber', days };
  if (days < 90) return { label: 'Tạm thời', tone: 'amber', days };
  if (days < 180) return { label: 'Ổn định', tone: 'green', days };
  if (days < 365) return { label: 'Đáng tin cậy', tone: 'green', days };
  return { label: 'Trên 1 năm', tone: 'brand', days };
}

export function statusLabel(status: string): string {
  const map: Record<string, string> = {
    active: 'Đang hoạt động',
    paused: 'Tạm dừng',
    archived: 'Lưu trữ',
    pending_resolve: 'Chờ resolve',
    prospect: 'Prospect',
    contacted: 'Đã liên hệ',
    negotiating: 'Đàm phán',
    booked: 'Đã book',
    completed: 'Hoàn thành',
    cancelled: 'Huỷ',
    draft: 'Nháp',
    open: 'Mở',
    acknowledged: 'Đã xem',
    resolved: 'Đã xử lý',
  };
  return map[status] ?? status;
}
