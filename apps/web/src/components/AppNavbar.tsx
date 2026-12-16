import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  BriefcaseBusiness,
  CalendarCheck,
  BellRing,
  ChartNoAxesCombined,
  Compass,
  Database,
  GitCompare,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Sparkles,
  User,
  X,
  Zap,
} from 'lucide-react';
import {
  isNavItemActive,
  PRIMARY_NAV_ITEMS,
  type NavIconName,
  type PrimaryNavItem,
} from '../config/navigation';

const ICON_MAP: Record<NavIconName, React.ComponentType<{ className?: string; strokeWidth?: number }>> = {
  LayoutDashboard,
  Compass,
  BriefcaseBusiness,
  CalendarCheck,
  BellRing,
  ChartNoAxesCombined,
  Bookmark,
  Sparkles,
  Database,
};

export interface AppNavbarProps {
  currentPathname: string;
  onNavigate: (path: string) => void;
  onCreateCampaign: () => void;
  onLogout: () => void;
  userName?: string;
  userEmail?: string;
}

function BrandMark() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="28" height="28" rx="7" fill="white" fillOpacity="0.1" />
      <rect
        x="0.5"
        y="0.5"
        width="27"
        height="27"
        rx="6.5"
        stroke="white"
        strokeOpacity="0.18"
      />
      <path
        d="M6.5 16.5H10L12.5 9.5L15.75 18.5L18.25 13.5H21.5"
        stroke="white"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="21.5" cy="13.5" r="2" fill="#3B82F6" />
    </svg>
  );
}

