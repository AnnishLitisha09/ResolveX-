import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, MapPin, RefreshCw, Wrench } from 'lucide-react';
import { EmptyState } from '../components/common/EmptyState.jsx';
import {
  CategoryBadge,
  IncidentStatusBadge,
  PriorityBadge,
} from '../components/common/IncidentBadges.jsx';
import { IncidentCardSkeleton } from '../components/common/Skeletons.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { updateMyAvailability } from '../services/authService.js';
import { fetchAssignedIncidents } from '../services/incidentService.js';
import { INCIDENT_STATUSES, STATUS_LABELS } from '../utils/constants.js';
import { formatDateShort } from '../utils/formatters.js';

export function WorkerPortalPage() {
  const { user, updateUser } = useAuth();
  const { showToast } = useToast();
  const { socket } = useSocket();

  const [incidents, setIncidents] = useState([]);
  const [counts, setCounts] = useState({ total: 0, byStatus: {} });
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [togglingAvailability, setTogglingAvailability] = useState(false);

  const loadAssigned = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetchAssignedIncidents({ status: statusFilter, limit: 20 });
      setIncidents(response.data?.incidents ?? []);
      setCounts(response.data?.counts ?? { total: 0, byStatus: {} });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Error loading work orders',
        message: err.message || 'Unable to load assigned incidents.',
      });
    } finally {
      setLoading(false);
    }
  }, [statusFilter, showToast]);

  useEffect(() => {
    loadAssigned();
  }, [loadAssigned]);

  useEffect(() => {
    if (!socket) return undefined;
    const handleUpdate = () => loadAssigned();
    socket.on('incident:assigned', handleUpdate);
    socket.on('incident:updated', handleUpdate);
    return () => {
      socket.off('incident:assigned', handleUpdate);
      socket.off('incident:updated', handleUpdate);
    };
  }, [socket, loadAssigned]);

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

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 font-mono text-xs font-semibold text-indigo-700">
              <Wrench className="h-3.5 w-3.5" />
              {user.role}
            </span>
            <h1 className="text-2xl font-bold text-slate-900">Field Worker Workspace</h1>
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
              onClick={loadAssigned}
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

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Assigned Queue
          </p>
          <p className="mt-2 text-2xl font-bold text-violet-600">
            {counts.byStatus?.ASSIGNED || 0}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            In Progress
          </p>
          <p className="mt-2 text-2xl font-bold text-amber-600">
            {counts.byStatus?.IN_PROGRESS || 0}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Resolved
          </p>
          <p className="mt-2 text-2xl font-bold text-emerald-600">
            {(counts.byStatus?.RESOLVED || 0) + (counts.byStatus?.CLOSED || 0)}
          </p>
        </div>
      </section>

      <section className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-slate-900">
          Assigned Work Orders ({counts.total ?? 0})
        </h2>
        <select
          aria-label="Filter work orders by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
        >
          <option value="">All Assigned</option>
          {[
            INCIDENT_STATUSES.ASSIGNED,
            INCIDENT_STATUSES.IN_PROGRESS,
            INCIDENT_STATUSES.RESOLVED,
            INCIDENT_STATUSES.CLOSED,
          ].map((status) => (
            <option key={status} value={status}>
              {STATUS_LABELS[status]}
            </option>
          ))}
        </select>
      </section>

      {loading ? (
        <IncidentCardSkeleton count={3} />
      ) : incidents.length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title="No work orders assigned"
          description="When a department administrator dispatches an incident to you, it will appear here."
        />
      ) : (
        <div className="space-y-4">
          {incidents.map((incident) => (
            <Link
              key={incident._id}
              to={`/worker/incidents/${incident._id}`}
              className="block rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-indigo-300 hover:shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <CategoryBadge category={incident.category} />
                    <PriorityBadge level={incident.priorityLevel} score={incident.priorityScore} />
                  </div>
                  <h3 className="text-base font-semibold text-slate-900">{incident.title}</h3>
                </div>
                <IncidentStatusBadge status={incident.status} />
              </div>
              <p className="mt-2 line-clamp-2 text-sm text-slate-600">{incident.description}</p>
              <div className="mt-3 flex flex-wrap gap-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  {incident.location?.address}
                </span>
                <span>SLA: {formatDateShort(incident.slaDeadline)}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
