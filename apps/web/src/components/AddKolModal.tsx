import { useState } from 'react';
import { X } from 'lucide-react';
import { apiPost } from '../api/client';

interface AddKolResult {
  kol: { id: string; nickname: string };
  warnings: string[];
}

export function AddKolModal({ onClose, onAdded }: { onClose: () => void; onAdded?: (kolId: string) => void }) {
  const [input, setInput] = useState('');
  const [niche, setNiche] = useState('');
  const [tags, setTags] = useState('');
  const [backfillPages, setBackfillPages] = useState(5);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);

  async function handleSubmit() {
    setSubmitting(true);
    setError(null);
    setWarnings([]);
    try {
      const result = await apiPost<AddKolResult>('/kols', {
        input: input.trim(),
        niche: niche.trim() || undefined,
        tags: tags.split(',').map((tag) => tag.trim()).filter(Boolean),
        backfillPages,
      });
      setWarnings(result.warnings ?? []);
      onAdded?.(result.kol.id);
      if ((result.warnings ?? []).length === 0) onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thêm được KOL');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Thêm KOL/KOC qua dtk</h2>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1 rounded-md" aria-label="Đóng">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-4 text-xs">
          {error && <div className="bg-red-50 border border-red-200 text-red-800 rounded-md px-3 py-2">{error}</div>}
          {warnings.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-md px-3 py-2">
              Đã thêm KOL nhưng có cảnh báo:
              <ul className="list-disc pl-4 mt-1 space-y-0.5">
                {warnings.map((warning) => <li key={warning}>{warning}</li>)}
              </ul>
            </div>
          )}
          <div>
            <label htmlFor="add-kol-input" className="block font-medium text-slate-700 mb-1">Handle, link profile hoặc secUid</label>
            <input
              id="add-kol-input"
              type="text"
              placeholder="@username hoặc https://www.tiktok.com/@username"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="add-kol-niche" className="block font-medium text-slate-700 mb-1">Ngành hàng (niche)</label>
              <input
                id="add-kol-niche"
                type="text"
                placeholder="beauty, food, mom-baby..."
                value={niche}
                onChange={(e) => setNiche(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="add-kol-backfill" className="block font-medium text-slate-700 mb-1">Backfill (pages)</label>
              <input
                id="add-kol-backfill"
                type="number"
                min={0}
                max={20}
                value={backfillPages}
                onChange={(e) => setBackfillPages(Number(e.target.value))}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono tabular-nums text-xs text-slate-900"
              />
            </div>
          </div>
          <div>
            <label htmlFor="add-kol-tags" className="block font-medium text-slate-700 mb-1">Tags (cách nhau bằng dấu phẩy)</label>
            <input
              id="add-kol-tags"
              type="text"
              placeholder="hanoi, review, tet-2027"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
          </div>
          <p className="text-slate-500 leading-relaxed">
            Hệ thống sẽ resolve profile qua dtk, thêm vào watchlist 24h và chạy backfill nếu được chọn. Backfill chỉ lấy metadata hiện tại, không lấy được view/like quá khứ.
          </p>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" onClick={onClose} className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50">Hủy</button>
            <button
              type="button"
              disabled={!input.trim() || submitting}
              onClick={() => void handleSubmit()}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-40"
            >
              {submitting ? 'Đang resolve...' : 'Thêm và theo dõi'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
