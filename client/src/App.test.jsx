import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProvider } from './context/AppContext.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { AppRoutes } from './App.jsx';
import * as healthService from './services/healthService.js';

vi.mock('./services/healthService.js');

const ROUTER_FUTURE = {
  v7_startTransition: true,
  v7_relativeSplatPath: true,
};

const MOCK_HEALTH_RESPONSE = {
  success: true,
  statusCode: 200,
  data: {
    status: 'ok',
    service: 'resolvex-api',
    environment: 'test',
    timestamp: '2026-12-14T09:00:00.000Z',
    uptimeSeconds: 42,
    database: {
      configured: false,
      connected: false,
      state: 'unconfigured',
    },
    integrations: {
      cloudinaryConfigured: false,
    },
  },
};

describe('ResolveX Frontend Foundation', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('renders AppLayout, product roles, and live API health status', async () => {
    vi.mocked(healthService.fetchHealthStatus).mockResolvedValue(MOCK_HEALTH_RESPONSE);

    render(
      <AppProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/']} future={ROUTER_FUTURE}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </AppProvider>
    );

    expect(screen.getByRole('heading', { name: /ResolveX/i })).toBeInTheDocument();
    expect(screen.getByText('CITIZEN')).toBeInTheDocument();
    expect(screen.getByText('DEPARTMENT_ADMIN')).toBeInTheDocument();
    expect(screen.getByText('FIELD_WORKER')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('API Healthy')).toBeInTheDocument();
    });
    expect(screen.getByText('Operational')).toBeInTheDocument();
  });

  it('renders SystemStatusPage diagnostics for /system-status', async () => {
    vi.mocked(healthService.fetchHealthStatus).mockResolvedValue(MOCK_HEALTH_RESPONSE);

    render(
      <AppProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/system-status']} future={ROUTER_FUTURE}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </AppProvider>
    );

    expect(screen.getByRole('heading', { name: /System Health/i })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('resolvex-api')).toBeInTheDocument();
    });
  });

  it('renders NotFoundPage for unknown routes', async () => {
    vi.mocked(healthService.fetchHealthStatus).mockResolvedValue(MOCK_HEALTH_RESPONSE);

    render(
      <AppProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/unknown-path']} future={ROUTER_FUTURE}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </AppProvider>
    );

    expect(screen.getByRole('heading', { name: /Page not found/i })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('API Healthy')).toBeInTheDocument();
    });
  });
});
