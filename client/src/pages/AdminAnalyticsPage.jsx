import { useCallback, useEffect, useState } from 'react';
import { BarChart3, Clock, RefreshCw } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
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
import {
  fetchAnalyticsOverview,
  fetchAnalyticsTrends,
} from '../services/analyticsService.js';
import { INCIDENT_CATEGORIES, STATUS_LABELS } from '../utils/constants.js';

const CHART_COLORS = ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#64748b'];

export function AdminAnalyticsPage() {
  const { showToast } = useToast();
  const { socket } = useSocket();

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [category, setCategory] = useState('');
  const [granularity, setGranularity] = useState('daily');

  const [overview, setOverview] = useState(null);
  const [trends, setTrends] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const filterParams = {
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        category: category || undefined,
      };
      const [overviewRes, trendsRes] = await Promise.all([
        fetchAnalyticsOverview(filterParams),
        fetchAnalyticsTrends({ ...filterParams, granularity }),
      ]);
      setOverview(overviewRes.data);
      setTrends(trendsRes.data);
    } catch (err) {
      const message = err.message || 'Failed to load incident analytics.';
      setError(message);
      showToast({ type: 'error', title: 'Analytics error', message });
    } finally {
      setLoading(false);
    }
  }, [category, endDate, granularity, showToast, startDate]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  useEffect(() => {
    if (!socket) return undefined;
    const handleRefresh = () => loadAnalytics();
    socket.on('incident:created', handleRefresh);
    socket.on('incident:updated', handleRefresh);
    socket.on('incident:assigned', handleRefresh);
    socket.on('incident:escalated', handleRefresh);
    socket.on('dashboard:refresh', handleRefresh);
    return () => {
      socket.off('incident:created', handleRefresh);
      socket.off('incident:updated', handleRefresh);
      socket.off('incident:assigned', handleRefresh);
      socket.off('incident:escalated', handleRefresh);
      socket.off('dashboard:refresh', handleRefresh);
    };
  }, [socket, loadAnalytics]);

  const summary = overview?.summary || {};
  const trendSeries = trends?.series || [];
  const byCategory = overview?.byCategory || [];
  const byPriority = overview?.byPriority || [];
  const byStatus = (overview?.byStatus || []).map((item) => ({
    ...item,
    label: STATUS_LABELS[item.status] || item.status,
  }));
  const departmentPerformance = overview?.departmentPerformance || [];
  const workerWorkload = overview?.workerWorkload || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
            <BarChart3 className="h-3.5 w-3.5" />
            Server-Side MongoDB Aggregations
          </span>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">Incident & Operations Analytics</h1>
          <p className="mt-1 text-sm text-slate-600">
            Live metrics aggregated directly from MongoDB collections across incidents, departments,
            and field worker assignments.
          </p>
        </div>

        <button
          type="button"
          onClick={loadAnalytics}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Filters Bar */}
      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
        <label className="text-xs font-medium text-slate-600">
          Start Date (UTC)
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm text-slate-800"
          />
        </label>

        <label className="text-xs font-medium text-slate-600">
          End Date (UTC)
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm text-slate-800"
          />
        </label>

        <label className="text-xs font-medium text-slate-600">
          Category Filter
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800"
          >
            <option value="">All Categories</option>
            {INCIDENT_CATEGORIES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>

        <label className="text-xs font-medium text-slate-600">
          Trend Granularity
          <select
            aria-label="Trend granularity"
            value={granularity}
            onChange={(e) => setGranularity(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800"
          >
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
          </select>
        </label>

        <div className="flex items-end">
          <button
            type="button"
            onClick={() => {
              setStartDate('');
              setEndDate('');
              setCategory('');
              setGranularity('daily');
            }}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Reset Filters
          </button>
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      ) : null}

      {loading ? (
        <IncidentCardSkeleton />
      ) : !overview || summary.totalIncidents === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="No analytics data in this range"
          description="Adjust the date/category filters or wait for new citizen incidents to arrive."
        />
      ) : (
        <>
          {/* KPI Summary Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Total Incidents</p>
              <p className="mt-2 text-2xl font-bold text-slate-900">{summary.totalIncidents}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Open Incidents</p>
              <p className="mt-2 text-2xl font-bold text-indigo-600">{summary.openIncidents}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Critical Incidents</p>
              <p className="mt-2 text-2xl font-bold text-rose-700">{summary.criticalIncidents}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Overdue Incidents</p>
              <p className="mt-2 text-2xl font-bold text-rose-600">{summary.overdueIncidents}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Resolved Incidents</p>
              <p className="mt-2 text-2xl font-bold text-emerald-600">
                {summary.resolvedIncidents}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                <Clock className="h-3.5 w-3.5" /> Avg Resolution
              </p>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {summary.avgResolutionHours}h
              </p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Daily / Weekly Trends */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-semibold text-slate-900">
                {granularity === 'weekly' ? 'Weekly' : 'Daily'} Report & Resolution Trends
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Consolidated incidents, linked reports, and resolutions (UTC).
              </p>
              <div className="mt-4 h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trendSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Area
                      type="monotone"
                      dataKey="incidents"
                      name="Incidents"
                      stroke="#4f46e5"
                      fill="#e0e7ff"
                      strokeWidth={2}
                    />
                    <Area
                      type="monotone"
                      dataKey="resolved"
                      name="Resolved"
                      stroke="#10b981"
                      fill="#d1fae5"
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* By Category */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-semibold text-slate-900">Incidents by Category</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Open vs resolved distribution across municipal categories.
              </p>
              <div className="mt-4 h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={byCategory}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="count" name="Total" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="resolvedCount" name="Resolved" fill="#10b981" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* By Priority */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-semibold text-slate-900">Incidents by Priority</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Severity stratification from explainable rule-based priority scoring.
              </p>
              <div className="mt-4 h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={byPriority}
                      dataKey="count"
                      nameKey="priority"
                      cx="50%"
                      cy="50%"
                      outerRadius={95}
                      label={(entry) => `${entry.priority}: ${entry.count}`}
                    >
                      {byPriority.map((entry, idx) => (
                        <Cell
                          key={entry.priority}
                          fill={CHART_COLORS[idx % CHART_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* By Workflow Status */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-semibold text-slate-900">Workflow Status Breakdown</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Distribution across intake, dispatch, field work, and closure.
              </p>
              <div className="mt-4 h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={byStatus}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Incidents" fill="#0ea5e9" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Department Performance & Worker Workload */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-semibold text-slate-900">Department Performance</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Resolution rate, overdue count, and average resolution time grouped by service unit.
              </p>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={departmentPerformance}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="department" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar
                      dataKey="resolutionRatePct"
                      name="Resolution Rate %"
                      fill="#10b981"
                      radius={[6, 6, 0, 0]}
                    />
                    <Bar
                      dataKey="overdueIncidents"
                      name="Overdue"
                      fill="#ef4444"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-semibold text-slate-900">Worker Workload</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Active vs completed field assignments per active worker.
              </p>
              {workerWorkload.length === 0 ? (
                <p className="mt-6 text-sm text-slate-500">No active field workers found.</p>
              ) : (
                <div className="mt-4 h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={workerWorkload}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="fullName" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      <Bar
                        dataKey="activeAssignments"
                        name="Active Tasks"
                        fill="#f59e0b"
                        radius={[6, 6, 0, 0]}
                      />
                      <Bar
                        dataKey="completedAssignments"
                        name="Completed"
                        fill="#4f46e5"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
