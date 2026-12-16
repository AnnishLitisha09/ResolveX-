import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProvider } from './context/AppContext.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { SocketProvider } from './context/SocketContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { AppRoutes } from './App.jsx';
import { setAuthToken } from './services/api.js';
import * as adminService from './services/adminService.js';
import * as analyticsService from './services/analyticsService.js';
import * as assignmentService from './services/assignmentService.js';
import * as authService from './services/authService.js';
import * as healthService from './services/healthService.js';
import * as incidentService from './services/incidentService.js';
import * as intelligenceService from './services/intelligenceService.js';
import * as notificationService from './services/notificationService.js';

vi.mock('./services/healthService.js');
vi.mock('./services/authService.js');
vi.mock('./services/adminService.js');
vi.mock('./services/analyticsService.js');
vi.mock('./services/assignmentService.js');
vi.mock('./services/incidentService.js');
vi.mock('./services/intelligenceService.js');
vi.mock('./services/notificationService.js');
vi.mock('recharts', async () => {
  const actual = await vi.importActual('recharts');
  return {
    ...actual,
    ResponsiveContainer: ({ children }) => <div style={{ width: 500, height: 300 }}>{children}</div>,
  };
});
vi.mock('./components/map/IncidentMap.jsx', () => ({
  LocationPickerMap: ({ onSelectLocation }) => (
    <div data-testid="mock-map">
      <button
        type="button"
        onClick={() => onSelectLocation({ latitude: 28.6139, longitude: 77.209 })}
      >
        Pick Mock Location
      </button>
    </div>
  ),
  ReadOnlyIncidentMap: ({ address }) => <div data-testid="readonly-map">{address}</div>,
  IncidentMarkersMap: ({ incidents }) => (
    <div data-testid="markers-map">Markers: {incidents?.length || 0}</div>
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

describe('Frontend Incident Reporting, Worker Portal, Admin Users & Analytics', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    setAuthToken(null);
    vi.mocked(healthService.fetchHealthStatus).mockResolvedValue({
      success: true,
      statusCode: 200,
      data: { status: 'ok', database: { state: 'connected' } },
    });
    vi.mocked(adminService.fetchUsers).mockResolvedValue({
      success: true,
      data: { users: [], total: 0 },
    });
    vi.mocked(intelligenceService.fetchDuplicateSuggestions).mockResolvedValue({
      success: true,
      data: { suggestions: [], threshold: 0.65 },
    });
    vi.mocked(intelligenceService.fetchWorkerRecommendations).mockResolvedValue({
      success: true,
      data: { recommendations: [], totalEligibleWorkers: 0 },
    });
    vi.mocked(notificationService.fetchNotifications).mockResolvedValue({
      success: true,
      data: { notifications: [], unreadCount: 0 },
    });
  });

  it('allows citizen to submit a report via interactive map + confirmation dialog', async () => {
    setAuthToken('citizen-jwt');
    vi.mocked(authService.fetchCurrentUser).mockResolvedValue({
      success: true,
      data: {
        user: {
          _id: 'c1',
          fullName: 'Citizen Jane',
          email: 'jane@example.com',
          role: 'CITIZEN',
          isActive: true,
        },
      },
    });
    vi.mocked(incidentService.createIncident).mockResolvedValue({
      success: true,
      data: {
        incident: { _id: 'inc-123' },
        consolidated: false,
      },
    });
    vi.mocked(incidentService.fetchIncidentById).mockResolvedValue({
      success: true,
      data: {
        incident: {
          _id: 'inc-123',
          title: 'Main Street Pothole',
          description: 'Large pothole near the crosswalk creating hazard.',
          category: 'Road Damage',
          status: 'SUBMITTED',
          priorityLevel: 'MEDIUM',
          priorityScore: 60,
          reportCount: 1,
          slaDeadline: '2026-12-17T00:00:00.000Z',
          createdAt: '2026-12-15T00:00:00.000Z',
          location: { address: '12 Main St', latitude: 28.6139, longitude: 77.209 },
          images: [],
          citizenId: { fullName: 'Citizen Jane', email: 'jane@example.com' },
        },
        reports: [],
        activities: [
          {
            _id: 'act-1',
            actionType: 'REPORT_SUBMITTED',
            note: 'Initial citizen report submitted.',
            actorRole: 'CITIZEN',
            createdAt: '2026-12-15T00:00:00.000Z',
          },
        ],
        allowedTransitions: [],
      },
    });

    renderWithAuth(['/citizen/report']);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Report a Community Incident/i })).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/Incident Title/i), {
      target: { value: 'Main Street Pothole' },
    });
    fireEvent.change(screen.getByLabelText(/Location Address/i), {
      target: { value: '12 Main St' },
    });
    fireEvent.change(screen.getByLabelText(/Detailed Description/i), {
      target: { value: 'Large pothole near the crosswalk creating hazard.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Pick Mock Location/i }));
    fireEvent.click(screen.getByRole('button', { name: /Submit Incident Report/i }));

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Confirm & Submit/i }));

    await waitFor(() => {
      expect(incidentService.createIncident).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('heading', { name: 'Main Street Pothole' })).toBeInTheDocument();
    });
  });

  it('allows admin to filter incidents, confirm status transition, and add note', async () => {
    setAuthToken('admin-jwt');
    vi.mocked(authService.fetchCurrentUser).mockResolvedValue({
      success: true,
      data: {
        user: {
          _id: 'a1',
          fullName: 'Chief Admin',
          email: 'admin@resolvex.test',
          role: 'DEPARTMENT_ADMIN',
          isActive: true,
        },
      },
    });
    vi.mocked(incidentService.fetchAllIncidents).mockResolvedValue({
      success: true,
      data: {
        incidents: [
          {
            _id: 'inc-99',
            title: 'Overflowing Drain',
            category: 'Drainage Problem',
            status: 'SUBMITTED',
            priorityLevel: 'HIGH',
            priorityScore: 65,
            createdAt: '2026-12-15T00:00:00.000Z',
            location: { address: '99 River Rd', latitude: 28.61, longitude: 77.2 },
            citizenId: { fullName: 'Citizen Jane', email: 'jane@example.com' },
          },
        ],
        counts: { total: 1, byStatus: { SUBMITTED: 1 }, byPriority: { HIGH: 1 } },
        pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
      },
    });
    vi.mocked(incidentService.fetchIncidentById).mockResolvedValue({
      success: true,
      data: {
        incident: {
          _id: 'inc-99',
          title: 'Overflowing Drain',
          description: 'Blocked drain overflowing onto the street.',
          category: 'Drainage Problem',
          status: 'SUBMITTED',
          priorityLevel: 'HIGH',
          priorityScore: 65,
          reportCount: 1,
          slaDeadline: '2026-12-16T00:00:00.000Z',
          createdAt: '2026-12-15T00:00:00.000Z',
          location: { address: '99 River Rd', latitude: 28.61, longitude: 77.2 },
          images: [],
          citizenId: { fullName: 'Citizen Jane', email: 'jane@example.com' },
        },
        reports: [],
        activities: [],
        allowedTransitions: ['UNDER_REVIEW', 'ASSIGNED', 'REJECTED'],
      },
    });
    vi.mocked(incidentService.updateIncidentStatus).mockResolvedValue({
      success: true,
      data: { incident: { _id: 'inc-99', status: 'UNDER_REVIEW' } },
    });
    vi.mocked(incidentService.addAdminNote).mockResolvedValue({
      success: true,
      data: { activity: { _id: 'act-2' } },
    });

    renderWithAuth(['/admin']);

    await waitFor(() => {
      expect(screen.getByText('Overflowing Drain')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('link', { name: /^Manage$/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Overflowing Drain' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Change Status/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Confirm Update/i }));

    await waitFor(() => {
      expect(incidentService.updateIncidentStatus).toHaveBeenCalledWith('inc-99', {
        status: 'UNDER_REVIEW',
        note: '',
      });
    });

    fireEvent.change(screen.getByLabelText(/Add Administrative Note/i), {
      target: { value: 'Inspection crew scheduled.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Administrative Note/i }));

    await waitFor(() => {
      expect(incidentService.addAdminNote).toHaveBeenCalledWith('inc-99', {
        note: 'Inspection crew scheduled.',
      });
    });
  });

  it('allows admin to provision a field worker from User Directory', async () => {
    setAuthToken('admin-jwt');
    vi.mocked(authService.fetchCurrentUser).mockResolvedValue({
      success: true,
      data: {
        user: {
          _id: 'a1',
          fullName: 'Chief Admin',
          email: 'admin@resolvex.test',
          role: 'DEPARTMENT_ADMIN',
          isActive: true,
        },
      },
    });
    vi.mocked(adminService.createFieldWorker).mockResolvedValue({
      success: true,
      data: { user: { _id: 'w1', fullName: 'Sam Worker', role: 'FIELD_WORKER' } },
    });

    renderWithAuth(['/admin/users']);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /User Directory/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Add Field Worker/i }));
    fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Sam Worker' } });
    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: 'sam@resolvex.test' },
    });
    fireEvent.change(screen.getByLabelText(/Initial Password/i), {
      target: { value: 'WorkerPass1' },
    });
    fireEvent.change(screen.getByLabelText(/Skills/i), {
      target: { value: 'drainage, electrical' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Create Field Worker/i }));

    await waitFor(() => {
      expect(adminService.createFieldWorker).toHaveBeenCalledWith({
        fullName: 'Sam Worker',
        email: 'sam@resolvex.test',
        password: 'WorkerPass1',
        phone: '',
        skills: ['drainage', 'electrical'],
        isAvailable: true,
      });
    });
  });

  it('renders Field Worker assigned work orders and toggles availability', async () => {
    setAuthToken('worker-jwt');
    vi.mocked(authService.fetchCurrentUser).mockResolvedValue({
      success: true,
      data: {
        user: {
          _id: 'w1',
          fullName: 'Sam Worker',
          email: 'sam@resolvex.test',
          role: 'FIELD_WORKER',
          isAvailable: true,
          skills: ['electrical'],
          isActive: true,
        },
      },
    });
    vi.mocked(assignmentService.fetchMyAssignments).mockResolvedValue({
      success: true,
      data: {
        assignments: [
          {
            _id: 'asg-55',
            status: 'ASSIGNED',
            incidentId: {
              _id: 'inc-55',
              title: 'Streetlight Repair #55',
              description: 'Replace faulty ballast.',
              category: 'Streetlight Failure',
              status: 'ASSIGNED',
              priorityLevel: 'MEDIUM',
              priorityScore: 50,
              slaDeadline: '2026-12-17T00:00:00.000Z',
              location: { address: '55 Oak Blvd' },
            },
          },
        ],
        counts: { total: 1, byStatus: { ASSIGNED: 1 } },
      },
    });
    vi.mocked(authService.updateMyAvailability).mockResolvedValue({
      success: true,
      data: {
        user: {
          _id: 'w1',
          fullName: 'Sam Worker',
          email: 'sam@resolvex.test',
          role: 'FIELD_WORKER',
          isAvailable: false,
          skills: ['electrical'],
          isActive: true,
        },
      },
    });

    renderWithAuth(['/worker']);

    await waitFor(() => {
      expect(screen.getByText('Streetlight Repair #55')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Available for Dispatch/i }));

    await waitFor(() => {
      expect(authService.updateMyAvailability).toHaveBeenCalledWith(false);
    });
  });

  it('renders Admin Analytics dashboard with KPI cards', async () => {
    setAuthToken('admin-jwt');
    vi.mocked(authService.fetchCurrentUser).mockResolvedValue({
      success: true,
      data: {
        user: {
          _id: 'a1',
          fullName: 'Chief Admin',
          email: 'admin@resolvex.test',
          role: 'DEPARTMENT_ADMIN',
          isActive: true,
        },
      },
    });
    vi.mocked(analyticsService.fetchAnalyticsOverview).mockResolvedValue({
      success: true,
      data: {
        summary: {
          totalIncidents: 4,
          totalReports: 6,
          avgPriorityScore: 68,
          openIncidents: 3,
          criticalIncidents: 1,
          resolvedIncidents: 1,
          overdueIncidents: 0,
          avgResolutionHours: 6.5,
        },
        byCategory: [{ category: 'Road Damage', count: 2, openCount: 1, resolvedCount: 1 }],
        byStatus: [{ status: 'SUBMITTED', count: 3 }],
        byPriority: [{ priority: 'HIGH', count: 2 }],
        departmentPerformance: [
          {
            department: 'Road Damage',
            totalIncidents: 2,
            openIncidents: 1,
            resolvedIncidents: 1,
            overdueIncidents: 0,
            resolutionRatePct: 50,
            avgResolutionHours: 6.5,
          },
        ],
        workerWorkload: [
          {
            workerId: 'w1',
            fullName: 'Field Worker One',
            activeAssignments: 1,
            completedAssignments: 2,
          },
        ],
      },
    });
    vi.mocked(analyticsService.fetchAnalyticsTrends).mockResolvedValue({
      success: true,
      data: {
        granularity: 'daily',
        series: [{ period: '2026-12-15', incidents: 4, reports: 6, resolved: 1, critical: 1 }],
      },
    });

    renderWithAuth(['/admin/analytics']);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Incident & Operations Analytics/i })
      ).toBeInTheDocument();
    });
    expect(screen.getByText('Incidents by Category')).toBeInTheDocument();
    expect(screen.getByText('Daily Report & Resolution Trends')).toBeInTheDocument();
    expect(screen.getByText('Department Performance')).toBeInTheDocument();
    expect(screen.getByText('Worker Workload')).toBeInTheDocument();
  });

  it('renders Admin duplicate suggestions, priority breakdown recalculation, and worker recommendations', async () => {
    setAuthToken('admin-jwt');
    vi.mocked(authService.fetchCurrentUser).mockResolvedValue({
      success: true,
      data: {
        user: {
          _id: 'a1',
          fullName: 'Chief Admin',
          email: 'admin@resolvex.test',
          role: 'DEPARTMENT_ADMIN',
          isActive: true,
        },
      },
    });
    vi.mocked(incidentService.fetchIncidentById).mockResolvedValue({
      success: true,
      data: {
        incident: {
          _id: 'inc-200',
          title: 'Main Ave Water Leak',
          description: 'Water main leaking across lane.',
          category: 'Water Leakage',
          status: 'SUBMITTED',
          priorityLevel: 'HIGH',
          priorityScore: 68,
          impactLevel: 'MODERATE',
          affectedPopulation: 50,
          reportedRisk: 'HIGH',
          priorityBreakdown: {
            score: 68,
            factors: {
              severity: 72,
              affectedPopulation: 45,
              urgency: 75,
              age: 10,
              communitySupport: 20,
            },
            explanation: 'Severity 72/100; Total 68/100 (HIGH)',
          },
          reportCount: 1,
          slaDeadline: '2026-12-17T00:00:00.000Z',
          createdAt: '2026-12-16T00:00:00.000Z',
          location: { address: '200 Main Ave', latitude: 28.61, longitude: 77.2 },
          images: [],
          citizenId: { fullName: 'Citizen Jane', email: 'jane@example.com' },
        },
        reports: [],
        activities: [],
        allowedTransitions: ['UNDER_REVIEW', 'ASSIGNED'],
      },
    });
    vi.mocked(intelligenceService.fetchDuplicateSuggestions).mockResolvedValue({
      success: true,
      data: {
        threshold: 0.65,
        suggestions: [
          {
            incidentId: 'inc-150',
            title: 'Water Leak at 198 Main Ave',
            status: 'UNDER_REVIEW',
            category: 'Water Leakage',
            similarityScore: 0.84,
            distanceMeters: 42,
            explanation: 'Similarity 84.0%: 80% text keyword similarity; 42m geographic distance.',
          },
        ],
      },
    });
    vi.mocked(intelligenceService.fetchWorkerRecommendations).mockResolvedValue({
      success: true,
      data: {
        totalEligibleWorkers: 1,
        recommendations: [
          {
            worker: { _id: 'w10', fullName: 'Paul Plumber', email: 'paul@resolvex.test' },
            totalScore: 92,
            factors: {
              skillsMatch: 100,
              workloadSuitability: 100,
              distanceScore: 60,
              availability: 100,
            },
            explanation: 'Score 92/100: Skills 100/100 (matched: plumbing); Workload 100/100.',
          },
        ],
      },
    });
    vi.mocked(intelligenceService.recalculateIncidentPriority).mockResolvedValue({
      success: true,
      data: { incident: { _id: 'inc-200', priorityScore: 84, priorityLevel: 'CRITICAL' } },
    });
    vi.mocked(incidentService.assignWorkerToIncident).mockResolvedValue({
      success: true,
      data: { incident: { _id: 'inc-200', status: 'ASSIGNED' } },
    });

    renderWithAuth(['/admin/incidents/inc-200']);

    await waitFor(() => {
      expect(screen.getByText('Water Leak at 198 Main Ave')).toBeInTheDocument();
    });
    expect(screen.getByText('Paul Plumber')).toBeInTheDocument();
    expect(screen.getByText(/Severity 72\/100; Total 68\/100 \(HIGH\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Recalculate Priority/i }));
    await waitFor(() => {
      expect(intelligenceService.recalculateIncidentPriority).toHaveBeenCalledWith('inc-200', {
        impactLevel: 'MODERATE',
        affectedPopulation: 50,
        reportedRisk: 'HIGH',
      });
    });

    fireEvent.click(screen.getByRole('button', { name: /Confirm Assignment/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    const confirmButtons = screen.getAllByRole('button', { name: /Confirm Assignment/i });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => {
      expect(incidentService.assignWorkerToIncident).toHaveBeenCalledWith('inc-200', {
        workerId: 'w10',
        note: 'Assigned via ranked recommendation (score 92/100).',
      });
    });
  });
});
