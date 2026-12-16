import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  FilePlus2,
  FolderOpen,
  Image as ImageIcon,
  MapPin,
  Search,
} from 'lucide-react';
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
import { fetchMyIncidents } from '../services/incidentService.js';
import {
  INCIDENT_CATEGORIES,
  INCIDENT_STATUS_LIST,
  STATUS_LABELS,
} from '../utils/constants.js';
import { formatDateShort } from '../utils/formatters.js';

export function CitizenPortalPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { socket } = useSocket();

  const [incidents, setIncidents] = useState([]);
  const [counts, setCounts] = useState({ total: 0, byStatus: {} });
  const [pagination, setPagination] = useState({ page: 1, limit: 8, total: 0, totalPages: 1 });
  const [filters, setFilters] = useState({
    search: '',
    category: '',
    status: '',
    page: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadIncidents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetchMyIncidents({
        search: filters.search,
        category: filters.category,
        status: filters.status,
        page: filters.page,
        limit: 8,
      });
      setIncidents(response.data?.incidents ?? []);
      setCounts(response.data?.counts ?? { total: 0, byStatus: {} });
      setPagination(
        response.data?.pagination ?? { page: 1, limit: 8, total: 0, totalPages: 1 }
      );
    } catch (err) {
      const message = err.message || 'Failed to load your incident reports.';
      setError(message);
      showToast({ type: 'error', title: 'Error loading reports', message });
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
    socket.on('incident:updated', handleLive);
    socket.on('incident:assigned', handleLive);
    socket.on('incident:escalated', handleLive);
    socket.on('dashboard:refresh', handleLive);
    socket.on('connect', handleLive);
    return () => {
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
    setFilters({ search: '', category: '', status: '', page: 1 });
  };

  const activeCount =
    (counts.byStatus?.SUBMITTED || 0) +
    (counts.byStatus?.UNDER_REVIEW || 0) +
    (counts.byStatus?.ASSIGNED || 0) +
    (counts.byStatus?.IN_PROGRESS || 0);
  const resolvedCount = (counts.byStatus?.RESOLVED || 0) + (counts.byStatus?.CLOSED || 0);

  const hasActiveFilters = Boolean(filters.search || filters.category || filters.status);

  return (
    <div className="space-y-6">
      <section className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">My Incident Reports</h1>
          <p className="mt-1 text-sm text-slate-600">
            Welcome back, <span className="font-semibold text-slate-900">{user.fullName}</span>.
            Submit new community issues and track resolution progress.
          </p>
        </div>

        <Link
          to="/citizen/report"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
        >
          <FilePlus2 className="h-4 w-4" />
          Report Incident
        </Link>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Total Submitted
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900">{counts.total ?? 0}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Active / In Review
          </p>
          <p className="mt-2 text-2xl font-bold text-indigo-600">{activeCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Resolved / Closed
          </p>
          <p className="mt-2 text-2xl font-bold text-emerald-600">{resolvedCount}</p>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="grid gap-3 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
            <input
              type="search"
              aria-label="Search my incidents"
              value={filters.search}
              onChange={(event) => handleFilterChange('search', event.target.value)}
              placeholder="Search by title, description, or address..."
              className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by category"
            value={filters.category}
            onChange={(event) => handleFilterChange('category', event.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
          >
            <option value="">All Categories</option>
            {INCIDENT_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>

          <div className="flex gap-2">
            <select
              aria-label="Filter by status"
              value={filters.status}
              onChange={(event) => handleFilterChange('status', event.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            >
              <option value="">All Statuses</option>
              {INCIDENT_STATUS_LIST.map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABELS[status]}
                </option>
              ))}
            </select>

            {hasActiveFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="shrink-0 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Reset
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
        >
          {error}
        </div>
      ) : null}

      {loading ? (
        <IncidentCardSkeleton count={3} />
      ) : incidents.length === 0 ? (
        hasActiveFilters ? (
          <EmptyState
            icon={FolderOpen}
            title="No matching incidents found"
            description="No submitted reports matched your selected category, status, or search filter."
            actionLabel="Clear Filters"
            onAction={resetFilters}
          />
        ) : (
          <EmptyState
            icon={FilePlus2}
            title="No incidents reported yet"
            description="Submit a community incident with location coordinates and photo evidence to start tracking resolution."
            actionLabel="Report Your First Incident"
            actionTo="/citizen/report"
          />
        )
      ) : (
        <div className="space-y-4">
          {incidents.map((incident) => (
            <Link
              key={incident._id}
              to={`/citizen/incidents/${incident._id}`}
              className="block rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-indigo-300 hover:shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <CategoryBadge category={incident.category} />
                    <PriorityBadge level={incident.priorityLevel} />
                  </div>
                  <h2 className="text-base font-semibold text-slate-900">{incident.title}</h2>
                </div>
                <IncidentStatusBadge status={incident.status} />
              </div>

              <p className="mt-2 line-clamp-2 text-sm text-slate-600">{incident.description}</p>

              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  {incident.location?.address}
                </span>
                <span>Submitted {formatDateShort(incident.createdAt)}</span>
                {incident.images?.length > 0 ? (
                  <span className="inline-flex items-center gap-1 text-slate-600">
                    <ImageIcon className="h-3.5 w-3.5" />
                    {incident.images.length} photo{incident.images.length > 1 ? 's' : ''}
                  </span>
                ) : null}
              </div>
            </Link>
          ))}

          {pagination.totalPages > 1 ? (
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm">
              <span className="text-slate-600">
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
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
        </div>
      )}
    </div>
  );
}
