import React, { useEffect, useState } from 'react';
import { Bookmark, Plus, X } from 'lucide-react';
import { api, type EnrichedShortlist } from '../lib/api';

interface SaveToShortlistModalProps {
  creatorIds: string[];
  creatorLabel: string;
  onClose: () => void;
  onSaved?: () => void;
}

export function SaveToShortlistModal({
  creatorIds,
  creatorLabel,
  onClose,
  onSaved,
}: SaveToShortlistModalProps) {
  const [shortlists, setShortlists] = useState<EnrichedShortlist[]>([]);
  const [selectedListId, setSelectedListId] = useState<string>('');
  const [note, setNote] = useState('');
  const [creatingNew, setCreatingNew] = useState(false);
  const [newName, setNewName] = useState('');
  const [newNiche, setNewNiche] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getShortlists()
      .then((res) => {
        if (!active) return;
        setShortlists(res.items);
        if (res.items.length > 0) {
          setSelectedListId(res.items[0].id);
        } else {
          setCreatingNew(true);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Không thể tải danh sách đã lưu.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      let targetListId = selectedListId;
      if (creatingNew) {
        if (!newName.trim()) {
          setError('Vui lòng nhập tên cho danh sách mới.');
          setSaving(false);
          return;
        }
        const created = await api.createShortlist({
          name: newName.trim(),
          description: '',
          niche: newNiche.trim() || 'Chung',
        });
        targetListId = created.id;
      }

      if (!targetListId) {
        setError('Vui lòng chọn một danh sách.');
        setSaving(false);
        return;
      }

      for (const cid of creatorIds) {
        await api.addCreatorToShortlist(targetListId, cid, note);
      }
      onSaved?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu vào danh sách.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-shortlist-title"
      className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-md overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Bookmark className="w-4 h-4 text-blue-600" />
            <h2 id="save-shortlist-title" className="text-sm font-semibold text-slate-900">
              Lưu vào danh sách
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="text-slate-400 hover:text-slate-600 p-1 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <p className="text-xs text-slate-600">
            Đang lưu <span className="font-semibold text-slate-900">{creatorLabel}</span> vào danh sách theo dõi.
          </p>

          {loading ? (
            <div className="h-24 bg-slate-100 rounded-md animate-pulse" />
          ) : (
            <>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setCreatingNew(false)}
                  disabled={shortlists.length === 0}
                  className={`flex-1 py-1.5 px-3 text-xs font-medium rounded-md transition-colors ${
                    !creatingNew
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 disabled:opacity-40'
                  }`}
                >
                  Danh sách có sẵn
                </button>
                <button
                  type="button"
                  onClick={() => setCreatingNew(true)}
                  className={`flex-1 py-1.5 px-3 text-xs font-medium rounded-md transition-colors inline-flex items-center justify-center gap-1 ${
                    creatingNew
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tạo danh sách mới
                </button>
              </div>

              {!creatingNew ? (
                <div>
                  <label htmlFor="shortlist-select" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Chọn danh sách
                  </label>
                  <select
                    id="shortlist-select"
                    value={selectedListId}
                    onChange={(e) => setSelectedListId(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                  >
                    {shortlists.map((list) => (
                      <option key={list.id} value={list.id}>
                        {list.name} ({list.entries.length} nhà sáng tạo)
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label htmlFor="new-shortlist-name" className="block text-xs font-medium text-slate-700 mb-1">
                      Tên danh sách
                    </label>
                    <input
                      id="new-shortlist-name"
                      type="text"
                      required
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="VD: KOC Mỹ phẩm Quý 2"
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label htmlFor="new-shortlist-niche" className="block text-xs font-medium text-slate-700 mb-1">
                      Ngành hàng / Chiến dịch mục tiêu
                    </label>
                    <input
                      id="new-shortlist-niche"
                      type="text"
                      value={newNiche}
                      onChange={(e) => setNewNiche(e.target.value)}
                      placeholder="VD: Làm đẹp & Chăm sóc da"
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                    />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="shortlist-note" className="block text-xs font-medium text-slate-700 mb-1">
                  Ghi chú đánh giá (không bắt buộc)
                </label>
                <textarea
                  id="shortlist-note"
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Lý do phù hợp với brief, mức GPM mục tiêu hoặc hướng tiếp cận..."
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                />
              </div>
            </>
          )}

          {error && <p className="text-xs text-red-700 font-medium">{error}</p>}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving || loading}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 transition-colors"
            >
              {saving ? 'Đang lưu...' : 'Lưu nhà sáng tạo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
