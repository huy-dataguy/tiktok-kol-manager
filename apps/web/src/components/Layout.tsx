import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiGet } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import type { SyncStatus } from '../types';
import { Avatar } from './ui';

const NAV = [
  { to: '/', label: 'Tổng quan', icon: '▦', end: true },
  { to: '/discovery', label: 'Tìm KOC', icon: '⌕' },
  { to: '/kols', label: 'Danh sách KOC', icon: '◎' },
  { to: '/compare', label: 'So sánh', icon: '⇄' },
  { to: '/bookings', label: 'Booking', icon: '▤' },
  { to: '/campaigns', label: 'Chiến dịch', icon: '◇' },
  { to: '/alerts', label: 'Cảnh báo', icon: '!' },
  { to: '/settings', label: 'Cài đặt', icon: '⚙' },
];

export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const sync = useQuery({
    queryKey: ['sync-status'],
    queryFn: () => apiGet<SyncStatus>('/sync/status'),
    refetchInterval: 60_000,
    retry: false,
  });

  const syncOk = sync.data?.dtkDatabase === 'ok' && (sync.data?.watchlist.failing ?? 0) === 0;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">K</div>
          <div>
            <div className="brand-name">KOL Intel</div>
            <div className="brand-sub">TikTok tracking</div>
          </div>
        </div>

        <nav className="nav">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            >
              <span className="nav-icon">{item.icon}</span>
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: syncOk ? '#32d583' : '#fdb022',
                display: 'inline-block',
              }}
            />
            {sync.isLoading
              ? 'Đang kiểm tra sync...'
              : syncOk
                ? 'Data engine ổn định'
                : 'Data engine cần kiểm tra'}
          </div>
          {user ? (
            <div className="user-chip">
              <Avatar name={user.displayName} />
              <div style={{ minWidth: 0 }}>
                <div style={{ color: '#fff', fontWeight: 600, fontSize: 12 }}>{user.displayName}</div>
                <div style={{ fontSize: 11 }}>{user.role}</div>
              </div>
            </div>
          ) : null}
          <button
            className="btn btn-ghost btn-sm"
            onClick={async () => {
              await logout();
              navigate('/login');
            }}
          >
            Đăng xuất
          </button>
        </div>
      </aside>

      <main className="main">
        <Outlet />
      </main>
    </div>
  );
}
