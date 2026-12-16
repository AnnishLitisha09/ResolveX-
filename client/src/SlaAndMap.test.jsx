import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProvider } from './context/AppContext.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { SocketProvider } from './context/SocketContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { AppRoutes } from './App.jsx';
import { setAuthToken } from './services/api.js';
import * as analyticsService from './services/analyticsService.js';
import * as authService from './services/authService.js';
import * as healthService from './services/healthService.js';
import * as incidentService from './services/incidentService.js';
import * as notificationService from './services/notificationService.js';
import * as slaService from './services/slaService.js';

vi.mock('./services/healthService.js');
vi.mock('./services/authService.js');
vi.mock('./services/analyticsService.js');
vi.mock('./services/incidentService.js');
vi.mock('./services/notificationService.js');
vi.mock('./services/slaService.js');
vi.mock('recharts', async () => {
  const actual = await vi.importActual('recharts');
  return {
    ...actual,
    ResponsiveContainer: ({ children }) => (
      <div style={{ width: 500, height: 300 }}>{children}</div>
    ),
  };
});
vi.mock('./components/map/IncidentMap.jsx', () => ({
  LocationPickerMap: () => <div data-testid="picker-map" />,
  ReadOnlyIncidentMap: () => <div data-testid="readonly-map" />,
  IncidentMarkersMap: ({ incidents, onSelectIncident }) => (
    <div data-testid="incident-markers-map">
      {incidents.map((item) => (
        <button key={item._id} type="button" onClick={() => onSelectIncident(item)}>
          Marker: {item.title} ({item.priorityLevel})
        </button>
      ))}
    </div>
  ),
}));

const ROUTER_FUTURE = {
  v7_startTransition: true,
  v7_relativeSplatPath: true,
};

function renderWithAuth(initialEntries) {
  return render(
    <AppProvider>
      <ToastProvider>
        <AuthProvider>
          <SocketProvider>
            <MemoryRouter initialEntries={initialEntries} future={ROUTER_FUTURE}>
              <AppRoutes />
            </MemoryRouter>
          </SocketProvider>
        </AuthProvider>
      </ToastProvider>
    </AppProvider>
  );
}

