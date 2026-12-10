import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuthStore } from './stores/authStore.js';
import { useQueryClient } from '@tanstack/react-query';
import { socket, connectSocket, disconnectSocket } from './api/socket.js';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import MainLayout from './components/layout/MainLayout.jsx';
import { useEffect, lazy, Suspense, useState } from 'react';
import { isWorkspaceUI } from './utils/featureFlags.js';

// Login is eager (always needed first) — everything else is code-split
import LoginPage from './pages/LoginPage.jsx';
import TenantSelectPage from './pages/TenantSelectPage.jsx';

// Lazy-loaded pages: each becomes its own chunk, downloaded on first visit
const DashboardPage = lazy(() => import('./pages/DashboardPage.jsx'));
const DocumentsPage = lazy(() => import('./pages/DocumentsPage.jsx'));
const ProcessingPage = lazy(() => import('./pages/ProcessingPage.jsx'));
const ReviewPage = lazy(() => import('./pages/ReviewPage.jsx'));
const CostsPage = lazy(() => import('./pages/CostsPage.jsx'));
const AssistantPage = lazy(() => import('./pages/AssistantPage.jsx'));
const SettingsPage = lazy(() => import('./pages/SettingsPage.jsx'));
const TemplatesPage = lazy(() => import('./pages/TemplatesPage.jsx'));
const CatalogPage = lazy(() => import('./pages/CatalogPage.jsx'));
const BatchPage = lazy(() => import('./pages/BatchPage.jsx'));
const SearchPage = lazy(() => import('./pages/SearchPage.jsx'));
const SuperAdminPage = lazy(() => import('./pages/SuperAdminPage.jsx'));
const SuperAdminChangePasswordPage = lazy(() => import('./pages/SuperAdminChangePasswordPage.jsx'));
const CompliancePage = lazy(() => import('./pages/CompliancePage.jsx'));
const RiskRegisterPage = lazy(() => import('./pages/RiskRegisterPage.jsx'));
const ForensicPage   = lazy(() => import('./pages/ForensicPage.jsx'));
const AuditPage      = lazy(() => import('./pages/AuditPage.jsx'));
const SchemaExplorerPage = lazy(() => import('./pages/SchemaExplorerPage.jsx'));
const CestinoPage = lazy(() => import('./pages/CestinoPage.jsx'));
const HelpPage = lazy(() => import('./pages/HelpPage.jsx'));
const WorkspaceShell = lazy(() => import('./pages/WorkspaceShell.jsx'));

function RouteFallback() {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', padding: 'var(--space-3xl)' }}>
      <div className="spinner lg" />
    </div>
  );
}

import { useParams } from 'react-router-dom';

// Redesign 4.0: i vecchi percorsi reindirizzano a /workspace quando il flag è attivo
function WorkspaceRedirect() {
  const { tenantSlug } = useParams();
  const { search } = useLocation();
  return <Navigate to={`/${tenantSlug}/workspace${search}`} replace />;
}

function ProtectedRoute({ children }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const { tenantSlug } = useParams();

  // Senza slug nel path non esiste una login tenant sensata: meglio la landing
  // di selezione che il vecchio percorso fittizio /login/login
  if (!isAuthenticated) return <Navigate to={tenantSlug ? `/${tenantSlug}/login` : '/'} replace />;
  return children;
}

function SuperAdminRoute({ children }) {
  const token = localStorage.getItem('documind_token');
  if (!token) return <Navigate to="/superadmin/login" replace />;
  try {
    const payload = JSON.parse(atob(token.split('.')[1]));
    const now = Math.floor(Date.now() / 1000);
    // Allow both SUPER_ADMIN and SUPER_AUDITOR
    if ((payload.role !== 'SUPER_ADMIN' && payload.role !== 'SUPER_AUDITOR') || (payload.exp && payload.exp < now)) {
      return <Navigate to="/superadmin/login" replace />;
    }
  } catch {
    return <Navigate to="/superadmin/login" replace />;
  }
  return children;
}

