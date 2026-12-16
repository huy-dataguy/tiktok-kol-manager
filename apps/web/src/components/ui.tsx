import React, { useState } from 'react';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Info,
  Package,
  RefreshCw,
} from 'lucide-react';
import type { DataStatus } from '../shared/types';

export function CreatorAvatar({
  src,
  name,
  size = 'md',
}: {
  src: string | null;
  name: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  const [failed, setFailed] = useState(false);

  const dims: Record<'sm' | 'md' | 'lg' | 'xl', string> = {
    sm: 'w-8 h-8 text-xs',
    md: 'w-10 h-10 text-sm',
    lg: 'w-14 h-14 text-base',
    xl: 'w-20 h-20 text-xl',
  };

  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  const palettes = [
    'bg-[#E6EEF8] text-[#1E3A5F]',
    'bg-[#EAEFF5] text-[#0F2942]',
    'bg-[#E8F1EE] text-[#1B4332]',
    'bg-[#F1ECE6] text-[#4A3728]',
    'bg-[#ECECF6] text-[#2D2A5E]',
  ];
  const colorIndex =
    name.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % palettes.length;

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={`Ảnh đại diện ${name}`}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${dims[size]} rounded-full object-cover shrink-0 border border-slate-200 bg-slate-100`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${dims[size]} ${palettes[colorIndex]} rounded-full shrink-0 border border-slate-200/80 flex items-center justify-center font-semibold tracking-tight select-none`}
    >
      {initials || '?'}
    </div>
  );
}

export function ProductThumbnail({
  src,
  name,
  category,
}: {
  src: string | null;
  name: string;
  category: string;
}) {
  const [failed, setFailed] = useState(false);

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-11 h-11 rounded-md object-cover shrink-0 border border-slate-200 bg-slate-50"
      />
    );
  }

  return (
    <div
      aria-label={`${name} (${category})`}
      className="w-11 h-11 rounded-md shrink-0 border border-slate-200 bg-slate-100 text-slate-500 flex items-center justify-center"
    >
      <Package className="w-4 h-4" />
    </div>
  );
}

export function MetricTooltip({ label, formula }: { label: string; formula: string }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-flex items-center">
      <button
        type="button"
        aria-label={`Định nghĩa chỉ số ${label}`}
        onClick={() => setOpen((v) => !v)}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onBlur={() => setOpen(false)}
        className="text-slate-400 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded p-0.5 transition-colors"
      >
        <Info className="w-3.5 h-3.5" />
      </button>
      {open && (
        <span
          role="tooltip"
          className="absolute z-30 bottom-full left-1/2 -translate-x-1/2 mb-2 w-60 rounded-md bg-[#0B1628] text-slate-100 text-xs leading-relaxed p-2.5 shadow-lg pointer-events-none"
        >
          <span className="block font-semibold text-white mb-0.5">{label}</span>
          <span className="block text-slate-300">{formula}</span>
        </span>
      )}
    </span>
  );
}

export function MetricCard({
  label,
  value,
  subtext,
  tooltip,
  unavailable,
  trend,
}: {
  label: string;
  value: string;
  subtext?: string;
  tooltip?: string;
  unavailable?: boolean;
  trend?: { text: string; direction: 'up' | 'down' | 'neutral' } | null;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col justify-between min-h-[104px]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-500 truncate">{label}</span>
        {tooltip && <MetricTooltip label={label} formula={tooltip} />}
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-2">
        <span
          className={`font-mono tabular-nums text-2xl font-semibold tracking-tight ${
            unavailable ? 'text-slate-400' : 'text-slate-900'
          }`}
        >
          {unavailable ? '—' : value}
        </span>
        {trend && (
          <span
            className={`font-mono tabular-nums text-xs font-medium ${
              trend.direction === 'up'
                ? 'text-emerald-700'
                : trend.direction === 'down'
                  ? 'text-red-700'
                  : 'text-slate-500'
            }`}
          >
            {trend.direction === 'up' ? '▲ ' : trend.direction === 'down' ? '▼ ' : ''}
            {trend.text}
          </span>
        )}
      </div>
      {subtext && <p className="mt-1.5 text-xs text-slate-500 truncate">{subtext}</p>}
    </div>
  );
}

export function SectionCard({
  title,
  subtitle,
  action,
  children,
  className = '',
  noPadding = false,
}: {
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  noPadding?: boolean;
}) {
  return (
    <section className={`bg-white border border-slate-200 rounded-lg ${className}`}>
      {(title || action) && (
        <div className="px-5 py-4 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
          <div>
            {title && <h2 className="text-sm font-semibold text-slate-900">{title}</h2>}
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          {action && <div className="flex items-center gap-2 shrink-0">{action}</div>}
        </div>
      )}
      <div className={noPadding ? '' : 'p-5'}>{children}</div>
    </section>
  );
}

export function DataStatusText({ status }: { status: DataStatus | 'requires_collection' }) {
  const map: Record<string, { label: string; cls: string }> = {
    available: { label: 'Khả dụng', cls: 'text-emerald-700' },
    partial: { label: 'Hỗ trợ một phần', cls: 'text-amber-700' },
    not_collected: { label: 'Chưa thu thập', cls: 'text-slate-500' },
    requires_collection: { label: 'Cần thu thập thêm', cls: 'text-amber-700' },
    unsupported: { label: 'Chưa hỗ trợ', cls: 'text-red-700' },
    stale: { label: 'Dữ liệu cũ (>7 ngày)', cls: 'text-amber-700' },
    failed: { label: 'Thu thập lỗi', cls: 'text-red-700' },
  };
  const info = map[status] ?? { label: status, cls: 'text-slate-500' };
  return <span className={`text-xs font-medium ${info.cls}`}>{info.label}</span>;
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="py-12 px-6 text-center max-w-md mx-auto">
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">{description}</p>
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="bg-red-50/70 border border-red-200 rounded-lg p-5 flex items-start justify-between gap-4"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
        <div>
          <h3 className="text-sm font-semibold text-red-900">Không thể tải dữ liệu</h3>
          <p className="text-xs text-red-700 mt-0.5">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-800 bg-white border border-red-200 rounded-md hover:bg-red-50 transition-colors whitespace-nowrap shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Thử lại
        </button>
      )}
    </div>
  );
}

export function TableSkeleton({ rows = 6, cols = 6 }: { rows?: number; cols?: number }) {
  return (
    <div className="divide-y divide-slate-100" aria-busy="true" aria-label="Đang tải dữ liệu">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="px-5 py-3.5 flex items-center gap-4">
          {Array.from({ length: cols }).map((__, c) => (
            <div
              key={c}
              className={`h-4 rounded bg-slate-100 animate-pulse ${
                c === 0 ? 'w-44' : 'flex-1 max-w-[110px]'
              }`}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export function PaginationBar({
  page,
  totalPages,
  total,
  pageSize,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
  onPageChange: (nextPage: number) => void;
}) {
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);

  return (
    <div className="px-5 py-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
      <span className="font-mono tabular-nums">
        Hiển thị {from}–{to} / {total}
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          aria-label="Trang trước"
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          Trước
        </button>
        <span className="px-2.5 font-mono tabular-nums text-slate-700">
          Trang {page} / {totalPages}
        </span>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          aria-label="Trang sau"
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
        >
          Sau
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

export function downloadCsvBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
