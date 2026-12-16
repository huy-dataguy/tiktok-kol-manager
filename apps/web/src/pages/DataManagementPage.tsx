import React, { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { apiGet, apiPut } from '../api/client';
import { AddKolModal } from '../components/AddKolModal';
import { ImportKolModal } from '../components/ImportKolModal';
import { formatShortDate } from '../lib/metrics';
import type { CapabilityAuditItem, CreatorComputedSummary, OverviewResponse } from '../shared/types';
import { DataStatusText, ErrorState, SectionCard, TableSkeleton } from '../components/ui';

export function DataManagementPage() {
  const [capabilities, setCapabilities] = useState<CapabilityAuditItem[]>([]);
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [creators, setCreators] = useState<CreatorComputedSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<import('../lib/api').SyncStatusSummary | null>(null);
  const [syncBusy, setSyncBusy] = useState<string | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [showAddKol, setShowAddKol] = useState(false);
  const [scoring, setScoring] = useState<{
    weights: { er: number; medianViews: number; growth: number; consistency: number; cadence: number };
    minViewsForScore: number;
  } | null>(null);
  const [scoringSaving, setScoringSaving] = useState(false);

  // Snapshot form state
  const [snapCreatorId, setSnapCreatorId] = useState('');
  const [snapFollowers, setSnapFollowers] = useState('');
  const [snapLikes, setSnapLikes] = useState('');
  const [savingSnap, setSavingSnap] = useState(false);

  // Manual creator ingestion form state
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [category, setCategory] = useState('Beauty & Skincare');
  const [followers, setFollowers] = useState('');
  const [totalLikes, setTotalLikes] = useState('');
  const [bio, setBio] = useState('');
  const [ingesting, setIngesting] = useState(false);

  const loadData = () => {
    setLoading(true);
    setError(null);
    Promise.all([api.getCapabilities(), api.getCreators({ page: 1, pageSize: 50 })])
      .then(([capRes, crRes]) => {
        setCapabilities(capRes.capabilities);
        setOverview(capRes.overview);
        setCreators(crRes.items);
        if (crRes.items.length > 0) {
          const current = crRes.items.find((c) => c.id === snapCreatorId) ?? crRes.items[0];
          setSnapCreatorId(current.id);
          setSnapFollowers((value) => value || String(current.followers + 3500));
          setSnapLikes((value) => value || String(current.totalLikes + 85000));
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Không thể tải bảng kiểm toán dữ liệu.'))
      .finally(() => setLoading(false));
    api
      .getSyncStatus()
      .then(setSyncStatus)
      .catch(() => setSyncStatus(null));
  };

  async function handleRunSync(job: string) {
    setSyncBusy(job);
    setError(null);
    setNotice(null);
    try {
      await api.runSync(job);
      setNotice(`Đã chạy đồng bộ dtk (${job}).`);
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không chạy được đồng bộ dtk (chỉ admin và môi trường local có dtk).');
    } finally {
      setSyncBusy(null);
    }
  }

  useEffect(() => {
    loadData();
    apiGet<{
      weights: { er: number; medianViews: number; growth: number; consistency: number; cadence: number };
      minViewsForScore: number;
    }>('/settings/scoring')
      .then(setScoring)
      .catch(() => {});
  }, []);

  async function saveScoring() {
    if (!scoring) return;
    setScoringSaving(true);
    setError(null);
    setNotice(null);
    try {
      await apiPut('/settings/scoring', scoring);
      setNotice('Đã lưu cấu hình scoring.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được scoring.');
    } finally {
      setScoringSaving(false);
    }
  }


  async function handleRecordSnapshot(e: React.FormEvent) {
    e.preventDefault();
    setSavingSnap(true);
    setError(null);
    setNotice(null);
    try {
      await api.recordSnapshot({
        creatorId: snapCreatorId,
        followers: Number(snapFollowers),
        totalLikes: Number(snapLikes),
      });
      setNotice('Đã lưu bản ghi lịch sử hồ sơ mới mà không ghi đè các mốc quan sát trước đó.');
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu bản ghi lịch sử.');
    } finally {
      setSavingSnap(false);
    }
  }

  async function handleIngestCreator(e: React.FormEvent) {
    e.preventDefault();
    setIngesting(true);
    setError(null);
    setNotice(null);
    try {
      const created = await api.ingestCreator({
        username,
        displayName,
        mainCategory: category,
        followers: Number(followers),
        totalLikes: Number(totalLikes),
        bio,
      });
      setNotice(
        `Đã nhập hồ sơ @${created.username} vào hệ thống.`
      );
      setUsername('');
      setDisplayName('');
      setFollowers('');
      setTotalLikes('');
      setBio('');
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể nhập hồ sơ nhà sáng tạo.');
    } finally {
      setIngesting(false);
    }
  }

  if (error && capabilities.length === 0) {
    return <ErrorState message={error} onRetry={loadData} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Quản lý dữ liệu & vận hành dtk</h2>
          <p className="text-xs text-slate-500">
            Đồng bộ dữ liệu công khai từ dtk, thêm KOL, import CSV và cấu hình cách tính điểm.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowImport(true)}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
          >
            Import CSV
          </button>
          <button
            type="button"
            onClick={() => setShowAddKol(true)}
            className="px-3.5 py-2 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700"
          >
            + Thêm KOL
          </button>
        </div>
      </div>
      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg px-4 py-3 text-xs font-medium">
          {notice}
        </div>
      )}
      {error && <ErrorState message={error} />}

      {/* Capability Audit Matrix */}
      <SectionCard
        title="Bảng kiểm toán dữ liệu thu thập được"
        subtitle="Các nhóm dữ liệu công khai TikTok đã thu thập qua dtk và mức độ bao phủ"
        noPadding
      >
        {loading ? (
          <TableSkeleton rows={6} cols={4} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="py-2.5 pl-5 pr-3">Tính năng / Mô-đun</th>
                  <th className="py-2.5 px-3">Phân loại</th>
                  <th className="py-2.5 px-3 text-right">Độ phủ</th>
                  <th className="py-2.5 px-3">Nguồn dữ liệu</th>
                  <th className="py-2.5 pl-3 pr-5">Ghi chú vận hành</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {capabilities.map((cap) => (
                  <tr key={cap.feature} className="hover:bg-slate-50/70">
                    <td className="py-3 pl-5 pr-3 font-medium text-slate-900">{cap.feature}</td>
                    <td className="py-3 px-3">
                      <DataStatusText status={cap.status} />
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900">
                      {cap.coveragePct !== null ? `${cap.coveragePct}%` : '—'}
                    </td>
                    <td className="py-3 px-3 text-slate-700">{cap.backingSource}</td>
                    <td className="py-3 pl-3 pr-5 text-slate-500 max-w-md">{cap.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {/* dtk crawl sync (local stack only; Vercel has dtkApi down by design) */}
      <SectionCard
        title="Đồng bộ dữ liệu thật từ dtk (môi trường local)"
        subtitle="dtk Postgres + worker chỉ chạy local; trên Vercel các nút này sẽ báo lỗi vì không kết nối được dtk"
        noPadding
      >
        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
            <div className="rounded-md border border-slate-200 p-3">
              <div className="text-slate-500">dtk database</div>
              <div className="font-mono font-semibold mt-1 text-slate-900">
                {syncStatus?.dtkDatabase ?? '—'}
              </div>
            </div>
            {(['snapshots', 'archive', 'metrics', 'alerts'] as const).map((key) => (
              <div key={key} className="rounded-md border border-slate-200 p-3">
                <div className="text-slate-500 capitalize">{key}</div>
                <div className="font-mono font-semibold mt-1 text-slate-900">
                  {syncStatus?.[key]?.status ?? '—'}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {formatShortDate(syncStatus?.[key]?.last_ok_at ?? null)}
                </div>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(['all', 'snapshots', 'archive', 'metrics', 'alerts'] as const).map((job) => (
              <button
                key={job}
                type="button"
                disabled={syncBusy !== null}
                onClick={() => handleRunSync(job)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40"
              >
                {syncBusy === job ? 'Đang chạy...' : `Đồng bộ ${job}`}
              </button>
            ))}
            <span className="text-[11px] text-slate-500 ml-auto">
              Watchlist: {syncStatus?.watchlist.total ?? 0} kênh · lỗi {syncStatus?.watchlist.failing ?? 0}
            </span>
          </div>
        </div>
      </SectionCard>

      {/* Operational Ingestion & Snapshot Forms */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SectionCard
          title="Ghi nhận bản ghi lịch sử hồ sơ"
          subtitle="Lưu thêm mốc follower & lượt thích theo thời gian"
        >
          <form onSubmit={handleRecordSnapshot} className="space-y-3.5 text-xs">
            <div>
              <label htmlFor="snap-creator" className="block font-medium text-slate-700 mb-1">
                Nhà sáng tạo mục tiêu
              </label>
              <select
                id="snap-creator"
                value={snapCreatorId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSnapCreatorId(id);
                  const found = creators.find((c) => c.id === id);
                  if (found) {
                    setSnapFollowers(String(found.followers + 3500));
                    setSnapLikes(String(found.totalLikes + 85000));
                  }
                }}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              >
                {creators.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.displayName} (@{c.username}) — {c.computed.snapshotCount} bản ghi
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="snap-followers" className="block font-medium text-slate-700 mb-1">
                  Follower ghi nhận
                </label>
                <input
                  id="snap-followers"
                  type="number"
                  min={0}
                  required
                  value={snapFollowers}
                  onChange={(e) => setSnapFollowers(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono tabular-nums text-xs text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="snap-likes" className="block font-medium text-slate-700 mb-1">
                  Tổng lượt thích ghi nhận
                </label>
                <input
                  id="snap-likes"
                  type="number"
                  min={0}
                  required
                  value={snapLikes}
                  onChange={(e) => setSnapLikes(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono tabular-nums text-xs text-slate-900"
                />
              </div>
            </div>
            <div className="flex items-center justify-between pt-1">
              <span className="text-slate-500">
                Đồng bộ gần nhất: {formatShortDate(overview?.freshness.latestCollectionAt)}
              </span>
              <button
                type="submit"
                disabled={savingSnap}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50"
              >
                {savingSnap ? 'Đang lưu...' : 'Lưu bản ghi'}
              </button>
            </div>
          </form>
        </SectionCard>

        <SectionCard
          title="Nhập hồ sơ nhà sáng tạo mới"
          subtitle="Thêm hồ sơ mới với các thông tin công khai: username, tên hiển thị, ngành hàng, follower, lượt thích"
        >
          <form onSubmit={handleIngestCreator} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="ing-username" className="block font-medium text-slate-700 mb-1">
                  TikTok Username
                </label>
                <input
                  id="ing-username"
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="VD: minh.reviewvn"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="ing-display" className="block font-medium text-slate-700 mb-1">
                  Tên hiển thị
                </label>
                <input
                  id="ing-display"
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="VD: Minh Review"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900"
                />
              </div>
            </div>
            <div>
              <label htmlFor="ing-category" className="block font-medium text-slate-700 mb-1">
                Ngành hàng chính
              </label>
              <select
                id="ing-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              >
                <option value="Beauty & Skincare">Làm đẹp & Chăm sóc da</option>
                <option value="Tech & Gadgets">Công nghệ & Phụ kiện</option>
                <option value="Fashion & Style">Thời trang & Phong cách</option>
                <option value="Food & Kitchen">Ẩm thực & Bếp núc</option>
                <option value="Fitness & Wellness">Thể hình & Sức khỏe</option>
                <option value="Home & Living">Nhà cửa & Đời sống</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="ing-followers" className="block font-medium text-slate-700 mb-1">
                  Follower
                </label>
                <input
                  id="ing-followers"
                  type="number"
                  min={0}
                  required
                  value={followers}
                  onChange={(e) => setFollowers(e.target.value)}
                  placeholder="150000"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono tabular-nums text-xs text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="ing-likes" className="block font-medium text-slate-700 mb-1">
                  Tổng lượt thích
                </label>
                <input
                  id="ing-likes"
                  type="number"
                  min={0}
                  required
                  value={totalLikes}
                  onChange={(e) => setTotalLikes(e.target.value)}
                  placeholder="3200000"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono tabular-nums text-xs text-slate-900"
                />
              </div>
            </div>
            <div>
              <label htmlFor="ing-bio" className="block font-medium text-slate-700 mb-1">
                Mô tả tiểu sử (tùy chọn)
              </label>
              <input
                id="ing-bio"
                type="text"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Giới thiệu ngắn về kênh..."
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
            </div>
            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={ingesting}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50"
              >
                {ingesting ? 'Đang nhập...' : 'Thêm hồ sơ nhà sáng tạo'}
              </button>
            </div>
          </form>
        </SectionCard>
      </div>

      <SectionCard
        title="Cấu hình chấm điểm KOL/KOC (scoring)"
        subtitle="Trọng số dùng khi tính điểm tổng hợp từ dữ liệu công khai: ER, median views, tăng trưởng, độ đều và nhịp đăng"
      >
        {!scoring ? (
          <p className="text-xs text-slate-500">Chưa tải được cấu hình scoring.</p>
        ) : (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {(
                [
                  ['er', 'Engagement rate'],
                  ['medianViews', 'Median views'],
                  ['growth', 'Growth'],
                  ['consistency', 'Consistency'],
                  ['cadence', 'Posting cadence'],
                ] as const
              ).map(([key, label]) => (
                <div key={key}>
                  <label className="flex items-center justify-between font-medium text-slate-700 mb-1">
                    <span>{label}</span>
                    <span className="font-mono tabular-nums text-slate-500">
                      {Math.round(scoring.weights[key] * 100)}%
                    </span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={scoring.weights[key]}
                    onChange={(e) =>
                      setScoring({
                        ...scoring,
                        weights: { ...scoring.weights, [key]: Number(e.target.value) },
                      })
                    }
                    className="w-full"
                  />
                </div>
              ))}
              <div>
                <label htmlFor="scoring-min-views" className="block font-medium text-slate-700 mb-1">
                  Min views để tính score
                </label>
                <input
                  id="scoring-min-views"
                  type="number"
                  value={scoring.minViewsForScore}
                  onChange={(e) => setScoring({ ...scoring, minViewsForScore: Number(e.target.value) })}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono tabular-nums text-xs text-slate-900"
                />
              </div>
            </div>
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <span className="text-slate-500">
                Tổng trọng số:{' '}
                <strong className={Math.abs(Object.values(scoring.weights).reduce((a, b) => a + b, 0) - 1) < 0.01 ? 'text-emerald-700' : 'text-amber-700'}>
                  {Object.values(scoring.weights).reduce((a, b) => a + b, 0).toFixed(2)}
                </strong>
              </span>
              <button
                type="button"
                disabled={scoringSaving}
                onClick={() => void saveScoring()}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-40"
              >
                {scoringSaving ? 'Đang lưu...' : 'Lưu scoring'}
              </button>
            </div>
          </div>
        )}
      </SectionCard>

      {showImport && (
        <ImportKolModal
          onClose={() => setShowImport(false)}
          onImported={() => loadData()}
        />
      )}
      {showAddKol && (
        <AddKolModal
          onClose={() => setShowAddKol(false)}
          onAdded={() => {
            setNotice('Đã thêm KOL vào watchlist theo dõi.');
            loadData();
          }}
        />
      )}
    </div>
  );
}