export default function App() {
  const { isAuthenticated, fetchMe } = useAuthStore();
  const queryClient = useQueryClient();
  const [licenseExpiredMsg, setLicenseExpiredMsg] = useState(null);
  const workspaceUI = isWorkspaceUI();

  useEffect(() => {
    const handleLicenseExpired = (e) => {
      setLicenseExpiredMsg(e.detail || 'La licenza del prodotto è scaduta.');
    };
    window.addEventListener('documind:license-expired', handleLicenseExpired);
    return () => window.removeEventListener('documind:license-expired', handleLicenseExpired);
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      fetchMe();
      connectSocket();

      // Throttle dashboard invalidations (noisy during bulk processing)
      let dashboardTimer = null;
      const scheduleDashboardInvalidate = () => {
        if (dashboardTimer) return;
        dashboardTimer = setTimeout(() => {
          queryClient.invalidateQueries({ queryKey: ['dashboard'] });
          dashboardTimer = null;
        }, 2000);
      };

      // Throttle ANCHE lista documenti + contatori: durante un batch il worker emette
      // moltissimi eventi e invalidare a ogni evento scatenava una raffica di
      // GET /api/documents che saturava il pool DB (PgBouncer query_wait_timeout → 500).
      let listTimer = null;
      const scheduleListInvalidate = () => {
        if (listTimer) return;
        listTimer = setTimeout(() => {
          queryClient.invalidateQueries({ queryKey: ['documents'], refetchType: 'active' });
          queryClient.invalidateQueries({ queryKey: ['queue-counts'], refetchType: 'active' });
          listTimer = null;
        }, 1000);
      };

      const handleUpdate = (payload) => {
        const docId = payload?.docId;
        // Granular: update only the affected document detail + list (list refetch is cheap)
        if (docId) {
          queryClient.invalidateQueries({ queryKey: ['document', docId] });
          queryClient.invalidateQueries({ queryKey: ['processing', docId] });
        }
        // List queries are keyed by filters; we invalidate the root key (solo query attive),
        // coalescendo le raffiche di eventi in un refetch al secondo.
        scheduleListInvalidate();
        scheduleDashboardInvalidate();
      };

      socket.on('global-document-update', handleUpdate);
      return () => {
        socket.off('global-document-update', handleUpdate);
        if (dashboardTimer) clearTimeout(dashboardTimer);
        if (listTimer) clearTimeout(listTimer);
        disconnectSocket();
      };
    }
  }, [isAuthenticated, queryClient]);

  return (
    <BrowserRouter>
      <div className="toast-container" id="toast-root" />
      <Routes>
        {/* /login "nudo" (senza tenant): porta alla landing di selezione */}
        <Route path="/login" element={<Navigate to="/" replace />} />
        <Route path="/:tenantSlug/login" element={<LoginPage />} />

        {/* SuperAdmin Dashboard */}
        <Route path="/superadmin/login" element={<LoginPage />} />
        <Route path="/superadmin/change-password" element={
          <Suspense fallback={<RouteFallback />}>
            <SuperAdminChangePasswordPage />
          </Suspense>
        } />
        <Route path="/superadmin/dashboard" element={
          <SuperAdminRoute>
            <ErrorBoundary>
              <Suspense fallback={<RouteFallback />}>
                <SuperAdminPage />
              </Suspense>
            </ErrorBoundary>
          </SuperAdminRoute>
        } />
        
        <Route
          path="/:tenantSlug/*"
          element={
            <ProtectedRoute>
              <MainLayout>
                <ErrorBoundary>
                  <Suspense fallback={<RouteFallback />}>
                    <Routes>
                      <Route path="/" element={<DashboardPage />} />
                      <Route path="/documents" element={workspaceUI ? <WorkspaceRedirect /> : <DocumentsPage />} />
                      <Route path="/workspace" element={<WorkspaceShell />} />
                      <Route path="/processing/:id" element={<ProcessingPage />} />
                      <Route path="/review" element={<ReviewPage />} />
                      <Route path="/templates" element={<TemplatesPage />} />
                      <Route path="/costs" element={<CostsPage />} />
                      <Route path="/assistant" element={<AssistantPage />} />
                      <Route path="/search" element={<SearchPage />} />
                      <Route path="/catalog" element={workspaceUI ? <WorkspaceRedirect /> : <CatalogPage />} />
                      <Route path="/definizione-ambito" element={<CatalogPage />} />
                      {/* Batch/Ingestione: interfaccia code di automazione, raggiungibile anche con la shell 4.0 (navigatore → Automazioni → Elaborazione Batch) */}
                      <Route path="/batch" element={<BatchPage />} />
                      <Route path="/settings" element={<SettingsPage />} />
                      <Route path="/cestino" element={<CestinoPage />} />
                      <Route path="/compliance" element={<CompliancePage />} />
                      <Route path="/risk" element={<RiskRegisterPage />} />
                      <Route path="/forensic"   element={<ForensicPage />} />
                      <Route path="/audit"      element={<AuditPage />} />
                      <Route path="/schema-explorer" element={<SchemaExplorerPage />} />
                      <Route path="/help" element={<HelpPage />} />
                      <Route path="*" element={<Navigate to="/" replace />} />
                    </Routes>
                  </Suspense>
                </ErrorBoundary>
              </MainLayout>
            </ProtectedRoute>
          }
        />
        
        {/* Host "nudo" senza tenant nel path: landing di selezione tenant */}
        <Route path="/" element={<TenantSelectPage />} />
      </Routes>
      
      {/* License Expired Overlay */}
      {licenseExpiredMsg && (
        <div style={{
          position: 'fixed', top: 0, left: 0, width: '100%', height: '100%',
          backgroundColor: 'rgba(0,0,0,0.95)', zIndex: 9999,
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          color: '#fff', textAlign: 'center', padding: '2rem'
        }}>
          <h1 style={{ color: 'var(--danger-500)', fontSize: '2.5rem', marginBottom: '1rem' }}>Accesso Bloccato</h1>
          <p style={{ fontSize: '1.2rem', marginBottom: '2rem', maxWidth: '600px' }}>{licenseExpiredMsg}</p>
          <div style={{ display: 'flex', gap: '1rem' }}>
            <a href="/superadmin/login" style={{ background: 'var(--primary-600)', padding: '0.75rem 1.5rem', borderRadius: '8px', color: '#fff', textDecoration: 'none' }}>
              Pannello Amministrazione
            </a>
          </div>
        </div>
      )}
    </BrowserRouter>
  );
}
