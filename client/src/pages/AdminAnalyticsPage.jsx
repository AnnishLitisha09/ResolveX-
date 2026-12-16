import { useCallback, useEffect, useState } from 'react';
import { BarChart3, RefreshCw } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { EmptyState } from '../components/common/EmptyState.jsx';
import { IncidentCardSkeleton } from '../components/common/Skeletons.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { fetchIncidentAnalytics } from '../services/incidentService.js';
import { STATUS_LABELS } from '../utils/constants.js';

const CHART_COLORS = ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#64748b'];

export function AdminAnalyticsPage() {
  const { showToast } = useToast();
  const { socket } = useSocket();

  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetchIncidentAnalytics();
      setAnalytics(response.data);
    } catch (err) {
      const message = err.message || 'Failed to load incident analytics.';
      setError(message);
      showToast({ type: 'error', title: 'Analytics error', message });
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  useEffect(() => {
    if (!socket) return undefined;
    const handleRefresh = () => loadAnalytics();
    socket.on('incident:created', handleRefresh);
    socket.on('incident:consolidated', handleRefresh);
    socket.on('incident:updated', handleRefresh);
    socket.on('incident:assigned', handleRefresh);
    return () => {
      socket.off('incident:created', handleRefresh);
      socket.off('incident:consolidated', handleRefresh);
      socket.off('incident:updated', handleRefresh);
      socket.off('incident:assigned', handleRefresh);
    };
  }, [socket, loadAnalytics]);

  if (loading) {
    return <IncidentCardSkeleton count={3} />;
  }

  if (error) {
    return (
      <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800">
        {error}
      </div>
    );
  }

  const summary = analytics?.summary || {};
  const byCategory = analytics?.byCategory || [];
  const byStatus = (analytics?.byStatus || []).map((item) => ({
    ...item,
    label: STATUS_LABELS[item.status] || item.status,
  }));
  const byPriority = analytics?.byPriority || [];
  const dailyTrend = analytics?.dailyTrend || [];

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
            <BarChart3 className="h-3.5 w-3.5" />
            Operational Intelligence
          </span>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">Incident Analytics</h1>
          <p className="mt-1 text-sm text-slate-600">
            Live MongoDB aggregation across categories, priorities, SLA deadlines, and trends.
          </p>
        </div>

        <button
          type="button"
          onClick={loadAnalytics}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh Analytics
        </button>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Incidents</p>
          <p className="mt-2 text-2xl font-bold text-slate-900">{summary.total ?? 0}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Citizen Reports
          </p>
          <p className="mt-2 text-2xl font-bold text-indigo-600">{summary.totalReports ?? 0}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Open Queue</p>
          <p className="mt-2 text-2xl font-bold text-sky-600">{summary.openCount ?? 0}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Resolved / Closed
          </p>
          <p className="mt-2 text-2xl font-bold text-emerald-600">{summary.resolvedCount ?? 0}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Overdue SLA
          </p>
          <p className="mt-2 text-2xl font-bold text-rose-600">{summary.overdueCount ?? 0}</p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Avg priority score: {summary.avgPriorityScore ?? 0}
          </p>
        </div>
      </section>

      {summary.total === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="No incident data to chart yet"
          description="Charts will populate automatically once citizens begin submitting community incident reports."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-base font-semibold text-slate-900">Incidents by Category</h2>
            <div className="mt-4 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byCategory} margin={{ top: 10, right: 16, left: -16, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="category" tick={{ fontSize: 11 }} interval={0} angle={-15} textAnchor="end" />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-base font-semibold text-slate-900">Status Distribution</h2>
            <div className="mt-4 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={byStatus}
                    dataKey="count"
                    nameKey="label"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={95}
                    paddingAngle={3}
                    label={({ label, count }) => `${label}: ${count}`}
                  >
                    {byStatus.map((entry, idx) => (
                      <Cell key={entry.status} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-base font-semibold text-slate-900">Priority Breakdown</h2>
            <div className="mt-4 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byPriority} margin={{ top: 10, right: 16, left: -16, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="priority" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-base font-semibold text-slate-900">14-Day Activity Trend</h2>
            <div className="mt-4 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dailyTrend} margin={{ top: 10, right: 16, left: -16, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="incidents"
                    stroke="#4f46e5"
                    fill="#c7d2fe"
                    name="Incidents"
                  />
                  <Area
                    type="monotone"
                    dataKey="reports"
                    stroke="#10b981"
                    fill="#a7f3d0"
                    name="Reports"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
