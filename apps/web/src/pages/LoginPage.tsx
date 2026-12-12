import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng nhập thất bại');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="login-shell">
      <div className="login-aside">
        <div className="login-aside-brand">
          <div className="brand-mark">G</div>
          <div>
            <div className="brand-name">Glowbase</div>
            <div className="brand-sub">Beauty KOC workspace</div>
          </div>
        </div>
        <div className="login-pitch">
          <div className="eyebrow" style={{ color: '#c4b5fd' }}>Dành cho brand team</div>
          <h1>Chọn đúng người.<br />Lên campaign nhanh hơn.</h1>
          <p>
            Dữ liệu KOC ngành làm đẹp, shortlist theo ngân sách, mô phỏng reach và
            theo dõi hiệu quả booking — tất cả trong một workspace.
          </p>
          <div className="login-points">
            <div><strong>144</strong><span>KOC beauty đang theo dõi</span></div>
            <div><strong>6 tháng</strong><span>lịch sử hiệu suất</span></div>
            <div><strong>1 nơi</strong><span>từ chọn người đến báo cáo</span></div>
          </div>
        </div>
        <div className="login-aside-foot">Dữ liệu công khai từ TikTok · cập nhật hằng ngày</div>
      </div>

      <div className="login-main">
        <form className="login-card" onSubmit={onSubmit}>
          <div className="login-head">
            <h2>Đăng nhập workspace</h2>
            <p className="muted small">Dùng tài khoản brand team được cấp.</p>
          </div>

          {error ? <div className="banner banner-error">{error}</div> : null}

          <div className="field" style={{ marginBottom: 12 }}>
            <label>Email công việc</label>
            <input
              className="input"
              type="email"
              placeholder="ban@thuonghieu.vn"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="username"
              required
            />
          </div>

          <div className="field" style={{ marginBottom: 18 }}>
            <label>Mật khẩu</label>
            <input
              className="input"
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
          </div>

          <button className="btn btn-primary btn-lg" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
          </button>

          <div className="muted small" style={{ marginTop: 16, textAlign: 'center' }}>
            Quên mật khẩu? Liên hệ quản trị viên workspace.
          </div>
        </form>
      </div>
    </div>
  );
}