export function AppNavbar({
  currentPathname,
  onNavigate,
  onCreateCampaign,
  onLogout,
  userName = 'Chuyên viên phân tích',
  userEmail = 'analytics@creatorpulse.vn',
}: AppNavbarProps) {
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  const profileContainerRef = useRef<HTMLDivElement>(null);
  const profileButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!profileMenuOpen) return;
    function handlePointerDown(event: MouseEvent) {
      if (
        profileContainerRef.current &&
        !profileContainerRef.current.contains(event.target as Node)
      ) {
        setProfileMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [profileMenuOpen]);

  useEffect(() => {
    if (!profileMenuOpen && !mobileDrawerOpen && !profileModalOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        if (profileMenuOpen) {
          setProfileMenuOpen(false);
          profileButtonRef.current?.focus();
        }
        if (mobileDrawerOpen) {
          setMobileDrawerOpen(false);
        }
        if (profileModalOpen) {
          setProfileModalOpen(false);
        }
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [profileMenuOpen, mobileDrawerOpen, profileModalOpen]);

  function handleLinkClick(event: React.MouseEvent<HTMLAnchorElement>, path: string) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }
    event.preventDefault();
    setMobileDrawerOpen(false);
    setProfileMenuOpen(false);
    onNavigate(path);
  }

  function renderNavItem(item: PrimaryNavItem) {
    const Icon = ICON_MAP[item.icon];
    const active = isNavItemActive(item, currentPathname);

    return (
      <a
        key={item.key}
        href={item.path}
        onClick={(e) => handleLinkClick(e, item.path)}
        aria-current={active ? 'page' : undefined}
        title={item.description}
        className={`group relative flex flex-col items-center justify-center gap-1.5 h-full px-2 xl:px-3.5 transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-400/70 ${
          active
            ? 'text-white bg-gradient-to-b from-[#3B82F6]/[0.16] via-[#3B82F6]/[0.05] to-transparent'
            : 'text-[#94A3B8] hover:text-[#E2E8F0]'
        }`}
      >
        {active && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0 inset-x-2 h-[2.5px] rounded-b-full bg-[#3B82F6] shadow-[0_2px_12px_rgba(59,130,246,0.9)]"
          />
        )}
        <Icon
          strokeWidth={active ? 2 : 1.75}
          className={`w-[19px] h-[19px] shrink-0 transition-colors duration-150 ${
            active ? 'text-white' : 'text-[#8B9BB4] group-hover:text-[#E2E8F0]'
          }`}
        />
        <span className="hidden xl:inline text-[12px] font-medium leading-none tracking-[0.005em]">
          {item.label}
        </span>
        <span className="xl:hidden text-[11px] font-medium leading-none">
          {item.compactLabel}
        </span>
      </a>
    );
  }

  return (
    <>
      <header className="sticky top-0 z-40 w-full bg-[#1B2638] border-b border-white/[0.08] shadow-[0_2px_12px_rgba(10,18,32,0.22)]">
        <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 xl:px-8 h-16 lg:h-[82px] flex items-center justify-between gap-3 xl:gap-6">
          {/* Trái — Thương hiệu */}
          <a
            href="/"
            onClick={(e) => handleLinkClick(e, '/')}
            aria-label="CreatorPulse — Về trang Tổng quan"
            className="flex items-center gap-2.5 shrink-0 py-1 pr-1 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70"
          >
            <BrandMark />
            <span className="font-display text-[19px] font-bold tracking-tight text-white leading-none whitespace-nowrap">
              CreatorPulse
            </span>
          </a>

          {/* Giữa — Điều hướng chính */}
          <nav
            aria-label="Điều hướng chính"
            className="hidden lg:flex items-center justify-center h-full flex-1 min-w-0 gap-0.5 xl:gap-1"
          >
            {PRIMARY_NAV_ITEMS.map(renderNavItem)}
          </nav>

          {/* Phải — Hành động */}
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                setProfileMenuOpen(false);
                setMobileDrawerOpen(false);
                onCreateCampaign();
              }}
              className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 xl:px-4 rounded-full border border-white/25 bg-white/[0.03] hover:bg-white/[0.11] hover:border-white/45 text-white text-[12.5px] font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70 cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5 text-white shrink-0" strokeWidth={2} />
              <span className="hidden xl:inline">Tạo chiến dịch</span>
              <span className="xl:hidden">Chiến dịch</span>
            </button>

            {/* Hồ sơ người dùng */}
            <div className="relative" ref={profileContainerRef}>
              <button
                ref={profileButtonRef}
                type="button"
                onClick={() => setProfileMenuOpen((prev) => !prev)}
                aria-label="Menu tài khoản"
                aria-haspopup="menu"
                aria-expanded={profileMenuOpen}
                className="w-9 h-9 rounded-lg bg-white hover:bg-slate-100 text-[#1B2638] flex items-center justify-center shadow-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/80 cursor-pointer"
              >
                <User className="w-[18px] h-[18px] text-[#1B2638]" strokeWidth={2.1} />
              </button>

              {profileMenuOpen && (
                <div
                  role="menu"
                  aria-label="Tùy chọn tài khoản"
                  className="absolute right-0 mt-2.5 w-56 rounded-xl bg-white border border-slate-200 shadow-xl py-1.5 z-50 text-slate-800"
                >
                  <div className="px-3.5 py-2.5 border-b border-slate-100">
                    <p className="text-xs font-semibold text-slate-900 truncate">{userName}</p>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">{userEmail}</p>
                  </div>

                  <div className="py-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        setProfileModalOpen(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer"
                    >
                      <User className="w-4 h-4 text-slate-400" />
                      <span>Hồ sơ của tôi</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        onNavigate('/settings');
                      }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer"
                    >
                      <Settings className="w-4 h-4 text-slate-400" />
                      <span>Cài đặt</span>
                    </button>
                  </div>

                  <div className="border-t border-slate-100 pt-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        onLogout();
                      }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                    >
                      <LogOut className="w-4 h-4 text-rose-500" />
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Nút mở menu trên mobile */}
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Mở menu điều hướng"
              aria-expanded={mobileDrawerOpen}
              aria-controls="mobile-nav-drawer"
              className="lg:hidden w-9 h-9 rounded-lg border border-white/15 bg-white/[0.04] hover:bg-white/[0.11] text-slate-200 hover:text-white flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Ngăn kéo điều hướng Mobile */}
      {mobileDrawerOpen && (
        <div
          id="mobile-nav-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Điều hướng di động"
          className="fixed inset-0 z-50 lg:hidden flex"
        >
          <div className="w-[290px] max-w-[85vw] bg-[#1B2638] text-slate-100 h-full shadow-2xl flex flex-col border-r border-white/[0.08]">
            <div className="h-16 px-4 flex items-center justify-between border-b border-white/[0.08] shrink-0">
              <a
                href="/"
                onClick={(e) => handleLinkClick(e, '/')}
                className="flex items-center gap-2.5"
              >
                <BrandMark />
                <span className="font-display text-lg font-bold tracking-tight text-white">
                  CreatorPulse
                </span>
              </a>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Đóng menu điều hướng"
                className="w-9 h-9 rounded-lg text-slate-300 hover:text-white hover:bg-white/[0.08] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav aria-label="Danh mục di động" className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
              {PRIMARY_NAV_ITEMS.map((item) => {
                const Icon = ICON_MAP[item.icon];
                const active = isNavItemActive(item, currentPathname);
                return (
                  <a
                    key={item.key}
                    href={item.path}
                    onClick={(e) => handleLinkClick(e, item.path)}
                    aria-current={active ? 'page' : undefined}
                    className={`relative flex items-center gap-3 min-h-[44px] px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                      active
                        ? 'bg-[#3B82F6]/15 text-white'
                        : 'text-[#94A3B8] hover:text-white hover:bg-white/[0.06]'
                    }`}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 inset-y-2 w-[3px] rounded-r-full bg-[#3B82F6]"
                      />
                    )}
                    <Icon className={`w-[18px] h-[18px] shrink-0 ${active ? 'text-white' : 'text-[#8B9BB4]'}`} />
                    <span>{item.label}</span>
                  </a>
                );
              })}

              <div className="pt-2 mt-2 border-t border-white/[0.08] space-y-1">
                <a
                  href="/compare"
                  onClick={(e) => handleLinkClick(e, '/compare')}
                  aria-current={currentPathname === '/compare' ? 'page' : undefined}
                  className={`flex items-center gap-3 min-h-[44px] px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    currentPathname === '/compare'
                      ? 'bg-[#3B82F6]/15 text-white'
                      : 'text-[#94A3B8] hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  <GitCompare className="w-[18px] h-[18px] shrink-0" />
                  <span>So sánh nhà sáng tạo</span>
                </a>
                <a
                  href="/settings"
                  onClick={(e) => handleLinkClick(e, '/settings')}
                  aria-current={currentPathname === '/settings' ? 'page' : undefined}
                  className={`flex items-center gap-3 min-h-[44px] px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    currentPathname === '/settings'
                      ? 'bg-[#3B82F6]/15 text-white'
                      : 'text-[#94A3B8] hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  <Settings className="w-[18px] h-[18px] shrink-0" />
                  <span>Cài đặt</span>
                </a>
              </div>
            </nav>

            <div className="p-4 border-t border-white/[0.08] shrink-0">
              <button
                type="button"
                onClick={() => {
                  setMobileDrawerOpen(false);
                  onCreateCampaign();
                }}
                className="w-full inline-flex items-center justify-center gap-2 h-11 px-4 rounded-full border border-white/25 bg-white/[0.06] hover:bg-white/[0.12] text-white text-sm font-medium transition-colors"
              >
                <Zap className="w-4 h-4 text-white" />
                <span>Tạo chiến dịch</span>
              </button>
            </div>
          </div>

          <button
            type="button"
            aria-label="Đóng nền điều hướng"
            onClick={() => setMobileDrawerOpen(false)}
            className="flex-1 bg-slate-950/60"
          />
        </div>
      )}

      {/* Hộp thoại Hồ sơ tài khoản */}
      {profileModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="workspace-profile-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50"
        >
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 id="workspace-profile-title" className="text-sm font-semibold text-slate-900">
                Hồ sơ của tôi
              </h2>
              <button
                type="button"
                onClick={() => setProfileModalOpen(false)}
                aria-label="Đóng hộp thoại hồ sơ"
                className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-xl bg-[#1B2638] text-white flex items-center justify-center shrink-0">
                  <User className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">{userName}</p>
                  <p className="text-xs text-slate-500 truncate">{userEmail}</p>
                </div>
              </div>

              <dl className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 text-xs">
                <div>
                  <dt className="text-slate-500">Vai trò</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">Phân tích TikTok Việt Nam</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Chế độ dữ liệu</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">Dữ liệu công khai TikTok qua dtk</dd>
                </div>
              </dl>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setProfileModalOpen(false);
                  onNavigate('/settings');
                }}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100 transition-colors"
              >
                Cài đặt không gian làm việc
              </button>
              <button
                type="button"
                onClick={() => setProfileModalOpen(false)}
                className="px-3.5 py-2 text-xs font-medium text-white bg-[#1B2638] rounded-md hover:bg-[#24344D] transition-colors"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
