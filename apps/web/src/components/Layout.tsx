import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiGetPage } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { useBrand } from '../brand/BrandProvider';
import type { KolSummary } from '../types';
import { Avatar } from './ui';

type IconName = 'grid' | 'search' | 'star' | 'scale' | 'megaphone' | 'calendar' | 'bell' | 'gear' | 'database';

function Icon({ name }: { name: IconName }) {
  const paths: Record<IconName, string> = {
    grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
    search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
    star: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z',
    scale: 'M12 4v16M5 8l-3 6h6zM19 8l-3 6h6zM4 8h16',
    megaphone: 'M4 10v4h3l7 4V6l-7 4H4zM18 9a3 3 0 0 1 0 6',
    calendar: 'M4 6h16v14H4zM8 3v4M16 3v4M4 10h16',
    bell: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4l2-2zM10 20a2 2 0 0 0 4 0',
    gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19.4 13a7.6 7.6 0 0 0 0-2l2-1.5-2-3.4-2.3 1a7.6 7.6 0 0 0-1.7-1L15 3.5h-4l-.4 2.6a7.6 7.6 0 0 0-1.7 1l-2.3-1-2 3.4L6.6 11a7.6 7.6 0 0 0 0 2l-2 1.5 2 3.4 2.3-1a7.6 7.6 0 0 0 1.7 1l.4 2.6h4l.4-2.6a7.6 7.6 0 0 0 1.7-1l2.3 1 2-3.4z',
    database: 'M12 4c4.4 0 8 1.1 8 2.5S16.4 9 12 9 4 7.9 4 6.5 7.6 4 12 4zM4 6.5v5C4 12.9 7.6 14 12 14s8-1.1 8-2.5v-5M4 11.5v5C4 17.9 7.6 19 12 19s8-1.1 8-2.5v-5',
  };
  return (
    <svg className="nav-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={paths[name]} />
    </svg>
  );
}

const GROUPS = [
  {
    label: 'Làm việc',
    items: [
      { to: '/', label: 'Tổng quan', icon: 'grid' as IconName, end: true },
      { to: '/discovery', label: 'Khám phá KOC', icon: 'search' as IconName },
      { to: '/shortlist', label: 'Shortlist', icon: 'star' as IconName, badge: 'shortlist' },
      { to: '/compare', label: 'So sánh', icon: 'scale' as IconName },
    ],
  },
  {
    label: 'Chiến dịch',
    items: [
      { to: '/campaigns', label: 'Chiến dịch', icon: 'megaphone' as IconName },
      { to: '/bookings', label: 'Booking', icon: 'calendar' as IconName },
      { to: '/alerts', label: 'Tín hiệu KOC', icon: 'bell' as IconName },
    ],
  },
];

export function Layout() {
  const { user, logout } = useAuth();
  const { brand } = useBrand();
  const navigate = useNavigate();

  const shortlistCount = useQuery({
    queryKey: ['shortlist-count'],
    queryFn: () => apiGetPage<KolSummary[]>('/kols?shortlisted=true&limit=1'),
    staleTime: 60_000,
    retry: false,
  });
  const shortlistTotal = shortlistCount.data?.meta.total ?? 0;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">G</div>
          <div>
            <div className="brand-name">Glowbase</div>
            <div className="brand-sub">Beauty KOC workspace</div>
          </div>
        </div>

        <div className="workspace-card">
          <div className="workspace-label">Thương hiệu</div>
          <div className="workspace-name">{brand.name}</div>
          <div className="workspace-meta">{brand.category} · CPM {new Intl.NumberFormat('vi-VN').format(brand.cpm)}đ</div>
        </div>

        <nav className="nav">
          {GROUPS.map((group) => (
            <div className="nav-group" key={group.label}>
              <div className="nav-group-label">{group.label}</div>
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                >
                  <Icon name={item.icon} />
                  <span style={{ flex: 1 }}>{item.label}</span>
                  {item.badge === 'shortlist' && shortlistTotal > 0 ? (
                    <span className="nav-badge">{shortlistTotal}</span>
                  ) : null}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <NavLink to="/settings" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            <Icon name="gear" />
            <span style={{ flex: 1 }}>Cài đặt</span>
          </NavLink>
          {user?.role === 'admin' ? (
            <NavLink to="/admin" className={({ isActive }) => `nav-item nav-item-muted ${isActive ? 'active' : ''}`}>
              <Icon name="database" />
              <span style={{ flex: 1 }}>Vận hành dữ liệu</span>
            </NavLink>
          ) : null}
          {user ? (
            <div className="user-chip">
              <Avatar name={user.displayName} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ color: '#fff', fontWeight: 600, fontSize: 12 }}>{user.displayName}</div>
                <div style={{ fontSize: 11 }}>{user.email}</div>
              </div>
            </div>
          ) : null}
          <button
            className="btn btn-ghost btn-sm sidebar-logout"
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
