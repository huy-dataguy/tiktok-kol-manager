import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('admin@local.test');
  const [password, setPassword] = useState('admin12345');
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
    <div className="login-wrap">
      <form className="login-card" onSubmit={onSubmit}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
          <div className="brand-mark" style={{ background: 'linear-gradient(135deg,#6d5efc,#22d3ee)' }}>
            K
          </div>
          <div>
            <h1 className="login-title">KOL Intel</h1>
            <div className="muted small">Theo dõi KOL/KOC TikTok</div>
          </div>
        </div>

        {error ? <div className="banner banner-error">{error}</div> : null}

        <div className="field" style={{ marginBottom: 12 }}>
          <label>Email</label>
          <input
            className="input"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="username"
            required
          />
        </div>

        <div className="field" style={{ marginBottom: 16 }}>
          <label>Mật khẩu</label>
          <input
            className="input"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            required
          />
        </div>

        <button className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
          {submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
        </button>

        <div className="muted small" style={{ marginTop: 14, textAlign: 'center' }}>
          Tài khoản seed mặc định: <code>admin@local.test</code> / <code>admin12345</code>
        </div>
      </form>
    </div>
  );
}
