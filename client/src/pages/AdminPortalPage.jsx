import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  FolderSearch,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { EmptyState } from '../components/common/EmptyState.jsx';
import {
  CategoryBadge,
  IncidentStatusBadge,
  PriorityBadge,
} from '../components/common/IncidentBadges.jsx';
import { IncidentTableSkeleton } from '../components/common/Skeletons.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { fetchAllIncidents } from '../services/incidentService.js';
import {
  INCIDENT_CATEGORIES,
  INCIDENT_STATUS_LIST,
  PRIORITY_LEVEL_LIST,
  STATUS_LABELS,
} from '../utils/constants.js';
import { formatDateShort } from '../utils/formatters.js';

export function AdminPortalPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { socket } = useSocket();

  const [incidents, setIncidents] = useState([]);
  const [counts, setCounts] = useState({ total: 0, byStatus: {}, byPriority: {} });
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [filters, setFilters] = useState({
    search: '',
    category: '',
    status: '',
    priority: '',
    startDate: '',
    endDate: '',
    page: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadIncidents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetchAllIncidents({
        search: filters.search,
        category: filters.category,
        status: filters.status,
        priority: filters.priority,
        startDate: filters.startDate,
        endDate: filters.endDate,
        page: filters.page,
        limit: 10,
      });

      setIncidents(response.data?.incidents ?? []);
      setCounts(response.data?.counts ?? { total: 0, byStatus: {}, byPriority: {} });
      setPagination(
        response.data?.pagination ?? { page: 1, limit: 10, total: 0, totalPages: 1 }
      );
    } catch (err) {
      const message = err.message || 'Failed to load incidents.';
      setError(message);
      showToast({ type: 'error', title: 'Error loading incidents', message });
    } finally {
      setLoading(false);
    }
  }, [filters, showToast]);

  useEffect(() => {
    loadIncidents();
  }, [loadIncidents]);

  useEffect(() => {
    if (!socket) return undefined;
    const handleLive = () => loadIncidents();
    socket.on('incident:created', handleLive);
    socket.on('incident:updated', handleLive);
    socket.on('incident:assigned', handleLive);
    socket.on('incident:escalated', handleLive);
    socket.on('dashboard:refresh', handleLive);
    socket.on('connect', handleLive);
    return () => {
      socket.off('incident:created', handleLive);
      socket.off('incident:updated', handleLive);
      socket.off('incident:assigned', handleLive);
      socket.off('incident:escalated', handleLive);
      socket.off('dashboard:refresh', handleLive);
      socket.off('connect', handleLive);
    };
  }, [socket, loadIncidents]);

  const handleFilterChange = (field, value) => {
    setFilters((prev) => ({
      ...prev,
      [field]: value,
      page: 1,
    }));
  };

  const resetFilters = () => {
    setFilters({
      search: '',
      category: '',
      status: '',
      priority: '',
      startDate: '',
      endDate: '',
      page: 1,
    });
  };

  const hasActiveFilters = Boolean(
    filters.search ||
      filters.category ||
      filters.status ||
      filters.priority ||
      filters.startDate ||
      filters.endDate
  );

  const submittedCount = counts.byStatus?.SUBMITTED || 0;
  const activeCount =
    (counts.byStatus?.UNDER_REVIEW || 0) +
    (counts.byStatus?.ASSIGNED || 0) +
    (counts.byStatus?.IN_PROGRESS || 0);
  const resolvedCount = (counts.byStatus?.RESOLVED || 0) + (counts.byStatus?.CLOSED || 0);
  const urgentCount = (counts.byPriority?.HIGH || 0) + (counts.byPriority?.CRITICAL || 0);

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 font-mono text-xs font-semibold text-indigo-700">
            <ShieldCheck className="h-3.5 w-3.5" />
            {user.role}
          </span>
          <h1 className="text-2xl font-bold text-slate-900">Incident Management Console</h1>
          <p className="text-sm text-slate-600">
            Triage citizen reports, manage workflow statuses, and inspect evidence.
          </p>
        </div>

        <button
          type="button"
          onClick={loadIncidents}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh Incidents
        </button>
      </section>

      {/* Summary Counts */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Total Incidents
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900">{counts.total ?? 0}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            New Submissions
          </p>
          <p className="mt-2 text-2xl font-bold text-sky-600">{submittedCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            In Review / Progress
          </p>
          <p className="mt-2 text-2xl font-bold text-indigo-600">{activeCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            High / Critical Priority
          </p>
          <p className="mt-2 text-2xl font-bold text-orange-600">{urgentCount}</p>
          <p className="mt-0.5 text-[11px] text-slate-500">{resolvedCount} resolved/closed</p>
        </div>
      </section>

      {/* Search & Filter Bar */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
            <input
              type="search"
              aria-label="Search incidents by title or description"
              value={filters.search}
              onChange={(event) => handleFilterChange('search', event.target.value)}
              placeholder="Search title, description, address..."
              className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by category"
            value={filters.category}
            onChange={(event) => handleFilterChange('category', event.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="">All Categories</option>
            {INCIDENT_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={filters.status}
            onChange={(event) => handleFilterChange('status', event.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="">All Statuses</option>
            {INCIDENT_STATUS_LIST.map((status) => (
              <option key={status} value={status}>
                {STATUS_LABELS[status]}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by priority"
            value={filters.priority}
            onChange={(event) => handleFilterChange('priority', event.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="">All Priorities</option>
            {PRIORITY_LEVEL_LIST.map((level) => (
              <option key={level} value={level}>
                {level}
              </option>
            ))}
          </select>

          <div className="flex gap-2">
            <input
              type="date"
              aria-label="Start date"
              value={filters.startDate}
              onChange={(event) => handleFilterChange('startDate', event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs text-slate-700 focus:border-indigo-500 focus:outline-none"
            />
            <input
              type="date"
              aria-label="End date"
              value={filters.endDate}
              onChange={(event) => handleFilterChange('endDate', event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs text-slate-700 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        {hasActiveFilters ? (
          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              Clear all filters
            </button>
          </div>
        ) : null}
      </section>

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
        >
          {error}
        </div>
      ) : null}

      {/* Incident Table */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Incidents ({pagination.total})
          </h2>
          <span className="text-xs text-slate-500">
            Page {pagination.page} of {pagination.totalPages}
          </span>
        </div>

        {loading ? (
          <IncidentTableSkeleton rows={5} />
        ) : incidents.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={FolderSearch}
              title="No incidents match your filters"
              description={
                hasActiveFilters
                  ? 'Try adjusting or clearing your search, category, status, priority, or date filters.'
                  : 'No citizen incident reports have been submitted yet.'
              }
              actionLabel={hasActiveFilters ? 'Clear Filters' : undefined}
              onAction={hasActiveFilters ? resetFilters : undefined}
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-6 py-3">Incident</th>
                    <th className="px-6 py-3">Reporter</th>
                    <th className="px-6 py-3">Category</th>
                    <th className="px-6 py-3">Priority</th>
                    <th className="px-6 py-3">Status</th>
                    <th className="px-6 py-3">Submitted</th>
                    <th className="px-6 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {incidents.map((incident) => (
                    <tr key={incident._id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-4">
                        <p className="font-semibold text-slate-900">{incident.title}</p>
                        <p className="mt-0.5 max-w-xs truncate text-xs text-slate-500">
                          {incident.location?.address}
                        </p>
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-xs font-medium text-slate-900">
                          {incident.citizenId?.fullName || 'Citizen'}
                        </p>
                        <p className="text-[11px] text-slate-500">{incident.citizenId?.email}</p>
                      </td>
                      <td className="px-6 py-4">
                        <CategoryBadge category={incident.category} />
                      </td>
                      <td className="px-6 py-4">
                        <PriorityBadge
                          level={incident.priorityLevel}
                          score={incident.priorityScore}
                        />
                      </td>
                      <td className="px-6 py-4">
                        <IncidentStatusBadge status={incident.status} />
                      </td>
                      <td className="px-6 py-4 text-xs text-slate-600">
                        {formatDateShort(incident.createdAt)}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <Link
                          to={`/admin/incidents/${incident._id}`}
                          className="inline-flex items-center rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
                        >
                          Manage
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {pagination.totalPages > 1 ? (
              <div className="flex items-center justify-between border-t border-slate-200 px-6 py-3 text-sm">
                <span className="text-xs text-slate-600">
                  Showing page {pagination.page} of {pagination.totalPages} ({pagination.total}{' '}
                  matching)
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={pagination.page <= 1}
                    onClick={() => setFilters((prev) => ({ ...prev, page: prev.page - 1 }))}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={pagination.page >= pagination.totalPages}
                    onClick={() => setFilters((prev) => ({ ...prev, page: prev.page + 1 }))}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Next
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
