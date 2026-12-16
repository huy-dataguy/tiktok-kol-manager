import React, { useEffect, useState } from 'react';
import { Download, Plus, Trash2 } from 'lucide-react';
import { api, type EnrichedCampaign } from '../lib/api';
import {
  DELIVERABLE_LABELS_VI,
  TIER_META_VI,
  TIER_ORDER,
  translateCampaignStatus,
  translateCategory,
  translateTier,
} from '../lib/i18n';
import { formatCompactNumber, formatPercent, formatVnd } from '../lib/metrics';
import type {
  CampaignCreatorStatus,
  CampaignDeliverableType,
  CreatorComputedSummary,
} from '../shared/types';
import {
  CreatorAvatar,
  downloadCsvBlob,
  EmptyState,
  ErrorState,
  SectionCard,
  TableSkeleton,
} from '../components/ui';

interface CampaignsPageProps {
  onSelectCreator: (id: string) => void;
  initialCreateOpen?: boolean;
}

const STATUS_OPTIONS: Array<{ value: CampaignCreatorStatus; label: string }> = [
  { value: 'identified', label: 'Đã xác định' },
  { value: 'shortlisted', label: 'Đã vào danh sách' },
  { value: 'contacted', label: 'Đã liên hệ' },
  { value: 'negotiating', label: 'Đang thương lượng' },
  { value: 'confirmed', label: 'Đã chốt' },
  { value: 'declined', label: 'Từ chối' },
];

const DELIVERABLE_OPTIONS: Array<{ value: CampaignDeliverableType; label: string }> = [
  { value: 'live_commerce', label: DELIVERABLE_LABELS_VI.live_commerce },
  { value: 'video_ads', label: DELIVERABLE_LABELS_VI.video_ads },
  { value: 'shop_review', label: DELIVERABLE_LABELS_VI.shop_review },
  { value: 'seeding_koc', label: DELIVERABLE_LABELS_VI.seeding_koc },
  { value: 'brand_awareness', label: DELIVERABLE_LABELS_VI.brand_awareness },
];

