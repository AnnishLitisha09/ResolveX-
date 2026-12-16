import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, MapPin, RefreshCw } from 'lucide-react';
import { EmptyState } from '../components/common/EmptyState.jsx';
import { IncidentCardSkeleton } from '../components/common/Skeletons.jsx';
import { IncidentMarkersMap } from '../components/map/IncidentMap.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { fetchMapIncidents } from '../services/incidentService.js';
import {
  INCIDENT_CATEGORIES,
  INCIDENT_STATUS_LIST,
  PRIORITY_LEVEL_LIST,
  ROLES,
  STATUS_LABELS,
} from '../utils/constants.js';

export function IncidentMapPage() {
  const { user } = useAuth();
  const { socket } = useSocket();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [category, setCategory] = useState('');
  const [priority, setPriority] = useState('');
  const [status, setStatus] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);

  const [mapData, setMapData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadMapIncidents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetchMapIncidents({
        category: category || undefined,
        priority: priority || undefined,
        status: status || undefined,
        overdueOnly: overdueOnly ? 'true' : undefined,
        limit: 250,
      });
      setMapData(response.data);
    } catch (err) {
      const message = err.message || 'Failed to load incident map coordinates.';
      setError(message);
      showToast({ type: 'error', title: 'Map load failed', message });
    } finally {
      setLoading(false);
    }
  }, [category, overdueOnly, priority, showToast, status]);

  useEffect(() => {
    loadMapIncidents();
  }, [loadMapIncidents]);

  useEffect(() => {
    if (!socket) return undefined;
    const handleRefresh = () => loadMapIncidents();
    socket.on('incident:created', handleRefresh);
    socket.on('incident:updated', handleRefresh);
    socket.on('incident:escalated', handleRefresh);
    return () => {
      socket.off('incident:created', handleRefresh);
      socket.off('incident:updated', handleRefresh);
      socket.off('incident:escalated', handleRefresh);
    };
  }, [socket, loadMapIncidents]);

  const handleOpenIncident = (incident) => {
    if (!incident?._id) return;
    if (user?.role === ROLES.DEPARTMENT_ADMIN) {
      navigate(`/admin/incidents/${incident._id}`);
    } else if (user?.role === ROLES.FIELD_WORKER) {
      navigate(`/worker/incidents/${incident._id}`);
    } else {
      navigate(`/citizen/incidents/${incident._id}`);
    }
  };

  const incidents = mapData?.incidents || [];
  const summary = mapData?.summary || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
            <MapPin className="h-3.5 w-3.5" />
            OpenStreetMap Geographic View
          </span>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">Interactive Incident Map</h1>
          <p className="mt-1 text-sm text-slate-600">
            Displays verified incident coordinates styled by priority level. Click any marker popup
            to open full incident details.
          </p>
        </div>

        <button
          type="button"
          onClick={loadMapIncidents}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh Map
        </button>
      </div>

      {/* Filters */}
      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
        <select
          aria-label="Filter map by category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="">All Categories</option>
          {INCIDENT_CATEGORIES.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter map by priority"
          value={priority}
          onChange={(e) => setPriority(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="">All Priorities</option>
          {PRIORITY_LEVEL_LIST.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter map by status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="">All Statuses</option>
          {INCIDENT_STATUS_LIST.map((item) => (
            <option key={item} value={item}>
              {STATUS_LABELS[item] || item}
            </option>
          ))}
        </select>

        <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700">
          <input
            type="checkbox"
            checked={overdueOnly}
            onChange={(e) => setOverdueOnly(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-indigo-600"
          />
          Overdue Only
        </label>

        <button
          type="button"
          onClick={() => {
            setCategory('');
            setPriority('');
            setStatus('');
            setOverdueOnly(false);
          }}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          Clear Filters
        </button>
      </div>

      {/* Priority Legend + Basic Non-Predictive Density Aggregation */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span className="font-semibold text-slate-700">Priority Markers:</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-rose-600" /> Critical
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-orange-600" /> High
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-amber-600" /> Medium
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-slate-600" /> Low
          </span>
        </div>

        <span className="text-slate-500">
          Plotted: <strong>{summary.plottedCount ?? incidents.length}</strong> valid location(s)
          {summary.excludedWithoutValidCoordinates
            ? ` • Excluded ${summary.excludedWithoutValidCoordinates} without valid coordinates`
            : ''}
        </span>
      </div>

      {error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-rose-600" />
          <p className="mt-2 text-sm font-semibold text-rose-900">{error}</p>
          <button
            type="button"
            onClick={loadMapIncidents}
            className="mt-3 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
          >
            Retry Map Load
          </button>
        </div>
      ) : loading ? (
        <IncidentCardSkeleton />
      ) : incidents.length === 0 ? (
        <EmptyState
          icon={MapPin}
          title="No incidents with valid coordinates found"
          description="Try clearing map filters or submit an incident with a valid map pin."
        />
      ) : (
        <>
          <IncidentMarkersMap
            incidents={incidents}
            onSelectIncident={handleOpenIncident}
          />

          {summary.byCategory?.length ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold text-slate-800">
                Reported Incident Count by Category (Basic Non-Predictive Aggregation)
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {summary.byCategory.map((row) => (
                  <span
                    key={row.category}
                    className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700"
                  >
                    {row.category}: <strong>{row.count}</strong>
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
