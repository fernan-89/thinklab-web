import { Navigate, Route, Routes } from 'react-router-dom';
import { hasAccessKeys, homeOf, onlyRequests } from './auth/access';
import { useSession } from './auth/session';
import { Layout } from './components/Layout';
import { Rail } from './components/Rail';
import { useT } from './i18n';
import { AccessKeysPage } from './pages/AccessKeys';
import { AssetsPage } from './pages/Assets';
import { ApprovalsPage } from './pages/Approvals';
import { DiscoveryPage } from './pages/Discovery';
import { IncidentsPage } from './pages/Incidents';
import { KnowledgePage } from './pages/Knowledge';
import { IntegrationsPage } from './pages/Integrations';
import { HealthPage } from './pages/Health';
import { AlertsPage } from './pages/Alerts';
import { BackupsPage } from './pages/Backups';
import { RecoveryPage } from './pages/Recovery';
import { PatchesPage } from './pages/Patches';
import { CapacityPage } from './pages/Capacity';
import { VendorsPage } from './pages/Vendors';
import { LicensesPage } from './pages/Licenses';
import { ProcurementPage } from './pages/Procurement';
import { NetworkPage } from './pages/Network';
import { CloudCostsPage } from './pages/CloudCosts';
import { CloudInventoryPage } from './pages/CloudInventory';
import { ProblemsPage } from './pages/Problems';
import { ServiceRequestsPage } from './pages/ServiceRequests';
import { LoginPage } from './pages/Login';
import { SsoCompletePage } from './pages/SsoComplete';
import { AuditPage } from './pages/Audit';
import { PlanPage } from './pages/Plan';
import { PromisesPage } from './pages/Promises';
import { QuickInstallPage } from './pages/QuickInstall';
import { StockPage } from './pages/Stock';
import { TopologyPage } from './pages/Topology';

export function App() {
  const t = useT();
  const { session, restoring } = useSession();
  if (restoring) return <p className="muted" style={{ padding: '2rem' }}>{t('app.restoring')}</p>;
  return (
    <>
      <Rail />
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/sso/complete" element={<SsoCompletePage />} />
        <Route element={session ? <Layout /> : <Navigate to="/login" replace />}>
          <Route path="/promises" element={onlyRequests(session) ? <Navigate to="/requests" replace /> : <PromisesPage />} />
          <Route path="/assets" element={<AssetsPage />} />
          <Route path="/approvals" element={<ApprovalsPage />} />
          <Route path="/integrations" element={<IntegrationsPage />} />
          <Route path="/health" element={<HealthPage />} />
          <Route path="/alerts" element={<AlertsPage />} />
          <Route path="/backups" element={<BackupsPage />} />
          <Route path="/recovery" element={<RecoveryPage />} />
          <Route path="/patches" element={<PatchesPage />} />
          <Route path="/capacity" element={<CapacityPage />} />
          <Route path="/vendors" element={<VendorsPage />} />
          <Route path="/licenses" element={<LicensesPage />} />
          <Route path="/procurement" element={<ProcurementPage />} />
          <Route path="/network" element={<NetworkPage />} />
          <Route path="/cloud-costs" element={<CloudCostsPage />} />
          <Route path="/cloud-inventory" element={<CloudInventoryPage />} />
          <Route path="/incidents" element={<IncidentsPage />} />
          <Route path="/knowledge" element={<KnowledgePage />} />
          <Route path="/problems" element={<ProblemsPage />} />
          <Route path="/requests" element={<ServiceRequestsPage />} />
          <Route path="/discovery" element={<DiscoveryPage />} />
          <Route path="/topology" element={<TopologyPage />} />
          <Route path="/audit" element={<AuditPage />} />
          <Route path="/plan" element={<PlanPage />} />
          <Route path="/quick-install" element={<QuickInstallPage />} />
          <Route path="/access-keys" element={hasAccessKeys(session) ? <AccessKeysPage /> : <Navigate to="/" replace />} />
          <Route path="/stock" element={<StockPage />} />
        </Route>
        <Route path="*" element={<Navigate to={session ? homeOf(session) : '/login'} replace />} />
      </Routes>
    </>
  );
}
