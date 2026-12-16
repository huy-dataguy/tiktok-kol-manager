import React, { useEffect, useState } from 'react';
import { Download, GitCompare, Plus, Trash2 } from 'lucide-react';
import { api, type EnrichedShortlist } from '../lib/api';
import { translateCategory, translateTier } from '../lib/i18n';
import { formatCompactNumber, formatPercent, formatShortDate, formatVnd } from '../lib/metrics';
import {
  CreatorAvatar,
  downloadCsvBlob,
  EmptyState,
  ErrorState,
  SectionCard,
  TableSkeleton,
} from '../components/ui';

interface ShortlistsPageProps {
  onSelectCreator: (id: string) => void;
  onCompareCreators: (ids: string[]) => void;
}

export function ShortlistsPage({ onSelectCreator, onCompareCreators }: ShortlistsPageProps) {
  const [shortlists, setShortlists] = useState<EnrichedShortlist[]>([]);
  const [activeId, setActiveId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [niche, setNiche] = useState('');
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);

  const [editingNoteKey, setEditingNoteKey] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const loadShortlists = () => {
    setLoading(true);
    setError(null);
    api
      .getShortlists()
      .then((res) => {
        setShortlists(res.items);
        if (res.items.length > 0 && !res.items.some((s) => s.id === activeId)) {
          setActiveId(res.items[0].id);
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Không thể tải danh sách đã lưu.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadShortlists();
  }, []);

  const activeList = shortlists.find((s) => s.id === activeId) ?? shortlists[0] ?? null;

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    try {
      const created = await api.createShortlist({ name, description, niche });
      setName('');
      setNiche('');
      setDescription('');
      setShowCreate(false);
      await loadShortlists();
      setActiveId(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo danh sách.');
    } finally {
      setCreating(false);
    }
  }

  async function handleDeleteList(id: string) {
    try {
      await api.deleteShortlist(id);
      loadShortlists();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa danh sách.');
    }
  }

  async function handleRemoveCreator(listId: string, creatorId: string) {
    try {
      await api.removeCreatorFromShortlist(listId, creatorId);
      loadShortlists();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể gỡ nhà sáng tạo khỏi danh sách.');
    }
  }

  async function handleSaveNote(listId: string, creatorId: string) {
    try {
      await api.updateShortlistNote(listId, creatorId, noteDraft);
      setEditingNoteKey(null);
      loadShortlists();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu ghi chú.');
    }
  }

  async function handleExportList(list: EnrichedShortlist) {
    const ids = list.entries.map((e) => e.creatorId);
    if (ids.length === 0) return;
    const blob = await api.exportCreatorsCsv({ creatorIds: ids });
    downloadCsvBlob(blob, `${list.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'danh-sach'}.csv`);
  }

  if (error) {
    return <ErrorState message={error} onRetry={loadShortlists} />;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Danh sách nhà sáng tạo đã lưu</h2>
          <p className="text-xs text-slate-500">
            Phân loại các kênh tiềm năng theo chiến dịch hoặc ngành hàng, thêm ghi chú đánh giá, so sánh và xuất CSV.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          Tạo danh sách mới
        </button>
      </div>

      {showCreate && (
        <SectionCard title="Tạo danh sách đã lưu">
          <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            <div>
              <label htmlFor="sl-name" className="block text-xs font-medium text-slate-700 mb-1">
                Tên danh sách
              </label>
              <input
                id="sl-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="VD: KOC Mỹ phẩm Quý 2"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="sl-niche" className="block text-xs font-medium text-slate-700 mb-1">
                Ngành hàng / Ngách
              </label>
              <input
                id="sl-niche"
                type="text"
                value={niche}
                onChange={(e) => setNiche(e.target.value)}
                placeholder="VD: Làm đẹp & Chăm sóc da"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="sl-desc" className="block text-xs font-medium text-slate-700 mb-1">
                Ghi chú / Tiêu chí
              </label>
              <input
                id="sl-desc"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Tiêu chí chọn lọc kênh..."
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div className="md:col-span-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={creating}
                className="px-4 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50"
              >
                {creating ? 'Đang tạo...' : 'Tạo danh sách'}
              </button>
            </div>
          </form>
        </SectionCard>
      )}

      {loading ? (
        <SectionCard title="Đang tải danh sách đã lưu">
          <TableSkeleton rows={4} cols={4} />
        </SectionCard>
      ) : shortlists.length === 0 ? (
        <SectionCard>
          <EmptyState
            title="Chưa có danh sách nào"
            description="Tạo danh sách mới để lưu lại các nhà sáng tạo TikTok tiềm năng trong quá trình tìm kiếm."
          />
        </SectionCard>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Shortlists Sidebar */}
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
            {shortlists.map((list) => {
              const isSelected = activeList?.id === list.id;
              return (
                <div
                  key={list.id}
                  className={`p-4 transition-colors ${isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveId(list.id)}
                      className="text-left flex-1 min-w-0"
                    >
                      <div className="text-sm font-semibold text-slate-900 truncate">{list.name}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {translateCategory(list.niche)} · {list.entries.length} kênh · Cập nhật{' '}
                        {formatShortDate(list.updatedAt)}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteList(list.id)}
                      aria-label={`Xóa danh sách ${list.name}`}
                      className="text-slate-400 hover:text-red-600 p-1 rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Active Shortlist Detail */}
          <div className="lg:col-span-8">
            {activeList && (
              <SectionCard
                title={activeList.name}
                subtitle={activeList.description || `Danh sách ngành ${translateCategory(activeList.niche)}`}
                noPadding
                action={
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={activeList.entries.length === 0}
                      onClick={() => onCompareCreators(activeList.entries.map((e) => e.creatorId))}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
                    >
                      <GitCompare className="w-3.5 h-3.5" />
                      So sánh danh sách
                    </button>
                    <button
                      type="button"
                      disabled={activeList.entries.length === 0}
                      onClick={() => handleExportList(activeList)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Xuất CSV
                    </button>
                  </div>
                }
              >
                {activeList.entries.length === 0 ? (
                  <EmptyState
                    title="Danh sách này đang trống"
                    description="Lưu nhà sáng tạo từ trang Khám phá hoặc từ hồ sơ chi tiết của bất kỳ kênh nào."
                  />
                ) : (
                  <div className="divide-y divide-slate-100">
                    {activeList.entries.map((entry) => {
                      const creator = entry.creator;
                      if (!creator) return null;
                      const key = `${activeList.id}:${entry.creatorId}`;
                      const isEditing = editingNoteKey === key;

                      return (
                        <div key={entry.creatorId} className="p-4 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <button
                              type="button"
                              onClick={() => onSelectCreator(creator.id)}
                              className="flex items-center gap-3 text-left group"
                            >
                              <CreatorAvatar
                                src={creator.avatarUrl}
                                name={creator.displayName}
                                size="md"
                              />
                              <div>
                                <div className="text-sm font-semibold text-slate-900 group-hover:text-blue-600">
                                  {creator.displayName}
                                </div>
                                <div className="text-xs text-slate-500">
                                  <span className="font-medium text-slate-700">
                                    {translateTier(creator.computed.tier)}
                                  </span>
                                  {' · '}@{creator.username} · {formatCompactNumber(creator.followers)} follower ·{' '}
                                  {formatPercent(creator.computed.aggregateEr)} ER ·{' '}
                                  {creator.commerce.gmv30dUsd !== null
                                    ? `${formatVnd(creator.commerce.gmv30dUsd)} GMV`
                                    : 'Chưa thu thập GMV'}
                                </div>
                              </div>
                            </button>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingNoteKey(key);
                                  setNoteDraft(entry.note);
                                }}
                                className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
                              >
                                {entry.note ? 'Sửa ghi chú' : 'Thêm ghi chú'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveCreator(activeList.id, entry.creatorId)}
                                aria-label={`Gỡ ${creator.displayName} khỏi ${activeList.name}`}
                                className="p-1.5 text-slate-400 hover:text-red-600 rounded-md"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          {isEditing ? (
                            <div className="flex items-center gap-2 pl-13">
                              <input
                                type="text"
                                value={noteDraft}
                                onChange={(e) => setNoteDraft(e.target.value)}
                                placeholder="Ghi chú đánh giá nội bộ..."
                                className="flex-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveNote(activeList.id, entry.creatorId)}
                                className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700"
                              >
                                Lưu
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingNoteKey(null)}
                                className="px-2.5 py-1.5 text-xs text-slate-600 hover:text-slate-900"
                              >
                                Hủy
                              </button>
                            </div>
                          ) : (
                            entry.note && (
                              <p className="pl-13 text-xs text-slate-600 leading-relaxed">
                                Ghi chú: {entry.note}
                              </p>
                            )
                          )}
                        </div>
                      );
                    })}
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
