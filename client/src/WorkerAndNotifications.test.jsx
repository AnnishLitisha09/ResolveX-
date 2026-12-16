import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProvider } from './context/AppContext.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { SocketProvider } from './context/SocketContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { AppRoutes } from './App.jsx';
import { setAuthToken } from './services/api.js';
import * as assignmentService from './services/assignmentService.js';
import * as authService from './services/authService.js';
import * as healthService from './services/healthService.js';
import * as notificationService from './services/notificationService.js';

vi.mock('./services/healthService.js');
vi.mock('./services/authService.js');
vi.mock('./services/assignmentService.js');
vi.mock('./services/notificationService.js');
vi.mock('./components/map/IncidentMap.jsx', () => ({
  LocationPickerMap: () => <div data-testid="mock-map" />,
  ReadOnlyIncidentMap: ({ address }) => <div data-testid="readonly-map">{address}</div>,
}));

const ROUTER_FUTURE = {
  v7_startTransition: true,
  v7_relativeSplatPath: true,
};

function renderApp(initialEntries) {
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

describe('Worker Portal, Task Detail & Notifications', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    setAuthToken('worker-jwt');
    vi.mocked(healthService.fetchHealthStatus).mockResolvedValue({
      success: true,
      statusCode: 200,
      data: { status: 'ok', database: { state: 'connected' } },
    });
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
  });

  it('displays unread notifications in NotificationBell and supports marking all as read', async () => {
    vi.mocked(notificationService.fetchNotifications).mockResolvedValue({
      success: true,
      data: {
        unreadCount: 1,
        notifications: [
          {
            _id: 'n1',
            type: 'ASSIGNMENT_CREATED',
            title: 'New Field Assignment',
            message: 'You have been assigned to "Dark Streetlight".',
            relatedIncidentId: 'inc-1',
            relatedAssignmentId: 'asg-1',
            isRead: false,
            createdAt: '2026-12-16T10:00:00.000Z',
          },
        ],
      },
    });
    vi.mocked(notificationService.markAllNotificationsRead).mockResolvedValue({
      success: true,
      data: { unreadCount: 0 },
    });
    vi.mocked(assignmentService.fetchMyAssignments).mockResolvedValue({
      success: true,
      data: { assignments: [], counts: { total: 0, byStatus: {} } },
    });

    renderApp(['/worker']);

    await waitFor(() => {
      expect(screen.getByTestId('unread-notification-badge')).toHaveTextContent('1');
    });

    fireEvent.click(screen.getByRole('button', { name: /Open notifications/i }));
    expect(screen.getByText('New Field Assignment')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Mark all read/i }));

    await waitFor(() => {
      expect(notificationService.markAllNotificationsRead).toHaveBeenCalledTimes(1);
    });
    expect(screen.queryByTestId('unread-notification-badge')).not.toBeInTheDocument();
  });

  it('allows worker to accept an assignment and transition through IN_PROGRESS to COMPLETED', async () => {
    vi.mocked(notificationService.fetchNotifications).mockResolvedValue({
      success: true,
      data: { unreadCount: 0, notifications: [] },
    });

    const baseAssignment = {
      _id: 'asg-1',
      status: 'ASSIGNED',
      assignedAt: '2026-12-16T09:00:00.000Z',
      investigationNotes: [],
      beforeImages: [],
      afterImages: [],
      assignedBy: { fullName: 'Chief Admin' },
      incidentId: {
        _id: 'inc-1',
        title: 'Dark Streetlight Pole 5',
        description: 'Pole lamp out on corner.',
        category: 'Streetlight Failure',
        status: 'ASSIGNED',
        priorityLevel: 'HIGH',
        priorityScore: 68,
        slaDeadline: '2026-12-17T09:00:00.000Z',
        location: { address: '5 Corner Rd', latitude: 28.61, longitude: 77.21 },
      },
    };

    vi.mocked(assignmentService.fetchAssignmentById)
      .mockResolvedValueOnce({ success: true, data: { assignment: baseAssignment, activities: [] } })
      .mockResolvedValueOnce({
        success: true,
        data: { assignment: { ...baseAssignment, status: 'ACCEPTED' }, activities: [] },
      })
      .mockResolvedValueOnce({
        success: true,
        data: { assignment: { ...baseAssignment, status: 'IN_PROGRESS' }, activities: [] },
      })
      .mockResolvedValueOnce({
        success: true,
        data: {
          assignment: {
            ...baseAssignment,
            status: 'COMPLETED',
            completedAt: '2026-12-16T11:00:00.000Z',
          },
          activities: [],
        },
      });

    vi.mocked(assignmentService.acceptAssignment).mockResolvedValue({ success: true, data: {} });
    vi.mocked(assignmentService.updateAssignmentProgress).mockResolvedValue({
      success: true,
      data: {},
    });

    renderApp(['/worker/tasks/asg-1']);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Dark Streetlight Pole 5' })).toBeInTheDocument();
    });

    // Accept assignment
    fireEvent.click(screen.getByRole('button', { name: /Accept Assignment/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Confirm$/i }));

    await waitFor(() => {
      expect(assignmentService.acceptAssignment).toHaveBeenCalledWith('asg-1');
    });

    // Start work -> IN_PROGRESS
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Start Work/i })).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText(/Investigation \/ Resolution Notes/i), {
      target: { value: 'Checking ballast.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Start Work/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Confirm$/i }));

    await waitFor(() => {
      expect(assignmentService.updateAssignmentProgress).toHaveBeenCalledTimes(1);
    });

    // Mark completed
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Mark Task Completed/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Mark Task Completed/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Confirm$/i }));

    await waitFor(() => {
      expect(assignmentService.updateAssignmentProgress).toHaveBeenCalledTimes(2);
    });
  });
});
