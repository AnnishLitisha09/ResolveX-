import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProvider } from './context/AppContext.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { AppRoutes } from './App.jsx';
import { setAuthToken } from './services/api.js';
import * as authService from './services/authService.js';
import * as healthService from './services/healthService.js';
import * as incidentService from './services/incidentService.js';
import * as notificationService from './services/notificationService.js';

vi.mock('./services/healthService.js');
vi.mock('./services/authService.js');
vi.mock('./services/incidentService.js');
vi.mock('./services/notificationService.js');

const ROUTER_FUTURE = {
  v7_startTransition: true,
  v7_relativeSplatPath: true,
};

function renderWithProviders(initialEntries = ['/']) {
  return render(
    <AppProvider>
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={initialEntries} future={ROUTER_FUTURE}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    </AppProvider>
  );
}

describe('Frontend Authentication & Role-Based Routing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    setAuthToken(null);
    vi.mocked(healthService.fetchHealthStatus).mockResolvedValue({
      success: true,
      statusCode: 200,
      data: { status: 'ok', database: { state: 'connected' } },
    });
    vi.mocked(incidentService.fetchMyIncidents).mockResolvedValue({
      success: true,
      data: { incidents: [], counts: { total: 0, byStatus: {} }, pagination: { page: 1, totalPages: 1, total: 0 } },
    });
    vi.mocked(incidentService.fetchAllIncidents).mockResolvedValue({
      success: true,
      data: { incidents: [], counts: { total: 0, byStatus: {}, byPriority: {} }, pagination: { page: 1, totalPages: 1, total: 0 } },
    });
    vi.mocked(notificationService.fetchNotifications).mockResolvedValue({
      success: true,
      data: { notifications: [], unreadCount: 0 },
    });
  });

  it('redirects unauthenticated access to protected routes to /login without rendering the app navbar', async () => {
    renderWithProviders(['/admin']);

    expect(screen.getByRole('heading', { name: /Sign in to ResolveX/i })).toBeInTheDocument();
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Back to Overview/i }).length).toBeGreaterThanOrEqual(
      1
    );
  });

  it('registers a citizen and redirects to /citizen', async () => {
    vi.mocked(authService.registerCitizen).mockResolvedValue({
      success: true,
      data: {
        token: 'citizen-jwt',
        user: {
          _id: 'u1',
          fullName: 'Alice Citizen',
          email: 'alice@example.com',
          role: 'CITIZEN',
          isActive: true,
        },
      },
    });

    renderWithProviders(['/register']);

    expect(screen.queryByRole('banner')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Alice Citizen' } });
    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: 'alice@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: 'StrongPass1' },
    });
    fireEvent.change(screen.getByLabelText(/Confirm Password/i), {
      target: { value: 'StrongPass1' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Create Citizen Account/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /My Incident Reports/i })).toBeInTheDocument();
    });
    expect(screen.getAllByText('Alice Citizen').length).toBeGreaterThanOrEqual(1);
  });

  it('logs in DEPARTMENT_ADMIN, redirects to /admin, and loads incidents', async () => {
    vi.mocked(authService.loginUser).mockResolvedValue({
      success: true,
      data: {
        token: 'admin-jwt',
        user: {
          _id: 'a1',
          fullName: 'Chief Admin',
          email: 'admin@resolvex.test',
          role: 'DEPARTMENT_ADMIN',
          isActive: true,
        },
      },
    });

    renderWithProviders(['/login']);

    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: 'admin@resolvex.test' },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: 'AdminPass1' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Incident Management Console/i })
      ).toBeInTheDocument();
    });
    expect(screen.getByText('Incidents (0)')).toBeInTheDocument();
  });

  it('blocks CITIZEN from accessing /admin and supports logout', async () => {
    setAuthToken('citizen-jwt');
    vi.mocked(authService.fetchCurrentUser).mockResolvedValue({
      success: true,
      data: {
        user: {
          _id: 'u1',
          fullName: 'Alice Citizen',
          email: 'alice@example.com',
          role: 'CITIZEN',
          isActive: true,
        },
      },
    });
    vi.mocked(authService.logoutUser).mockResolvedValue({ success: true, data: null });

    renderWithProviders(['/admin']);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Access Restricted/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Logout/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Sign in to ResolveX/i })).toBeInTheDocument();
    });
    expect(authService.logoutUser).toHaveBeenCalledTimes(1);
  });

  it('blocks FIELD_WORKER from accessing /admin and redirects to /unauthorized', async () => {
    setAuthToken('worker-jwt');
    vi.mocked(authService.fetchCurrentUser).mockResolvedValue({
      success: true,
      data: {
        user: {
          _id: 'w1',
          fullName: 'Bob Worker',
          email: 'bob@resolvex.test',
          role: 'FIELD_WORKER',
          isActive: true,
        },
      },
    });

    renderWithProviders(['/admin']);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Access Restricted/i })).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: /Go to My Workspace/i })).toHaveAttribute(
      'href',
      '/worker'
    );
  });

  it('displays error message when login fails', async () => {
    vi.mocked(authService.loginUser).mockRejectedValue(new Error('Invalid email or password'));

    renderWithProviders(['/login']);

    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: 'wrong@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: 'Wrong123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Invalid email or password');
    });
  });

  it('fills mock admin and citizen credentials via dev quick-fill buttons', () => {
    renderWithProviders(['/login']);

    fireEvent.click(screen.getByRole('button', { name: /Demo Admin/i }));
    expect(screen.getByLabelText(/Email Address/i)).toHaveValue('demo.admin@resolvex.local');
    expect(screen.getByLabelText(/Password/i)).toHaveValue('AdminDemo123!');

    fireEvent.click(screen.getByRole('button', { name: /Demo Citizen/i }));
    expect(screen.getByLabelText(/Email Address/i)).toHaveValue('citizen.one@resolvex.local');
    expect(screen.getByLabelText(/Password/i)).toHaveValue('CitizenDemo123!');
  });
});
