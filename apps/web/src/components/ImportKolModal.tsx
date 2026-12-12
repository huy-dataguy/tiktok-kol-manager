import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiPost } from '../api/client';
import { Modal } from './ui';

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

export function ImportKolModal({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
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
        setProgress({
          total: result.totalRows,
          done: offset + result.processed,
          ...totals,
        });

        offset += result.processed;
        if (!result.hasMore || result.processed === 0) break;
      }

      setFinished(true);
      void queryClient.invalidateQueries({ queryKey: ['kols'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import thất bại');
    } finally {
      setRunning(false);
    }
  }

  const percent =
    progress && progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <Modal title="Import KOL/KOC từ CSV" onClose={running ? () => undefined : onClose}>
      {error ? <div className="banner banner-error">{error}</div> : null}

      <div className="field" style={{ marginBottom: 12 }}>
        <label>File CSV</label>
        <input
          ref={fileRef}
          type="file"
          accept=".csv,text/csv"
          disabled={running}
          onChange={(event) => void onPickFile(event.target.files?.[0] ?? null)}
        />
        {fileName ? <div className="muted small" style={{ marginTop: 6 }}>{fileName}</div> : null}
        <div className="muted small" style={{ marginTop: 6 }}>
          Cần cột <code>handle</code> hoặc <code>tiktok_url</code>. Các cột tuỳ chọn:{' '}
          <code>niche</code>, <code>tier</code>, <code>notes</code>.
        </div>
      </div>

      <div className="grid grid-3" style={{ marginBottom: 12 }}>
        <div className="field">
          <label>Niche mặc định</label>
          <input
            className="input"
            value={niche}
            disabled={running}
            onChange={(event) => setNiche(event.target.value)}
            placeholder="beauty"
          />
        </div>
        <div className="field">
          <label>Backfill (pages)</label>
          <input
            className="input"
            type="number"
            min={0}
            max={5}
            value={backfillPages}
            disabled={running}
            onChange={(event) => setBackfillPages(Number(event.target.value))}
          />
        </div>
        <div className="field">
          <label>Theo dõi 24h</label>
          <label
            className="muted small"
            style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 8 }}
          >
            <input
              type="checkbox"
              checked={autoWatch}
              disabled={running}
              onChange={(event) => setAutoWatch(event.target.checked)}
            />
            Thêm vào watchlist
          </label>
        </div>
      </div>

      {progress ? (
        <div style={{ marginBottom: 12 }}>
          <div className="muted small" style={{ marginBottom: 6 }}>
            {progress.done}/{progress.total || '?'} dòng · {progress.imported} mới ·{' '}
            {progress.skipped} trùng · {progress.failed} lỗi
          </div>
          <div style={{ height: 8, borderRadius: 999, background: '#eef2f6', overflow: 'hidden' }}>
            <div
              style={{
                height: '100%',
                width: `${percent}%`,
                background: '#2563eb',
                transition: 'width .2s ease',
              }}
            />
          </div>
        </div>
      ) : null}

      {problems.length > 0 ? (
        <div className="banner" style={{ maxHeight: 180, overflow: 'auto' }}>
          <strong>Dòng cần kiểm tra:</strong>
          <ul style={{ margin: '6px 0 0 18px' }}>
            {problems.slice(0, 50).map((row) => (
              <li key={`${row.line}-${row.input}`}>
                Dòng {row.line} · {row.input || '(trống)'} · {row.status} · {row.error ?? ''}
              </li>
            ))}
          </ul>
          {problems.length > 50 ? (
            <div className="muted small">… và {problems.length - 50} dòng khác</div>
          ) : null}
        </div>
      ) : null}

      {finished ? (
        <div className="banner" style={{ marginBottom: 12 }}>
          Import xong. Kiểm tra danh sách KOL; dữ liệu follower/video sẽ về sau khi dtk thu thập.
        </div>
      ) : null}

      <div className="muted small">
        Import chạy theo lô {BATCH_SIZE} profile để tránh quá tải dtk. Mặc định không backfill để
        watchlist tự thu thập trong 24h; bật backfill nếu cần lịch sử ngay.
      </div>

      <div className="modal-actions">
        <button className="btn btn-ghost" disabled={running} onClick={onClose}>
          Đóng
        </button>
        <button
          className="btn btn-primary"
          disabled={!csv || running}
          onClick={() => void runImport()}
        >
          {running ? `Đang import ${progress?.done ?? 0}/${progress?.total || '?'}...` : 'Bắt đầu import'}
        </button>
      </div>
    </Modal>
  );
}