export function CampaignsPage({ onSelectCreator, initialCreateOpen = false }: CampaignsPageProps) {
  const [campaigns, setCampaigns] = useState<EnrichedCampaign[]>([]);
  const [allCreators, setAllCreators] = useState<CreatorComputedSummary[]>([]);
  const [activeId, setActiveId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(initialCreateOpen);
  const [name, setName] = useState('');
  const [objective, setObjective] = useState('');
  const [targetCategory, setTargetCategory] = useState('Beauty & Skincare');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (initialCreateOpen) {
      setShowCreate(true);
    }
  }, [initialCreateOpen]);

  const [addCreatorId, setAddCreatorId] = useState('');

  const loadData = () => {
    setLoading(true);
    setError(null);
    Promise.all([api.getCampaigns(), api.getCreators({ page: 1, pageSize: 50 })])
      .then(([cmpRes, crRes]) => {
        setCampaigns(cmpRes.items);
        setAllCreators(crRes.items);
        if (cmpRes.items.length > 0 && !cmpRes.items.some((c) => c.id === activeId)) {
          setActiveId(cmpRes.items[0].id);
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Không thể tải danh sách chiến dịch.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
  }, []);

  const activeCampaign = campaigns.find((c) => c.id === activeId) ?? campaigns[0] ?? null;

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !objective.trim()) return;
    setCreating(true);
    try {
      const created = await api.createCampaign({ name, objective, targetCategory });
      setName('');
      setObjective('');
      setShowCreate(false);
      await loadData();
      setActiveId(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo chiến dịch.');
    } finally {
      setCreating(false);
    }
  }

  async function handleAddCreator() {
    if (!activeCampaign || !addCreatorId) return;
    await api.upsertCampaignCreator(activeCampaign.id, {
      creatorId: addCreatorId,
      status: 'shortlisted',
    });
    setAddCreatorId('');
    loadData();
  }

  async function handleStatusChange(creatorId: string, status: CampaignCreatorStatus) {
    if (!activeCampaign) return;
    await api.upsertCampaignCreator(activeCampaign.id, { creatorId, status });
    loadData();
  }

  async function handleDeliverableChange(creatorId: string, deliverableType: CampaignDeliverableType) {
    if (!activeCampaign) return;
    await api.upsertCampaignCreator(activeCampaign.id, { creatorId, deliverableType });
    loadData();
  }

  async function handleRemoveCreator(creatorId: string) {
    if (!activeCampaign) return;
    await api.removeCampaignCreator(activeCampaign.id, creatorId);
    loadData();
  }

  async function handleExportRoster() {
    if (!activeCampaign || activeCampaign.creators.length === 0) return;
    const blob = await api.exportCreatorsCsv({
      creatorIds: activeCampaign.creators.map((c) => c.creatorId),
    });
    downloadCsvBlob(
      blob,
      `${activeCampaign.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'chien-dich'}.csv`
    );
  }

  if (error) return <ErrorState message={error} onRetry={loadData} />;

  const availableCreators = allCreators.filter(
    (c) => !activeCampaign?.creators.some((item) => item.creatorId === c.id)
  );

  // Sum strictly across known/verified values (never impute missing rates or GMV as 0)
  const rosterEntries = activeCampaign?.creators ?? [];
  const verifiedCostItems = rosterEntries.filter((c) => c.estimatedFeeUsd !== null);
  const totalKnownFeesUsd = verifiedCostItems.reduce((sum, c) => sum + (c.estimatedFeeUsd ?? 0), 0);
  const totalReachFollowers = rosterEntries.reduce((sum, c) => sum + (c.creator?.followers ?? 0), 0);
  const commerceRoster = rosterEntries.filter((c) => c.creator?.commerce.gmv30dUsd !== null);
  const totalHistoricalGmvUsd = commerceRoster.reduce(
    (sum, c) => sum + (c.creator?.commerce.gmv30dUsd ?? 0),
    0
  );

  const tierMixParts = TIER_ORDER.map((tier) => {
    const count = rosterEntries.filter((item) => item.creator?.computed.tier === tier).length;
    return count > 0 ? `${count} ${TIER_META_VI[tier].shortLabel}` : null;
  }).filter((v): v is string => Boolean(v));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Lập kế hoạch Chiến dịch & Booking Đa tầng KOL/KOC
          </h2>
          <p className="text-xs text-slate-500">
            Xây dựng đội hình kết hợp từ Mega KOL đến Nano KOC theo từng vai trò (LIVE bán hàng, Video quảng cáo, Seeding) và dự trù ngân sách đã xác thực.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          Chiến dịch mới
        </button>
      </div>

      {showCreate && (
        <SectionCard title="Tạo chiến dịch nghiên cứu & booking">
          <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            <div>
              <label htmlFor="cmp-name" className="block text-xs font-medium text-slate-700 mb-1">
                Tên chiến dịch
              </label>
              <input
                id="cmp-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="VD: Mega LIVE Kem chống nắng & Seeding KOC"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="cmp-cat" className="block text-xs font-medium text-slate-700 mb-1">
                Ngành hàng mục tiêu
              </label>
              <select
                id="cmp-cat"
                value={targetCategory}
                onChange={(e) => setTargetCategory(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              >
                <option value="Beauty & Skincare">Làm đẹp & Chăm sóc da</option>
                <option value="Food & Kitchen">Ẩm thực & Bếp núc</option>
                <option value="Fashion & Style">Thời trang & Phong cách</option>
                <option value="Home & Living">Nhà cửa & Đời sống</option>
                <option value="Tech & Gadgets">Công nghệ & Thiết bị</option>
                <option value="Fitness & Wellness">Thể hình & Sức khỏe</option>
              </select>
            </div>
            <div>
              <label htmlFor="cmp-obj" className="block text-xs font-medium text-slate-700 mb-1">
                Mục tiêu chiến dịch
              </label>
              <input
                id="cmp-obj"
                type="text"
                required
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                placeholder="VD: Kết hợp Mega LIVE đẩy đơn và KOC seeding phủ nhận diện"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
            </div>
            <div className="md:col-span-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={creating}
                className="px-4 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700"
              >
                {creating ? 'Đang tạo...' : 'Tạo chiến dịch'}
              </button>
            </div>
          </form>
        </SectionCard>
      )}

      {loading ? (
        <SectionCard title="Đang tải chiến dịch">
          <TableSkeleton rows={4} cols={4} />
        </SectionCard>
      ) : campaigns.length === 0 ? (
        <SectionCard>
          <EmptyState
            title="Chưa có chiến dịch nào"
            description="Tạo chiến dịch mới để quản lý danh sách KOL/KOC đa tầng và dự trù ngân sách đã xác thực."
          />
        </SectionCard>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Campaign List */}
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
            {campaigns.map((cmp) => (
              <button
                key={cmp.id}
                type="button"
                onClick={() => setActiveId(cmp.id)}
                className={`w-full text-left p-4 transition-colors ${
                  activeCampaign?.id === cmp.id ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                }`}
              >
                <div className="text-sm font-semibold text-slate-900">{cmp.name}</div>
                <div className="text-xs text-slate-500 mt-1 line-clamp-2">{cmp.objective}</div>
                <div className="text-[11px] text-slate-500 mt-1.5">
                  {translateCampaignStatus(cmp.status)} · {translateCategory(cmp.targetCategory)} ·{' '}
                  {cmp.creators.length} KOL/KOC
                </div>
              </button>
            ))}
          </div>

          {/* Active Campaign Roster */}
          <div className="lg:col-span-8 space-y-4">
            {activeCampaign && (
              <SectionCard
                title={activeCampaign.name}
                subtitle={activeCampaign.objective}
                noPadding
                action={
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Trạng thái chiến dịch"
                      value={activeCampaign.status}
                      onChange={async (e) => {
                        await api.updateCampaignStatus(
                          activeCampaign.id,
                          e.target.value as 'planning' | 'active' | 'completed'
                        );
                        loadData();
                      }}
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    >
                      <option value="planning">Trạng thái: Đang lập kế hoạch</option>
                      <option value="active">Trạng thái: Đang triển khai</option>
                      <option value="completed">Trạng thái: Đã hoàn thành</option>
                    </select>
                    <button
                      type="button"
                      disabled={activeCampaign.creators.length === 0}
                      onClick={handleExportRoster}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Xuất danh sách
                    </button>
                  </div>
                }
              >
                {/* Enterprise Tier-Mix & Budget Summary Strip */}
                <div className="px-5 py-3.5 bg-slate-50/70 border-b border-slate-200 grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                  <div>
                    <div className="text-slate-500">Tổng độ phủ Follower</div>
                    <div className="font-mono tabular-nums font-semibold text-slate-900 text-sm mt-0.5">
                      {formatCompactNumber(totalReachFollowers)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Cơ cấu cấp độ</div>
                    <div className="font-medium text-slate-900 mt-0.5 leading-snug">
                      {tierMixParts.length > 0 ? tierMixParts.join(' · ') : 'Chưa có kênh'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Chi phí xác thực</div>
                    <div className="font-mono tabular-nums font-semibold text-slate-900 text-sm mt-0.5">
                      {verifiedCostItems.length > 0 ? formatVnd(totalKnownFeesUsd) : 'Chưa có'}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {verifiedCostItems.length}/{rosterEntries.length} kênh có báo giá
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">GMV 30 ngày lịch sử</div>
                    <div className="font-mono tabular-nums font-semibold text-slate-900 text-sm mt-0.5">
                      {commerceRoster.length > 0 ? formatVnd(totalHistoricalGmvUsd) : 'Chưa thu thập'}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {commerceRoster.length}/{rosterEntries.length} kênh có Shop
                    </div>
                  </div>
                </div>

                {/* Add Creator Bar */}
                <div className="px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <span className="text-slate-600 font-medium">
                    Đội hình booking ({activeCampaign.creators.length} KOL/KOC)
                  </span>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Thêm nhà sáng tạo vào chiến dịch"
                      value={addCreatorId}
                      onChange={(e) => setAddCreatorId(e.target.value)}
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 max-w-[280px]"
                    >
                      <option value="">Thêm KOL/KOC vào chiến dịch...</option>
                      {availableCreators.map((c) => (
                        <option key={c.id} value={c.id}>
                          [{translateTier(c.computed.tier)}] {c.displayName} ·{' '}
                          {translateCategory(c.mainCategory)}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!addCreatorId}
                      onClick={handleAddCreator}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-40 whitespace-nowrap"
                    >
                      Thêm
                    </button>
                  </div>
                </div>

                {activeCampaign.creators.length === 0 ? (
                  <EmptyState
                    title="Chưa có KOL/KOC nào trong chiến dịch"
                    description="Thêm nhà sáng tạo ở thanh phía trên để phân vai trò LIVE / Video / Seeding và theo dõi tiến độ booking."
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                          <th className="py-2.5 pl-5 pr-3">Nhà sáng tạo / Cấp độ</th>
                          <th className="py-2.5 px-3">Hình thức booking</th>
                          <th className="py-2.5 px-3 text-right">Báo giá (VNĐ)</th>
                          <th className="py-2.5 px-3">Tiến độ</th>
                          <th className="py-2.5 pl-3 pr-5 text-right">Gỡ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {activeCampaign.creators.map((item) => {
                          const creator = item.creator;
                          if (!creator) return null;
                          return (
                            <tr key={item.creatorId} className="hover:bg-slate-50/70">
                              <td className="py-3 pl-5 pr-3 w-[270px] max-w-[270px] align-top">
                                <button
                                  type="button"
                                  onClick={() => onSelectCreator(creator.id)}
                                  className="flex items-start gap-2.5 text-left group w-full max-w-[248px] overflow-hidden"
                                >
                                  <div className="shrink-0 mt-0.5">
                                    <CreatorAvatar
                                      src={creator.avatarUrl}
                                      name={creator.displayName}
                                      size="sm"
                                    />
                                  </div>
                                  <div className="min-w-0 flex-1 overflow-hidden">
                                    <div className="font-medium text-slate-900 group-hover:text-blue-600 truncate">
                                      {creator.displayName}
                                    </div>
                                    <div className="text-[11px] text-slate-500 truncate">
                                      <span className="font-medium text-slate-700">
                                        {translateTier(creator.computed.tier)}
                                      </span>
                                      {' · '}
                                      {formatCompactNumber(creator.followers)} ·{' '}
                                      {formatPercent(creator.computed.aggregateEr)} ER
                                    </div>
                                    {item.notes && (
                                      <div
                                        title={item.notes}
                                        className="text-[11px] text-slate-400 truncate mt-0.5"
                                      >
                                        {item.notes}
                                      </div>
                                    )}
                                  </div>
                                </button>
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap align-top">
                                <select
                                  aria-label={`Hình thức booking của ${creator.displayName}`}
                                  value={item.deliverableType ?? 'video_ads'}
                                  onChange={(e) =>
                                    handleDeliverableChange(
                                      item.creatorId,
                                      e.target.value as CampaignDeliverableType
                                    )
                                  }
                                  className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
                                >
                                  {DELIVERABLE_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                                {item.estimatedFeeUsd !== null ? (
                                  <span className="text-slate-900 font-medium">
                                    {formatVnd(item.estimatedFeeUsd)}
                                  </span>
                                ) : (
                                  <span className="text-slate-400 font-sans">Chưa có</span>
                                )}
                              </td>
                              <td className="py-3 px-3">
                                <select
                                  aria-label={`Trạng thái liên hệ của ${creator.displayName}`}
                                  value={item.status}
                                  onChange={(e) =>
                                    handleStatusChange(
                                      item.creatorId,
                                      e.target.value as CampaignCreatorStatus
                                    )
                                  }
                                  className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
                                >
                                  {STATUS_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="py-3 pl-3 pr-5 text-right">
                                <button
                                  type="button"
                                  onClick={() => handleRemoveCreator(item.creatorId)}
                                  aria-label={`Gỡ ${creator.displayName} khỏi chiến dịch`}
                                  className="p-1 text-slate-400 hover:text-red-600 rounded"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </SectionCard>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
