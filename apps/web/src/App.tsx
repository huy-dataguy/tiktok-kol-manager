import React, { useCallback, useEffect, useState } from 'react';
import { GitCompare } from 'lucide-react';
import { AppNavbar } from './components/AppNavbar';
import { useAuth } from './auth/AuthProvider';
import { LoginPage } from './pages/LoginPage';
import {
  buildRoutePath,
  parseUrlToRoute,
  ROUTE_LABELS,
  type RouteKey,
} from './config/navigation';
import { OverviewPage } from './pages/OverviewPage';
import { DiscoverPage } from './pages/DiscoverPage';
import { CreatorDetailPage } from './pages/CreatorDetailPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { ComparePage } from './pages/ComparePage';
import { ShortlistsPage } from './pages/ShortlistsPage';
import { CampaignsPage } from './pages/CampaignsPage';
import { AssistantPage } from './pages/AssistantPage';
import { DataManagementPage } from './pages/DataManagementPage';
import { SettingsPage } from './pages/SettingsPage';
import type { CreatorFiltersPayload } from './lib/api';

function getCurrentLocationState() {
  if (typeof window === 'undefined') {
    return { pathname: '/', search: '' };
  }
  return {
    pathname: window.location.pathname || '/',
    search: window.location.search || '',
  };
}

export default function App() {
  const { user, loading, logout } = useAuth();
  const [locationState, setLocationState] = useState(getCurrentLocationState);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [discoverPreset, setDiscoverPreset] = useState<Partial<CreatorFiltersPayload> | null>(null);

  const route = parseUrlToRoute(locationState.pathname, locationState.search);

  useEffect(() => {
    function handlePopState() {
      setLocationState(getCurrentLocationState());
    }
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigatePath = useCallback((path: string) => {
    const [rawPathname, rawSearch = ''] = path.split('?');
    const nextPathname = rawPathname || '/';
    const nextSearch = rawSearch ? `?${rawSearch}` : '';
    const nextFull = `${nextPathname}${nextSearch}`;

    if (
      typeof window !== 'undefined' &&
      `${window.location.pathname}${window.location.search}` !== nextFull
    ) {
      window.history.pushState({}, '', nextFull);
    }
    setLocationState({ pathname: nextPathname, search: nextSearch });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const navigateToKey = useCallback(
    (key: string) => {
      const validKey = (key in ROUTE_LABELS ? key : 'overview') as RouteKey;
      navigatePath(buildRoutePath(validKey));
    },
    [navigatePath]
  );

  const openCreatorProfile = useCallback(
    (creatorId: string) => {
      navigatePath(buildRoutePath('discover', { creatorId }));
    },
    [navigatePath]
  );

  const openCompare = useCallback(
    (ids: string[]) => {
      setCompareIds(ids);
      navigatePath(buildRoutePath('compare'));
    },
    [navigatePath]
  );

  const handleCreateCampaign = useCallback(() => {
    navigatePath(buildRoutePath('campaigns', { openNewCampaign: true }));
  }, [navigatePath]);

  const openDiscoverWithPreset = useCallback(
    (preset: Partial<CreatorFiltersPayload>) => {
      setDiscoverPreset(preset);
      navigatePath(buildRoutePath('discover'));
    },
    [navigatePath]
  );

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F8FB] text-sm text-slate-500">
        Đang khôi phục phiên đăng nhập...
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  const currentPageLabel = ROUTE_LABELS[route.key];

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8FB] text-[#0F172A]">
      {/* Thanh điều hướng toàn cục */}
      <AppNavbar
        currentPathname={locationState.pathname}
        onNavigate={navigatePath}
        onCreateCampaign={handleCreateCampaign}
        onLogout={() => {
          void logout();
        }}
        userName={user.displayName}
        userEmail={user.email}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Thanh điều hướng ngữ cảnh */}
        <div className="bg-white border-b border-slate-200/90">
          <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 h-11 flex items-center justify-between gap-4">
            <nav
              aria-label="Đường dẫn trang"
              className="flex items-center gap-2 text-xs text-slate-500 min-w-0"
            >
              <button
                type="button"
                onClick={() => navigatePath('/')}
                className="hidden sm:inline hover:text-slate-900 whitespace-nowrap transition-colors cursor-pointer"
              >
                CreatorPulse
              </button>
              <span className="hidden sm:inline" aria-hidden="true">
                /
              </span>
              {route.creatorId ? (
                <>
                  <button
                    type="button"
                    onClick={() => navigatePath('/discover')}
                    className="hover:text-slate-900 whitespace-nowrap transition-colors cursor-pointer"
                  >
                    {currentPageLabel}
                  </button>
                  <span aria-hidden="true">/</span>
                  <h1 className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                    Hồ sơ nhà sáng tạo
                  </h1>
                </>
              ) : (
                <h1 className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                  {currentPageLabel}
                </h1>
              )}
            </nav>

            <div className="flex items-center gap-2 shrink-0">
              {route.key !== 'compare' && (
                <button
                  type="button"
                  onClick={() => navigatePath('/compare')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <GitCompare className="w-3.5 h-3.5 text-slate-500" />
                  <span>So sánh nhà sáng tạo</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Nội dung chính */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-6">
          {route.creatorId ? (
            <CreatorDetailPage
              creatorId={route.creatorId}
              onBack={() => navigatePath('/discover')}
              onSelectCreator={openCreatorProfile}
              onCompareCreators={openCompare}
            />
          ) : route.key === 'overview' ? (
            <OverviewPage
              onSelectCreator={openCreatorProfile}
              onNavigate={navigateToKey}
              onOpenDiscoverPreset={openDiscoverWithPreset}
            />
          ) : route.key === 'discover' ? (
            <DiscoverPage
              onSelectCreator={openCreatorProfile}
              onCompareCreators={openCompare}
              initialPreset={discoverPreset}
              onPresetConsumed={() => setDiscoverPreset(null)}
            />
          ) : route.key === 'products' ? (
            <AnalyticsPage
              onSelectCreator={openCreatorProfile}
              initialTab="products"
              focusSection="products"
            />
          ) : route.key === 'brands' ? (
            <AnalyticsPage
              onSelectCreator={openCreatorProfile}
              initialTab="products"
              focusSection="stores"
            />
          ) : route.key === 'analytics' ? (
            <AnalyticsPage
              onSelectCreator={openCreatorProfile}
              initialTab="creators"
              focusSection="products"
            />
          ) : route.key === 'compare' ? (
            <ComparePage initialIds={compareIds} onSelectCreator={openCreatorProfile} />
          ) : route.key === 'shortlists' ? (
            <ShortlistsPage
              onSelectCreator={openCreatorProfile}
              onCompareCreators={openCompare}
            />
          ) : route.key === 'campaigns' ? (
            <CampaignsPage
              onSelectCreator={openCreatorProfile}
              initialCreateOpen={route.openNewCampaign}
            />
          ) : route.key === 'assistant' ? (
            <AssistantPage />
          ) : route.key === 'data' ? (
            <DataManagementPage />
          ) : (
            <SettingsPage />
          )}
        </main>
      </div>
    </div>
  );
}
