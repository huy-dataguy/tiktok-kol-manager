import type {
  CampaignDeliverableType,
  CollaborationFormat,
  CreatorTier,
  RevenueSource,
} from '../shared/types';

const CATEGORY_LABELS_VI: Record<string, string> = {
  // Primary verticals
  'Beauty & Skincare': 'Làm đẹp & Chăm sóc da',
  'Tech & Gadgets': 'Công nghệ & Phụ kiện',
  'Fashion & Style': 'Thời trang & Phong cách',
  'Fashion & Apparel': 'Thời trang & Phụ kiện',
  'Food & Kitchen': 'Ẩm thực & Bếp núc',
  'Food & Beverage': 'Ẩm thực & Đồ uống',
  'Fitness & Wellness': 'Thể hình & Sức khỏe',
  'Health & Wellness': 'Sức khỏe & Thể hình',
  'Home & Living': 'Nhà cửa & Đời sống',
  'Home & Kitchen': 'Nhà cửa & Đời sống',
  'Mom & Baby': 'Mẹ & Bé',
  'Lifestyle': 'Đời sống',
  'General': 'Tổng hợp',

  // Commerce subcategories
  'Serums & Treatments': 'Serum & Đặc trị',
  'Sunscreens': 'Kem chống nắng',
  'Cleansers': 'Sữa rửa mặt',
  'Keyboards & Input': 'Bàn phím & Thiết bị nhập',
  'Headphones & DACs': 'Tai nghe & DAC',
  'Desk Accessories': 'Phụ kiện góc làm việc',
  'Outerwear & Knitwear': 'Áo khoác & Đồ len',
  'Leather Bags': 'Túi da',
  'Accessories': 'Phụ kiện',
  'Cookware & Skillets': 'Nồi chảo & Dụng cụ nấu',
  'Chef Knives': 'Dao bếp',
  'Pantry Staples': 'Gia vị & Thực phẩm khô',
  'Snacks & Beverages': 'Đồ ăn vặt & Đồ uống',
  'Activewear': 'Đồ tập thể thao',
  'Supplements & Recovery': 'Thực phẩm bổ sung',
  'Microphones': 'Micro thu âm',
  'Lighting & Decor': 'Đèn & Trang trí',
  'Kitchen & Dining': 'Nhà bếp & Phòng ăn',
};

export function translateCategory(category: string | null | undefined): string {
  if (!category) return 'Chưa phân loại';
  return CATEGORY_LABELS_VI[category] ?? category;
}

const REVENUE_SOURCE_LABELS_VI: Record<RevenueSource, string> = {
  video: 'Video ngắn',
  live: 'LIVE bán hàng',
  showcase: 'Trưng bày hồ sơ',
  mixed: 'Kết hợp Video & LIVE',
};

export function translateRevenueSource(source: RevenueSource | null | undefined): string {
  if (!source) return 'TikTok Shop';
  return REVENUE_SOURCE_LABELS_VI[source] ?? source;
}

export const TIER_ORDER: CreatorTier[] = ['mega', 'macro', 'mid', 'micro', 'nano'];

export const TIER_META_VI: Record<
  CreatorTier,
  { label: string; shortLabel: string; range: string; roleSummary: string }
> = {
  mega: {
    label: 'Mega KOL',
    shortLabel: 'Mega KOL',
    range: '≥ 1M follower',
    roleSummary: 'Phủ thương hiệu toàn quốc & phiên Mega LIVE bùng nổ',
  },
  macro: {
    label: 'Macro KOL',
    shortLabel: 'Macro KOL',
    range: '500K – 1M',
    roleSummary: 'Dẫn dắt xu hướng ngành hàng & kéo doanh số chủ lực',
  },
  mid: {
    label: 'Mid-Tier KOL/KOC',
    shortLabel: 'Mid-Tier',
    range: '200K – 500K',
    roleSummary: 'Cân bằng độ phủ, uy tín chuyên môn & chuyển đổi Shop',
  },
  micro: {
    label: 'Micro KOC',
    shortLabel: 'Micro KOC',
    range: '50K – 200K',
    roleSummary: 'Tương tác sâu theo ngách, chi phí tối ưu & ra đơn đều',
  },
  nano: {
    label: 'Nano KOC',
    shortLabel: 'Nano KOC',
    range: '< 50K follower',
    roleSummary: 'Seeding phủ diện rộng, đánh giá trải nghiệm chân thực',
  },
};

export function translateTier(tier: CreatorTier): string {
  return TIER_META_VI[tier]?.label ?? tier;
}

const COLLABORATION_FORMAT_LABELS_VI: Record<CollaborationFormat, string> = {
  live_commerce: 'Chuyên LIVE bán hàng',
  video_ads: 'Video quảng cáo & Gắn giỏ',
  multi_channel: 'Đa kênh Video + LIVE',
  brand_seeding: 'Seeding & Phủ thương hiệu',
};

export function translateCollaborationFormat(format: CollaborationFormat): string {
  return COLLABORATION_FORMAT_LABELS_VI[format] ?? format;
}

export const DELIVERABLE_LABELS_VI: Record<CampaignDeliverableType, string> = {
  video_ads: 'Video quảng cáo',
  live_commerce: 'LIVE bán hàng',
  shop_review: 'Review gắn giỏ hàng',
  seeding_koc: 'Seeding trải nghiệm KOC',
  brand_awareness: 'Phủ nhận diện thương hiệu',
};

export function translateDeliverable(type: CampaignDeliverableType | undefined): string {
  if (!type) return 'Video quảng cáo';
  return DELIVERABLE_LABELS_VI[type] ?? type;
}

const GENDER_LABELS_VI: Record<string, string> = {
  Female: 'Nữ',
  Male: 'Nam',
  Other: 'Khác',
  Unknown: 'Không xác định',
};

export function translateGender(label: string): string {
  return GENDER_LABELS_VI[label] ?? label;
}

const CAMPAIGN_STATUS_LABELS_VI: Record<'planning' | 'active' | 'completed', string> = {
  planning: 'Đang lập kế hoạch',
  active: 'Đang triển khai',
  completed: 'Đã hoàn thành',
};

export function translateCampaignStatus(status: 'planning' | 'active' | 'completed'): string {
  return CAMPAIGN_STATUS_LABELS_VI[status] ?? status;
}
