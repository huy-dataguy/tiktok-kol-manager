import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { useBrand, type BrandProfile } from '../brand/BrandProvider';
import { Avatar, Badge } from '../components/ui';
import { formatMoney } from '../utils/format';

const CATEGORIES = ['Beauty', 'Skincare', 'Makeup', 'Haircare', 'Fragrance', 'Wellness', 'Lifestyle'];

export function SettingsPage() {
  const { brand, save, saving } = useBrand();
  const { user } = useAuth();
  const [form, setForm] = useState<BrandProfile>(brand);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setForm(brand), [brand]);

  function update<K extends keyof BrandProfile>(key: K, value: BrandProfile[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    setError(null);
    try {
      await save({
        ...form,
        website: form.website?.trim() ? form.website.trim() : null,
        monthlyBudget:
          form.monthlyBudget === null || Number.isNaN(form.monthlyBudget)
            ? null
            : Number(form.monthlyBudget),
        cpm: Number(form.cpm),
      });
      setMessage('Đã lưu hồ sơ thương hiệu.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được hồ sơ');
    }
  }

  return (
    <div>
      <div className="topbar">
        <div>
          <div className="eyebrow">Workspace</div>
          <h1 className="page-title" style={{ marginTop: 4 }}>Cài đặt thương hiệu</h1>
          <p className="page-sub">
            Thông tin này dùng để tính giá cast, gợi ý ngân sách và hiển thị trong báo cáo gửi
            team.
          </p>
        </div>
      </div>

      {message ? <div className="banner banner-success">{message}</div> : null}
      {error ? <div className="banner banner-error">{error}</div> : null}

      <div className="settings-grid">
        <form className="card card-pad" onSubmit={onSubmit}>
          <div className="section-head">
            <div>
              <h2 className="section-title">Hồ sơ thương hiệu</h2>
              <div className="muted small">Hiển thị ở sidebar và các báo cáo.</div>
            </div>
            <Badge tone="brand">{form.category}</Badge>
          </div>

          <div className="grid grid-2">
            <div className="field">
              <label>Tên thương hiệu</label>
              <input
                className="input"
                value={form.name}
                onChange={(event) => update('name', event.target.value)}
                required
              />
            </div>
            <div className="field">
              <label>Ngành hàng</label>
              <select
                className="select"
                value={form.category}
                onChange={(event) => update('category', event.target.value)}
              >
                {CATEGORIES.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Website</label>
              <input
                className="input"
                type="url"
                placeholder="https://thuonghieu.vn"
                value={form.website ?? ''}
                onChange={(event) => update('website', event.target.value)}
              />
            </div>
            <div className="field">
              <label>CPM dùng để ước tính giá (VND / 1.000 views)</label>
              <input
                className="input"
                type="number"
                min={10000}
                step={10000}
                value={form.cpm}
                onChange={(event) => update('cpm', Number(event.target.value))}
              />
            </div>
            <div className="field">
              <label>Ngân sách gợi ý mỗi tháng (VND)</label>
              <input
                className="input"
                type="number"
                min={0}
                step={1000000}
                placeholder="800000000"
                value={form.monthlyBudget ?? ''}
                onChange={(event) =>
                  update('monthlyBudget', event.target.value === '' ? null : Number(event.target.value))
                }
              />
            </div>
            <div className="field">
              <label>Tiền tệ</label>
              <select
                className="select"
                value={form.currency}
                onChange={(event) => update('currency', event.target.value)}
              >
                <option value="VND">VND</option>
                <option value="USD">USD</option>
              </select>
            </div>
          </div>

          <div className="settings-note">
            <strong>CPM hiện tại:</strong> {new Intl.NumberFormat('vi-VN').format(form.cpm)}đ / 1.000
            views. Giá cast hiển thị là ước tính từ median views × CPM; rate đã đàm phán (nếu có)
            sẽ được ưu tiên.
          </div>

          <div className="modal-actions">
            <button className="btn btn-primary" disabled={saving}>
              {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
            </button>
          </div>
        </form>

        <div className="settings-side">
          <div className="card card-pad">
            <h2 className="section-title">Tài khoản</h2>
            <div className="account-row">
              <Avatar name={user?.displayName ?? 'Brand'} />
              <div>
                <div style={{ fontWeight: 700 }}>{user?.displayName ?? '—'}</div>
                <div className="muted small">{user?.email ?? '—'}</div>
              </div>
              <Badge tone="default">{user?.role ?? '—'}</Badge>
            </div>
            <div className="muted small" style={{ marginTop: 12 }}>
              Cần thêm thành viên hoặc đổi quyền? Liên hệ admin workspace.
            </div>
          </div>

          <div className="card card-pad">
            <h2 className="section-title">Dữ liệu & đo lường</h2>
            <ul className="settings-list">
              <li><span>Nguồn</span><strong>TikTok công khai</strong></li>
              <li><span>Cập nhật</span><strong>Hằng ngày</strong></li>
              <li><span>Lịch sử</span><strong>6 tháng / KOC</strong></li>
              <li><span>Ngân sách gợi ý</span><strong>{formatMoney(form.monthlyBudget)}</strong></li>
            </ul>
            <div className="muted small" style={{ marginTop: 10 }}>
              Cần nhập danh sách KOC riêng hoặc chạy đồng bộ? Admin có thể mở trang{' '}
              <Link to="/admin" className="link-inline">Vận hành dữ liệu</Link>.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
