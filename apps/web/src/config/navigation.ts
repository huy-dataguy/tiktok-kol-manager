export type RouteKey =
  | 'overview'
  | 'discover'
  | 'campaigns'
  | 'bookings'
  | 'signals'
  | 'analytics'
  | 'shortlists'
  | 'compare'
  | 'assistant'
  | 'data'
  | 'settings';

export type NavIconName =
  | 'LayoutDashboard'
  | 'Compass'
  | 'BriefcaseBusiness'
  | 'CalendarCheck'
  | 'BellRing'
  | 'ChartNoAxesCombined'
  | 'Bookmark'
  | 'Sparkles'
  | 'Database';

export interface PrimaryNavItem {
  key: RouteKey;
  label: string;
  compactLabel: string;
  path: string;
  icon: NavIconName;
  description: string;
}

export interface ParsedRoute {
  key: RouteKey;
  creatorId: string | null;
  openNewCampaign: boolean;
}

export const PRIMARY_NAV_ITEMS: PrimaryNavItem[] = [
  {
    key: 'overview',
    label: 'Tổng quan',
    compactLabel: 'Tổng quan',
    path: '/',
    icon: 'LayoutDashboard',
    description: 'Chỉ số tổng quan và tăng trưởng hệ thống',
  },
  {
    key: 'discover',
    label: 'Khám phá',
    compactLabel: 'Khám phá',
    path: '/discover',
    icon: 'Compass',
    description: 'Tìm kiếm và lọc nhà sáng tạo TikTok',
  },
  {
    key: 'campaigns',
    label: 'Chiến dịch',
    compactLabel: 'Chiến dịch',
    path: '/campaigns',
    icon: 'BriefcaseBusiness',
    description: 'Lập kế hoạch và theo dõi danh sách chiến dịch',
  },
  {
    key: 'bookings',
    label: 'Booking',
    compactLabel: 'Booking',
    path: '/bookings',
    icon: 'CalendarCheck',
    description: 'Pipeline booking và đối soát kết quả',
  },
  {
    key: 'signals',
    label: 'Tín hiệu',
    compactLabel: 'Tín hiệu',
    path: '/signals',
    icon: 'BellRing',
    description: 'Cảnh báo biến động follower, ER, nhịp đăng và video breakout',
  },
  {
    key: 'analytics',
    label: 'Phân tích',
    compactLabel: 'Phân tích',
    path: '/analytics',
    icon: 'ChartNoAxesCombined',
    description: 'Phân tích nhà sáng tạo, video và tăng trưởng',
  },
  {
    key: 'shortlists',
    label: 'Đã lưu',
    compactLabel: 'Đã lưu',
    path: '/shortlists',
    icon: 'Bookmark',
    description: 'Danh sách nhà sáng tạo đã lưu và ghi chú',
  },
  {
    key: 'assistant',
    label: 'Trợ lý',
    compactLabel: 'AI',
    path: '/assistant',
    icon: 'Sparkles',
    description: 'Hỏi đáp dữ liệu nhà sáng tạo bằng ngôn ngữ tự nhiên',
  },
  {
    key: 'data',
    label: 'Dữ liệu',
    compactLabel: 'Dữ liệu',
    path: '/data',
    icon: 'Database',
    description: 'Đồng bộ dữ liệu dtk và nhập hồ sơ',
  },
];

export const ROUTE_LABELS: Record<RouteKey, string> = {
  overview: 'Tổng quan',
  discover: 'Khám phá nhà sáng tạo',
  campaigns: 'Quản lý chiến dịch',
  bookings: 'Pipeline booking',
  signals: 'Tín hiệu & cảnh báo',
  analytics: 'Phân tích chuyên sâu',
  shortlists: 'Danh sách đã lưu',
  compare: 'So sánh nhà sáng tạo',
  assistant: 'Trợ lý phân tích',
  data: 'Quản lý dữ liệu',
  settings: 'Cài đặt',
};

const PATH_TO_KEY: Record<string, RouteKey> = {
  '/': 'overview',
  '/overview': 'overview',
  '/discover': 'discover',
  '/creators': 'discover',
  '/campaigns': 'campaigns',
  '/bookings': 'bookings',
  '/alerts': 'signals',
  '/signals': 'signals',
  '/analytics': 'analytics',
  '/shortlists': 'shortlists',
  '/compare': 'compare',
  '/assistant': 'assistant',
  '/data': 'data',
  '/settings': 'settings',
};

export function normalizePathname(pathname: string): string {
  const clean = pathname.split('?')[0].split('#')[0].trim();
  if (!clean || clean === '/') return '/';
  return clean.endsWith('/') ? clean.slice(0, -1) : clean;
}

export function parseUrlToRoute(pathname: string, search = ''): ParsedRoute {
  const normalized = normalizePathname(pathname);
  const query = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);

  const creatorMatch = normalized.match(/^\/creators\/([^/]+)$/);
  if (creatorMatch) {
    return {
      key: 'discover',
      creatorId: decodeURIComponent(creatorMatch[1]),
      openNewCampaign: false,
    };
  }
  if (['/products', '/brands', '/shops'].includes(normalized)) {
    return { key: 'analytics', creatorId: null, openNewCampaign: false };
  }

  const key = PATH_TO_KEY[normalized] ?? 'overview';
  return {
    key,
    creatorId: null,
    openNewCampaign: key === 'campaigns' && query.get('new') === '1',
  };
}

export function buildRoutePath(
  key: RouteKey,
  options?: { creatorId?: string | null; openNewCampaign?: boolean }
): string {
  if (options?.creatorId) {
    return `/creators/${encodeURIComponent(options.creatorId)}`;
  }
  switch (key) {
    case 'overview':
      return '/';
    case 'discover':
      return '/discover';
    case 'campaigns':
      return options?.openNewCampaign ? '/campaigns?new=1' : '/campaigns';
    case 'bookings':
      return '/bookings';
    case 'signals':
      return '/signals';
    case 'analytics':
      return '/analytics';
    case 'shortlists':
      return '/shortlists';
    case 'compare':
      return '/compare';
    case 'assistant':
      return '/assistant';
    case 'data':
      return '/data';
    case 'settings':
      return '/settings';
  }
}

export function isNavItemActive(item: PrimaryNavItem, currentPathname: string): boolean {
  const parsed = parseUrlToRoute(currentPathname);
  return parsed.key === item.key;
}
