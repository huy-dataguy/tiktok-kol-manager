import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiPost } from '../api/client';
import { Modal } from './ui';

interface AddKolResult {
  kol: { id: string; nickname: string };
  warnings: string[];
}

export function AddKolModal({
  onClose,
  onAdded,
}: {
  onClose: () => void;
  onAdded?: (kolId: string) => void;
}) {
  const queryClient = useQueryClient();
  const [input, setInput] = useState('');
  const [niche, setNiche] = useState('');
  const [tags, setTags] = useState('');
  const [backfillPages, setBackfillPages] = useState(5);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);

  const mutation = useMutation({
    mutationFn: () =>
      apiPost<AddKolResult>('/kols', {
        input: input.trim(),
        niche: niche.trim() || undefined,
        tags: tags
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean),
        backfillPages,
      }),
    onSuccess: (result) => {
      setWarnings(result.warnings ?? []);
      void queryClient.invalidateQueries({ queryKey: ['kols'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      if (onAdded) onAdded(result.kol.id);
      if ((result.warnings ?? []).length === 0) onClose();
    },
    onError: (err) => setError(err instanceof Error ? err.message : 'Không thêm được KOL'),
  });

  return (
    <Modal title="Thêm KOL/KOC" onClose={onClose}>
      {error ? <div className="banner banner-error">{error}</div> : null}
      {warnings.length > 0 ? (
        <div className="banner">
          Đã thêm KOL nhưng có cảnh báo:
          <ul style={{ margin: '6px 0 0 18px' }}>
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="field" style={{ marginBottom: 12 }}>
        <label>Handle, link profile hoặc secUid</label>
        <input
          className="input"
          placeholder="@username hoặc https://www.tiktok.com/@username"
          value={input}
          onChange={(event) => setInput(event.target.value)}
        />
      </div>

      <div className="grid grid-2" style={{ marginBottom: 12 }}>
        <div className="field">
          <label>Ngành hàng (niche)</label>
          <input
            className="input"
            placeholder="food, beauty, mom-baby..."
            value={niche}
            onChange={(event) => setNiche(event.target.value)}
          />
        </div>
        <div className="field">
          <label>Backfill (pages)</label>
          <input
            className="input"
            type="number"
            min={0}
            max={20}
            value={backfillPages}
            onChange={(event) => setBackfillPages(Number(event.target.value))}
          />
        </div>
      </div>

      <div className="field" style={{ marginBottom: 12 }}>
        <label>Tags (cách nhau bằng dấu phẩy)</label>
        <input
          className="input"
          placeholder="hanoi, review, tet-2027"
          value={tags}
          onChange={(event) => setTags(event.target.value)}
        />
      </div>

      <div className="muted small">
        Hệ thống sẽ resolve profile qua data engine, thêm vào watchlist 24h và chạy backfill nếu được
        chọn. Backfill chỉ lấy metadata hiện tại, không lấy được view/like quá khứ.
      </div>

      <div className="modal-actions">
        <button className="btn btn-ghost" onClick={onClose}>
          Huỷ
        </button>
        <button
          className="btn btn-primary"
          disabled={!input.trim() || mutation.isPending}
          onClick={() => {
            setError(null);
            mutation.mutate();
          }}
        >
          {mutation.isPending ? 'Đang resolve...' : 'Thêm và theo dõi'}
        </button>
      </div>
    </Modal>
  );
}
