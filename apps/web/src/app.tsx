import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Component, useEffect, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import { CookieConsent } from './components/cookies';
import { Button } from './components/ui';
import { Shell } from './components/shell';
import { ApiError } from './lib/api';
import { useMe } from './lib/me';
import { ForgotPage, InvitePage, LoginPage, ResetPage, SignupPage, VerifyEmailPage } from './pages/auth';
import { AnalyticsPage } from './pages/analytics';
import { BillingPage } from './pages/billing';
import { DashboardPage } from './pages/dashboard';
import { LandingPage } from './pages/landing';
import { LinkDetailPage } from './pages/link-detail';
import { EditLinkPage, NewLinkPage } from './pages/link-form';
import { LinksPage } from './pages/links';
import { PrivacyPage, TermsPage } from './pages/legal';
import { ModerationPage } from './pages/moderation';
import { OrdersPage } from './pages/orders';
import { ReportPage } from './pages/report';
import { RevenuePage } from './pages/revenue';
import { SettingsPage } from './pages/settings';
import { UsersPage } from './pages/users';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Jawaban 4xx tidak akan berubah kalau diulang.
      retry: (count, err) => count < 2 && !(err instanceof ApiError && err.status >= 400 && err.status < 500),
    },
  },
});

function AdminOnly() {
  const { data: me } = useMe();
  return me && me.role !== 'USER' ? <Outlet /> : <Navigate to="/dasbor" replace />;
}
function SuperAdminOnly() {
  const { data: me } = useMe();
  return me?.role === 'SUPER_ADMIN' ? <Outlet /> : <Navigate to="/dasbor" replace />;
}

/** Halaman baru dibuka dari atas. Tombol kembali tetap memulihkan posisi gulir. */
function ScrollToTop() {
  const { pathname, hash } = useLocation();
  const kind = useNavigationType();
  useEffect(() => {
    if (kind !== 'POP' && !hash) scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname]);
  return null;
}

/** Kalau tampilan gagal digambar, beri jalan keluar daripada layar kosong. */
class CrashScreen extends Component<{ children: ReactNode }, { crashed: boolean }> {
  override state = { crashed: false };
  static getDerivedStateFromError = () => ({ crashed: true });
  override render() {
    if (!this.state.crashed) return this.props.children;
    return (
      <main className="mx-auto max-w-sm px-4 py-24 text-center">
        <h1 className="text-2xl font-semibold">Halaman ini gagal ditampilkan</h1>
        <p className="mb-6 mt-2 text-ink-soft">Data yang sudah tersimpan tidak hilang.</p>
        <Button onClick={() => location.reload()}>Muat ulang</Button>
      </main>
    );
  }
}

export function App() {
  return (
    <CrashScreen>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <ScrollToTop />
          <Routes>
            <Route path="/masuk" element={<LoginPage />} />
            <Route path="/daftar" element={<SignupPage />} />
            <Route path="/ketentuan" element={<TermsPage />} />
            <Route path="/privasi" element={<PrivacyPage />} />
            <Route path="/lapor" element={<ReportPage />} />
            <Route path="/lupa-password" element={<ForgotPage />} />
            <Route path="/reset-password" element={<ResetPage />} />
            <Route path="/verifikasi-email" element={<VerifyEmailPage />} />
            <Route path="/undangan" element={<InvitePage />} />
            <Route path="/" element={<LandingPage />} />
            <Route element={<Shell />}>
              <Route path="/dasbor" element={<DashboardPage />} />
              <Route path="/analitik" element={<AnalyticsPage />} />
              <Route path="/link" element={<LinksPage />} />
              <Route path="/link/baru" element={<NewLinkPage />} />
              <Route path="/link/:id" element={<LinkDetailPage />} />
              <Route path="/link/:id/ubah" element={<EditLinkPage />} />
              <Route path="/paket" element={<BillingPage />} />
              <Route element={<AdminOnly />}>
                <Route path="/pesanan" element={<OrdersPage />} />
                <Route path="/laporan" element={<ModerationPage />} />
                <Route path="/pengguna" element={<UsersPage />} />
              </Route>
              <Route element={<SuperAdminOnly />}>
                <Route path="/pemasukan" element={<RevenuePage />} />
                <Route path="/pengaturan" element={<SettingsPage />} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
          <CookieConsent />
        </BrowserRouter>
      </QueryClientProvider>
    </CrashScreen>
  );
}