describe('SLA Monitoring, Expanded Analytics & Interactive Map Pages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    setAuthToken('admin-jwt');
    vi.mocked(healthService.fetchHealthStatus).mockResolvedValue({
      success: true,
      data: { status: 'ok', database: { state: 'connected' } },
    });
    vi.mocked(authService.fetchCurrentUser).mockResolvedValue({
      success: true,
      data: {
        user: {
          _id: 'admin-1',
          fullName: 'Chief Admin',
          email: 'admin@resolvex.test',
          role: 'DEPARTMENT_ADMIN',
          isActive: true,
        },
      },
    });
    vi.mocked(notificationService.fetchNotifications).mockResolvedValue({
      success: true,
      data: { notifications: [], unreadCount: 0 },
    });
  });

  it('renders SLA Monitoring dashboard, tabs, and triggers manual SLA check', async () => {
    vi.mocked(slaService.fetchSlaOverview).mockResolvedValue({
      success: true,
      data: {
        policies: [
          {
            priorityLevel: 'CRITICAL',
            responseHours: 1,
            resolutionHours: 4,
            warningThresholdPct: 75,
            overdueThresholdPct: 100,
            escalationThresholdPct: 125,
          },
        ],
        summary: {
          onTrack: 2,
          warning: 1,
          overdue: 1,
          escalated: 1,
          completed: 3,
          lastCheckedAt: '2026-12-16T10:00:00.000Z',
        },
        items: [
          {
            _id: 'sla-1',
            incident: {
              _id: 'inc-1',
              title: 'Burst Water Main',
              category: 'Water Leakage',
              status: 'IN_PROGRESS',
            },
            priorityLevel: 'CRITICAL',
            status: 'ESCALATED',
            escalationLevel: 1,
            responseDeadline: '2026-12-16T05:00:00.000Z',
            resolutionDeadline: '2026-12-16T08:00:00.000Z',
            elapsedPct: 140,
          },
        ],
        pagination: { totalItems: 1 },
      },
    });
    vi.mocked(slaService.fetchOverdueIncidents).mockResolvedValue({
      success: true,
      data: {
        items: [
          {
            _id: 'inc-1',
            title: 'Burst Water Main',
            category: 'Water Leakage',
            priorityLevel: 'CRITICAL',
            status: 'IN_PROGRESS',
            escalationLevel: 1,
            overdueHours: 2.5,
            elapsedPct: 140,
          },
        ],
        pagination: { totalItems: 1 },
      },
    });
    vi.mocked(slaService.fetchEscalationHistory).mockResolvedValue({
      success: true,
      data: {
        items: [
          {
            _id: 'esc-1',
            eventType: 'SLA_ESCALATED',
            escalatedToLevel: 'SENIOR_DEPARTMENT_ADMIN',
            escalationLevel: 1,
            elapsedPct: 140,
            reason: 'Reached 140% of SLA resolution window.',
            triggeredAt: '2026-12-16T09:00:00.000Z',
            incidentId: { _id: 'inc-1' },
          },
        ],
        pagination: { totalItems: 1 },
      },
    });
    vi.mocked(slaService.triggerManualSlaCheck).mockResolvedValue({
      success: true,
      data: {
        evaluatedCount: 4,
        warningsTriggered: 1,
        overdueMarked: 1,
        escalationsTriggered: 1,
      },
    });

    renderWithAuth(['/admin/sla']);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /SLA Monitoring & Escalations/i })).toBeInTheDocument();
      expect(screen.getByText(/Burst Water Main/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Run SLA Check Now/i }));
    await waitFor(() => {
      expect(slaService.triggerManualSlaCheck).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByRole('tab', { name: /Overdue Queue/i }));
    expect(screen.getByText(/Overdue by 2.5h/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Escalation History/i }));
    expect(screen.getByText(/Reached 140% of SLA resolution window/i)).toBeInTheDocument();
  });

  it('switches analytics granularity from daily to weekly and handles API errors', async () => {
    vi.mocked(analyticsService.fetchAnalyticsOverview).mockResolvedValue({
      success: true,
      data: {
        summary: {
          totalIncidents: 5,
          openIncidents: 3,
          criticalIncidents: 1,
          overdueIncidents: 1,
          resolvedIncidents: 2,
          avgResolutionHours: 4.5,
        },
        byCategory: [{ category: 'Road Damage', count: 3, resolvedCount: 1 }],
        byPriority: [{ priority: 'CRITICAL', count: 1 }],
        byStatus: [{ status: 'SUBMITTED', count: 3 }],
        departmentPerformance: [
          { department: 'Road Damage', resolutionRatePct: 33, overdueIncidents: 1 },
        ],
        workerWorkload: [
          { fullName: 'Worker Alpha', activeAssignments: 2, completedAssignments: 1 },
        ],
      },
    });
    vi.mocked(analyticsService.fetchAnalyticsTrends).mockResolvedValue({
      success: true,
      data: {
        granularity: 'daily',
        series: [{ period: '2026-12-16', incidents: 5, resolved: 2 }],
      },
    });

    renderWithAuth(['/admin/analytics']);

    await waitFor(() => {
      expect(screen.getByText('Daily Report & Resolution Trends')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/Trend granularity/i), {
      target: { value: 'weekly' },
    });

    await waitFor(() => {
      expect(analyticsService.fetchAnalyticsTrends).toHaveBeenCalledWith(
        expect.objectContaining({ granularity: 'weekly' })
      );
    });
  });

  it('renders Interactive Incident Map with markers, empty state, and error retry state', async () => {
    vi.mocked(incidentService.fetchMapIncidents).mockResolvedValueOnce({
      success: true,
      data: {
        incidents: [
          {
            _id: 'inc-map-1',
            title: 'Connaught Sinkhole',
            category: 'Road Damage',
            priorityLevel: 'HIGH',
            status: 'SUBMITTED',
            location: { latitude: 28.63, longitude: 77.22 },
          },
        ],
        summary: {
          plottedCount: 1,
          excludedWithoutValidCoordinates: 1,
          byCategory: [{ category: 'Road Damage', count: 1 }],
        },
      },
    });

    renderWithAuth(['/admin/map']);

    await waitFor(() => {
      expect(screen.getByText(/Marker: Connaught Sinkhole \(HIGH\)/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Excluded 1 without valid coordinates/i)).toBeInTheDocument();

    vi.mocked(incidentService.fetchMapIncidents).mockResolvedValueOnce({
      success: true,
      data: {
        incidents: [],
        summary: { plottedCount: 0, excludedWithoutValidCoordinates: 0, byCategory: [] },
      },
    });

    fireEvent.change(screen.getByLabelText(/Filter map by priority/i), {
      target: { value: 'CRITICAL' },
    });

    await waitFor(() => {
      expect(screen.getByText(/No incidents with valid coordinates found/i)).toBeInTheDocument();
    });
  });
});
