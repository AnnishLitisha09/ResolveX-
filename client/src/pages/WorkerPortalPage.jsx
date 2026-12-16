import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  RefreshCw,
  Wrench,
} from 'lucide-react';
import { EmptyState } from '../components/common/EmptyState.jsx';
import {
  AssignmentStatusBadge,
  CategoryBadge,
  PriorityBadge,
} from '../components/common/IncidentBadges.jsx';
import { IncidentCardSkeleton } from '../components/common/Skeletons.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { fetchMyAssignments } from '../services/assignmentService.js';
import { updateMyAvailability } from '../services/authService.js';
import {
  ASSIGNMENT_STATUS_LABELS,
  ASSIGNMENT_STATUS_LIST,
  ASSIGNMENT_STATUSES,
} from '../utils/constants.js';
import { formatDateShort } from '../utils/formatters.js';

export function WorkerPortalPage() {
  const { user, updateUser } = useAuth();
  const { showToast } = useToast();
  const { socket } = useSocket();

  const [assignments, setAssignments] = useState([]);
  const [counts, setCounts] = useState({ total: 0, byStatus: {} });
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [togglingAvailability, setTogglingAvailability] = useState(false);

  const loadAssignments = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetchMyAssignments({ status: statusFilter, limit: 25 });
      setAssignments(response.data?.assignments ?? []);
      setCounts(response.data?.counts ?? { total: 0, byStatus: {} });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Error loading tasks',
        message: err.message || 'Unable to load assigned tasks.',
      });
    } finally {
      setLoading(false);
    }
  }, [statusFilter, showToast]);

  useEffect(() => {
    loadAssignments();
  }, [loadAssignments]);

  useEffect(() => {
    if (!socket) return undefined;
    const handleLive = () => loadAssignments();
    socket.on('incident:assigned', handleLive);
    socket.on('incident:updated', handleLive);
    socket.on('incident:escalated', handleLive);
    socket.on('dashboard:refresh', handleLive);
    socket.on('connect', handleLive);
    return () => {
      socket.off('incident:assigned', handleLive);
      socket.off('incident:updated', handleLive);
      socket.off('incident:escalated', handleLive);
      socket.off('dashboard:refresh', handleLive);
      socket.off('connect', handleLive);
    };
  }, [socket, loadAssignments]);

  const handleToggleAvailability = async () => {
    setTogglingAvailability(true);
    try {
      const response = await updateMyAvailability(!user.isAvailable);
      if (response.data?.user) {
        updateUser(response.data.user);
      }
      showToast({
        type: 'success',
        title: 'Availability updated',
        message: !user.isAvailable
          ? 'You are now marked available for dispatch.'
          : 'You are now marked unavailable.',
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Failed to update availability',
        message: err.message || 'Try again.',
      });
    } finally {
      setTogglingAvailability(false);
    }
  };

  const pendingCount = counts.byStatus?.[ASSIGNMENT_STATUSES.ASSIGNED] || 0;
  const acceptedCount = counts.byStatus?.[ASSIGNMENT_STATUSES.ACCEPTED] || 0;
  const inProgressCount = counts.byStatus?.[ASSIGNMENT_STATUSES.IN_PROGRESS] || 0;
  const completedCount = counts.byStatus?.[ASSIGNMENT_STATUSES.COMPLETED] || 0;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 font-mono text-xs font-semibold text-indigo-700">
              <Wrench className="h-3.5 w-3.5" />
              {user.role}
            </span>
            <h1 className="text-2xl font-bold text-slate-900">Field Worker Dashboard</h1>
            <p className="text-sm text-slate-600">
              Signed in as <span className="font-semibold text-slate-900">{user.fullName}</span> (
              {user.email}).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleAvailability}
              disabled={togglingAvailability}
              className={`rounded-lg border px-3.5 py-2 text-xs font-semibold transition disabled:opacity-60 ${
                user.isAvailable
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                  : 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {user.isAvailable ? 'Available for Dispatch' : 'Unavailable'}
            </button>
            <button
              type="button"
              onClick={loadAssignments}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        <div className="mt-5 border-t border-slate-100 pt-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Assigned Skills
          </p>
          {user.skills?.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-2">
              {user.skills.map((skill) => (
                <span
                  key={skill}
                  className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700"
                >
                  {skill}
                </span>
              ))}
            </div>
          ) : (
            <p className="mt-1 text-sm text-slate-500">No skills listed yet.</p>
          )}
        </div>
      </section>

      {/* Task Counts */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Total Tasks
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900">{counts.total ?? 0}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Pending
          </p>
          <p className="mt-2 text-2xl font-bold text-sky-600">{pendingCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Accepted
          </p>
          <p className="mt-2 text-2xl font-bold text-indigo-600">{acceptedCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            In Progress
          </p>
          <p className="mt-2 text-2xl font-bold text-amber-600">{inProgressCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Completed
          </p>
          <p className="mt-2 text-2xl font-bold text-emerald-600">{completedCount}</p>
        </div>
      </section>

      <section className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-slate-900">
          Assigned Tasks ({assignments.length})
        </h2>
        <select
          aria-label="Filter tasks by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
        >
          <option value="">All Tasks</option>
          {ASSIGNMENT_STATUS_LIST.map((status) => (
            <option key={status} value={status}>
              {ASSIGNMENT_STATUS_LABELS[status]}
            </option>
          ))}
        </select>
      </section>

      {loading ? (
        <IncidentCardSkeleton count={3} />
      ) : assignments.length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title="No assigned tasks"
          description="When a department administrator assigns an incident to you, it will appear here in real time."
        />
      ) : (
        <div className="space-y-4">
          {assignments.map((assignment) => {
            const inc = assignment.incidentId || {};
            const hasCoords =
              typeof inc.location?.latitude === 'number' &&
              typeof inc.location?.longitude === 'number';
            const directionsUrl = hasCoords
              ? `https://www.google.com/maps/dir/?api=1&destination=${inc.location.latitude},${inc.location.longitude}`
              : null;

            return (
              <div
                key={assignment._id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-indigo-300"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {inc.category ? <CategoryBadge category={inc.category} /> : null}
                      {inc.priorityLevel ? (
                        <PriorityBadge level={inc.priorityLevel} score={inc.priorityScore} />
                      ) : null}
                    </div>
                    <Link
                      to={`/worker/tasks/${assignment._id}`}
                      className="block text-base font-semibold text-slate-900 hover:text-indigo-600"
                    >
                      {inc.title || 'Assigned Incident'}
                    </Link>
                  </div>
                  <AssignmentStatusBadge status={assignment.status} />
                </div>

                {inc.description ? (
                  <p className="mt-2 line-clamp-2 text-sm text-slate-600">{inc.description}</p>
                ) : null}

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-500">
                  <div className="flex flex-wrap items-center gap-4">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" />
                      {inc.location?.address || 'Location unavailable'}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      SLA: {formatDateShort(inc.slaDeadline)}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    {directionsUrl ? (
                      <a
                        href={directionsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-indigo-600"
                      >
                        Directions
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : null}
                    <Link
                      to={`/worker/tasks/${assignment._id}`}
                      className="rounded-lg bg-indigo-50 px-3 py-1.5 font-semibold text-indigo-700 hover:bg-indigo-100"
                    >
                      Open Task
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
