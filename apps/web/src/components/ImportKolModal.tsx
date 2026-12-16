import { useRef, useState } from 'react';
import { X } from 'lucide-react';
import { apiPost } from '../api/client';

interface ImportRowResult {
  line: number;
  input: string;
  status: 'imported' | 'skipped' | 'failed';
  handle?: string;
  error?: string;
}

interface ImportBatchResponse {
  totalRows: number;
  offset: number;
  batchSize: number;
  processed: number;
  imported: number;
  skipped: number;
  failed: number;
  hasMore: boolean;
  results: ImportRowResult[];
}

interface Progress {
  total: number;
  done: number;
  imported: number;
  skipped: number;
  failed: number;
}

const BATCH_SIZE = 10;

export function ImportKolModal({ onClose, onImported }: { onClose: () => void; onImported?: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [csv, setCsv] = useState('');
  const [niche, setNiche] = useState('beauty');
  const [autoWatch, setAutoWatch] = useState(true);
  const [backfillPages, setBackfillPages] = useState(0);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [problems, setProblems] = useState<ImportRowResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);

  async function onPickFile(file: File | null) {
    setError(null);
    setProgress(null);
    setProblems([]);
    setFinished(false);
    if (!file) {
      setFileName('');
      setCsv('');
      return;
    }
    if (file.size > 500_000) {
      setError('File CSV quá lớn (giới hạn 500 KB).');
      return;
    }
    setFileName(file.name);
    setCsv(await file.text());
  }

  async function runImport() {
    if (!csv) return;
    setRunning(true);
    setError(null);
    setProblems([]);
    setFinished(false);
    setProgress({ total: 0, done: 0, imported: 0, skipped: 0, failed: 0 });

    const collected: ImportRowResult[] = [];
    let offset = 0;
    let totals = { imported: 0, skipped: 0, failed: 0 };
    try {
      for (;;) {
        const result = await apiPost<ImportBatchResponse>('/kols/import', {
          csv,
          offset,
          batchSize: BATCH_SIZE,
          niche: niche.trim() || undefined,
          autoWatch,
          backfillPages,
        });
        totals = {
          imported: totals.imported + result.imported,
          skipped: totals.skipped + result.skipped,
          failed: totals.failed + result.failed,
        };
        collected.push(...result.results.filter((row) => row.status !== 'imported'));
        setProblems([...collected]);
        setProgress({ total: result.totalRows, done: offset + result.processed, ...totals });
        offset += result.processed;
        if (!result.hasMore || result.processed === 0) break;
      }
      setFinished(true);
      onImported?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import thất bại');
    } finally {
      setRunning(false);
    }
  }

  const percent = progress && progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
          <h2 className="text-sm font-semibold text-slate-900">Import KOL/KOC từ CSV</h2>
          <button type="button" disabled={running} onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1 rounded-md disabled:opacity-40" aria-label="Đóng">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-4 text-xs overflow-y-auto">
          {error && <div className="bg-red-50 border border-red-200 text-red-800 rounded-md px-3 py-2">{error}</div>}
          <div>
            <label htmlFor="import-csv-file" className="block font-medium text-slate-700 mb-1">File CSV</label>
            <input
              ref={fileRef}
              id="import-csv-file"
              type="file"
              accept=".csv,text/csv"
              disabled={running}
              onChange={(e) => void onPickFile(e.target.files?.[0] ?? null)}
              className="block w-full text-xs text-slate-700 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:bg-slate-100 file:text-slate-700 file:font-medium hover:file:bg-slate-200"
            />
            {fileName && <div className="text-slate-500 mt-1.5">{fileName}</div>}
            <div className="text-slate-500 mt-1.5">
              Cần cột <code>handle</code> hoặc <code>tiktok_url</code>. Cột tùy chọn: <code>niche</code>, <code>tier</code>, <code>notes</code>.
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="import-niche" className="block font-medium text-slate-700 mb-1">Niche mặc định</label>
              <input id="import-niche" type="text" value={niche} disabled={running} onChange={(e) => setNiche(e.target.value)} placeholder="beauty" className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900" />
            </div>
            <div>
              <label htmlFor="import-backfill" className="block font-medium text-slate-700 mb-1">Backfill (pages)</label>
              <input id="import-backfill" type="number" min={0} max={5} value={backfillPages} disabled={running} onChange={(e) => setBackfillPages(Number(e.target.value))} className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900" />
            </div>
            <div>
              <span className="block font-medium text-slate-700 mb-1">Theo dõi 24h</span>
              <label className="flex items-center gap-2 text-slate-700 pt-1.5 cursor-pointer">
                <input type="checkbox" checked={autoWatch} disabled={running} onChange={(e) => setAutoWatch(e.target.checked)} className="rounded border-slate-300 text-blue-600" />
                Thêm vào watchlist
              </label>
            </div>
          </div>

          {progress && (
            <div>
              <div className="text-slate-500 mb-1.5">
                {progress.done}/{progress.total || '?'} dòng · {progress.imported} mới · {progress.skipped} trùng · {progress.failed} lỗi
              </div>
              <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full bg-blue-600 transition-all" style={{ width: `${percent}%` }} />
              </div>
            </div>
          )}

          {problems.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-md px-3 py-2 max-h-40 overflow-auto">
              <strong>Dòng cần kiểm tra:</strong>
              <ul className="list-disc pl-4 mt-1 space-y-0.5">
                {problems.slice(0, 50).map((row) => (
                  <li key={`${row.line}-${row.input}`}>
                    Dòng {row.line} · {row.input || '(trống)'} · {row.status} · {row.error ?? ''}
                  </li>
                ))}
              </ul>
              {problems.length > 50 && <div className="mt-1">… và {problems.length - 50} dòng khác</div>}
            </div>
          )}

          {finished && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-md px-3 py-2">
              Import xong. Kiểm tra danh sách KOL; dữ liệu follower/video sẽ về sau khi dtk thu thập.
            </div>
          )}

          <p className="text-slate-500 leading-relaxed">
            Import chạy theo lô {BATCH_SIZE} profile để tránh quá tải dtk. Mặc định không backfill để watchlist tự thu thập trong 24h; bật backfill nếu cần lịch sử ngay.
          </p>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" disabled={running} onClick={onClose} className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40">Đóng</button>
            <button
              type="button"
              disabled={!csv || running}
              onClick={() => void runImport()}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-40"
            >
              {running ? `Đang import ${progress?.done ?? 0}/${progress?.total || '?'}...` : 'Bắt đầu import'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
