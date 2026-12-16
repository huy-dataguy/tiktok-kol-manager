export type RouteKey =
  | 'overview'
  | 'discover'
  | 'products'
  | 'brands'
  | 'campaigns'
  | 'analytics'
  | 'shortlists'
  | 'compare'
  | 'assistant'
  | 'data'
  | 'settings';

export type NavIconName =
  | 'LayoutDashboard'
  | 'Compass'
  | 'Package'
  | 'Store'
  | 'BriefcaseBusiness'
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
    key: 'products',
    label: 'Sản phẩm',
    compactLabel: 'Sản phẩm',
    path: '/products',
    icon: 'Package',
    description: 'Phân tích sản phẩm bán chạy trên TikTok Shop',
  },
  {
    key: 'brands',
    label: 'Cửa hàng',
    compactLabel: 'Cửa hàng',
    path: '/brands',
    icon: 'Store',
    description: 'Thương hiệu và cửa hàng TikTok Shop hợp tác',
  },
  {
    key: 'campaigns',
    label: 'Chiến dịch',
    compactLabel: 'Chiến dịch',
    path: '/campaigns',
    icon: 'BriefcaseBusiness',
    description: 'Lập kế hoạch và quản lý danh sách booking',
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
    label: 'Trợ lý AI',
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
    description: 'Quản lý năng lực thu thập và nhập dữ liệu',
  },
];

export const ROUTE_LABELS: Record<RouteKey, string> = {
  overview: 'Tổng quan',
  discover: 'Khám phá nhà sáng tạo',
  products: 'Phân tích sản phẩm',
  brands: 'Thương hiệu & Cửa hàng',
  campaigns: 'Quản lý chiến dịch',
  analytics: 'Phân tích chuyên sâu',
  shortlists: 'Danh sách đã lưu',
  compare: 'So sánh nhà sáng tạo',
  assistant: 'Trợ lý nghiên cứu AI',
  data: 'Quản lý dữ liệu & Năng lực hệ thống',
  settings: 'Cài đặt',
};

const PATH_TO_KEY: Record<string, RouteKey> = {
  '/': 'overview',
  '/overview': 'overview',
  '/discover': 'discover',
  '/creators': 'discover',
  '/products': 'products',
  '/brands': 'brands',
  '/shops': 'brands',
  '/campaigns': 'campaigns',
  '/analytics': 'analytics',
  '/shortlists': 'shortlists',
  '/compare': 'compare',
  '/assistant': 'assistant',
  '/data': 'data',
  '/integrations': 'data',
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
    case 'products':
      return '/products';
    case 'brands':
      return '/brands';
    case 'campaigns':
      return options?.openNewCampaign ? '/campaigns?new=1' : '/campaigns';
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
