import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ProtectedRoute, PublicOnlyRoute } from './components/auth/ProtectedRoute.jsx';
import { AppProvider } from './context/AppContext.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { SocketProvider } from './context/SocketContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { AppLayout } from './layouts/AppLayout.jsx';
import { AuthLayout } from './layouts/AuthLayout.jsx';
import { AdminAnalyticsPage } from './pages/AdminAnalyticsPage.jsx';
import { AdminPortalPage } from './pages/AdminPortalPage.jsx';
import { AdminSlaPage } from './pages/AdminSlaPage.jsx';
import { AdminUsersPage } from './pages/AdminUsersPage.jsx';
import { CitizenPortalPage } from './pages/CitizenPortalPage.jsx';
import { HomePage } from './pages/HomePage.jsx';
import { IncidentDetailPage } from './pages/IncidentDetailPage.jsx';
import { IncidentMapPage } from './pages/IncidentMapPage.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { NotFoundPage } from './pages/NotFoundPage.jsx';
import { RegisterPage } from './pages/RegisterPage.jsx';
import { ReportIncidentPage } from './pages/ReportIncidentPage.jsx';
import { SystemStatusPage } from './pages/SystemStatusPage.jsx';
import { UnauthorizedPage } from './pages/UnauthorizedPage.jsx';
import { WorkerPortalPage } from './pages/WorkerPortalPage.jsx';
import { WorkerTaskDetailPage } from './pages/WorkerTaskDetailPage.jsx';
import { ROLES } from './utils/constants.js';

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AuthLayout />}>
        <Route element={<PublicOnlyRoute />}>
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
        </Route>
      </Route>

      <Route element={<AppLayout />}>
        <Route index element={<HomePage />} />
        <Route path="system-status" element={<SystemStatusPage />} />
        <Route path="unauthorized" element={<UnauthorizedPage />} />

        <Route element={<ProtectedRoute allowedRoles={[ROLES.CITIZEN]} />}>
          <Route path="citizen" element={<CitizenPortalPage />} />
          <Route path="citizen/report" element={<ReportIncidentPage />} />
          <Route path="citizen/map" element={<IncidentMapPage />} />
          <Route path="citizen/incidents/:id" element={<IncidentDetailPage />} />
        </Route>

        <Route element={<ProtectedRoute allowedRoles={[ROLES.DEPARTMENT_ADMIN]} />}>
          <Route path="admin" element={<AdminPortalPage />} />
          <Route path="admin/sla" element={<AdminSlaPage />} />
          <Route path="admin/analytics" element={<AdminAnalyticsPage />} />
          <Route path="admin/map" element={<IncidentMapPage />} />
          <Route path="admin/users" element={<AdminUsersPage />} />
          <Route path="admin/incidents/:id" element={<IncidentDetailPage />} />
        </Route>

        <Route element={<ProtectedRoute allowedRoles={[ROLES.FIELD_WORKER]} />}>
          <Route path="worker" element={<WorkerPortalPage />} />
          <Route path="worker/map" element={<IncidentMapPage />} />
          <Route path="worker/tasks/:id" element={<WorkerTaskDetailPage />} />
          <Route path="worker/incidents/:id" element={<IncidentDetailPage />} />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <AppProvider>
      <ToastProvider>
        <AuthProvider>
          <SocketProvider>
            <BrowserRouter
              future={{
                v7_startTransition: true,
                v7_relativeSplatPath: true,
              }}
            >
              <AppRoutes />
            </BrowserRouter>
          </SocketProvider>
        </AuthProvider>
      </ToastProvider>
    </AppProvider>
  );
}
