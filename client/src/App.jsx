import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ProtectedRoute, PublicOnlyRoute } from './components/auth/ProtectedRoute.jsx';
import { AppProvider } from './context/AppContext.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { AppLayout } from './layouts/AppLayout.jsx';
import { AdminPortalPage } from './pages/AdminPortalPage.jsx';
import { CitizenPortalPage } from './pages/CitizenPortalPage.jsx';
import { HomePage } from './pages/HomePage.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { NotFoundPage } from './pages/NotFoundPage.jsx';
import { RegisterPage } from './pages/RegisterPage.jsx';
import { SystemStatusPage } from './pages/SystemStatusPage.jsx';
import { UnauthorizedPage } from './pages/UnauthorizedPage.jsx';
import { WorkerPortalPage } from './pages/WorkerPortalPage.jsx';
import { ROLES } from './utils/constants.js';

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<HomePage />} />
        <Route path="system-status" element={<SystemStatusPage />} />
        <Route path="unauthorized" element={<UnauthorizedPage />} />

        <Route element={<PublicOnlyRoute />}>
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
        </Route>

        <Route element={<ProtectedRoute allowedRoles={[ROLES.CITIZEN]} />}>
          <Route path="citizen" element={<CitizenPortalPage />} />
        </Route>

        <Route element={<ProtectedRoute allowedRoles={[ROLES.DEPARTMENT_ADMIN]} />}>
          <Route path="admin" element={<AdminPortalPage />} />
        </Route>

        <Route element={<ProtectedRoute allowedRoles={[ROLES.FIELD_WORKER]} />}>
          <Route path="worker" element={<WorkerPortalPage />} />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AuthProvider>
        <BrowserRouter
          future={{
            v7_startTransition: true,
            v7_relativeSplatPath: true,
          }}
        >
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </AppProvider>
  );
}
