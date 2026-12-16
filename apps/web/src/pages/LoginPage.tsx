import { useState } from 'react';
import { useAuth } from '../auth/AuthProvider';

export function LoginPage() {
  const { login } = useAuth();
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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng nhập thất bại');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-[#F6F8FB]">
      <div className="hidden lg:flex flex-col justify-between bg-[#1B2638] text-white p-12">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-white/10 border border-white/20 flex items-center justify-center">
            <svg width="22" height="22" viewBox="0 0 28 28" fill="none" aria-hidden="true">
              <path
                d="M6.5 16.5H10L12.5 9.5L15.75 18.5L18.25 13.5H21.5"
                stroke="white"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="21.5" cy="13.5" r="2" fill="#3B82F6" />
            </svg>
          </div>
          <span className="font-bold text-xl tracking-tight">CreatorPulse</span>
        </div>

        <div className="max-w-lg space-y-5">
          <div className="text-xs font-semibold uppercase tracking-widest text-blue-300">
            TikTok Creator Intelligence
          </div>
          <h1 className="text-3xl font-bold leading-tight">
            Chọn đúng nhà sáng tạo.
            <br />
            Lập chiến dịch nhanh hơn.
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Khám phá KOL/KOC TikTok Việt Nam, phân tích hiệu suất video, shortlist theo ngân sách,
            quản lý chiến dịch và báo cáo — tất cả trong một workspace.
          </p>
          <div className="grid grid-cols-3 gap-4 pt-4 border-t border-white/10 text-xs">
            <div>
              <div className="font-mono text-xl font-semibold text-white">144+</div>
              <div className="text-slate-400 mt-1">KOC beauty &amp; real crawl dtk</div>
            </div>
            <div>
              <div className="font-mono text-xl font-semibold text-white">6 tháng</div>
              <div className="text-slate-400 mt-1">lịch sử hiệu suất</div>
            </div>
            <div>
              <div className="font-mono text-xl font-semibold text-white">1 nơi</div>
              <div className="text-slate-400 mt-1">từ chọn người đến báo cáo</div>
            </div>
          </div>
        </div>

        <p className="text-[11px] text-slate-400">
          Dữ liệu công khai từ TikTok (dtk) + bộ dữ liệu mẫu minh hoạ có ghi rõ nguồn gốc.
        </p>
      </div>

      <div className="flex items-center justify-center p-6">
        <form
          onSubmit={onSubmit}
          className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-sm p-8 space-y-5"
        >
          <div>
            <div className="lg:hidden flex items-center gap-2 mb-6">
              <span className="font-bold text-lg text-slate-900">CreatorPulse</span>
            </div>
            <h2 className="text-lg font-semibold text-slate-900">Đăng nhập workspace</h2>
            <p className="text-xs text-slate-500 mt-1">Dùng tài khoản brand team được cấp.</p>
          </div>

          {error ? (
            <div className="bg-red-50 border border-red-200 text-red-800 rounded-md px-3.5 py-2.5 text-xs">
              {error}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700" htmlFor="login-email">
              Email công việc
            </label>
            <input
              id="login-email"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
              type="email"
              placeholder="ban@thuonghieu.vn"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="username"
              required
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700" htmlFor="login-password">
              Mật khẩu
            </label>
            <input
              id="login-password"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center px-4 py-2.5 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 transition-colors"
          >
            {submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
          </button>

          <div className="text-[11px] text-slate-500 text-center">
            Quên mật khẩu? Liên hệ quản trị viên workspace.
          </div>
        </form>
      </div>
    </div>
  );
}
