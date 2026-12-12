import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth/AuthProvider';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { DiscoveryPage } from './pages/DiscoveryPage';
import { KolsPage } from './pages/KolsPage';
import { KolDetailPage } from './pages/KolDetailPage';
import { ComparePage } from './pages/ComparePage';
import { BookingsPage } from './pages/BookingsPage';
import { CampaignsPage } from './pages/CampaignsPage';
import { AlertsPage } from './pages/AlertsPage';
import { SettingsPage } from './pages/SettingsPage';

export function App() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="login-wrap">
        <div className="muted">Đang khôi phục phiên đăng nhập...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route element={<Layout />}>
        <Route index element={<DashboardPage />} />
        <Route path="discovery" element={<DiscoveryPage />} />
        <Route path="kols" element={<KolsPage />} />
        <Route path="kols/:id" element={<KolDetailPage />} />
        <Route path="compare" element={<ComparePage />} />
        <Route path="bookings" element={<BookingsPage />} />
        <Route path="campaigns" element={<CampaignsPage />} />
        <Route path="alerts" element={<AlertsPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
