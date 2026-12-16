import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  Flame,
  FolderOpen,
  Layers,
  RefreshCw,
} from 'lucide-react';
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

const PRIORITY_CHART_COLORS = {
  CRITICAL: '#e11d48',
  HIGH: '#ea580c',
  MEDIUM: '#d97706',
  LOW: '#64748b',
};

function formatUtcDateInput(date) {
  return date.toISOString().slice(0, 10);
}

function shortenWorkerName(fullName = '') {
  return fullName.replace(/\s*\(Field Worker\)\s*/i, '').trim() || fullName;
}

function shortenCategoryLabel(label = '') {
  return label.length > 14 ? `${label.slice(0, 13)}…` : label;
}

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

  const hasInvalidDateRange = Boolean(startDate && endDate && startDate > endDate);

  const loadAnalytics = useCallback(async () => {
    if (hasInvalidDateRange) {
      setError('Start Date cannot be later than End Date.');
      setLoading(false);
      return;
    }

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
  }, [category, endDate, granularity, hasInvalidDateRange, showToast, startDate]);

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

  const applyDatePreset = (days) => {
    if (!days) {
      setStartDate('');
      setEndDate('');
      return;
    }
    const end = new Date();
    const start = new Date();
    start.setUTCDate(start.getUTCDate() - (days - 1));
    setStartDate(formatUtcDateInput(start));
    setEndDate(formatUtcDateInput(end));
  };

  const summary = overview?.summary || {};
  const trendSeries = trends?.series || [];
  const byCategory = (overview?.byCategory || []).map((item) => ({
    ...item,
    shortCategory: shortenCategoryLabel(item.category),
  }));
  const byPriorityAll = overview?.byPriority || [];
  const byPriorityActive = byPriorityAll.filter((item) => (item.count || 0) > 0);
  const byStatus = (overview?.byStatus || []).map((item) => ({
    ...item,
    label: STATUS_LABELS[item.status] || item.status,
  }));
  const departmentPerformance = (overview?.departmentPerformance || []).map((dept) => ({
    ...dept,
    shortDepartment: shortenCategoryLabel(dept.department),
  }));
  const workerWorkload = (overview?.workerWorkload || []).map((worker) => ({
    ...worker,
    shortName: shortenWorkerName(worker.fullName),
  }));

  const kpiCards = [
    {
      label: 'Total Incidents',
      value: summary.totalIncidents ?? 0,
      icon: Layers,
      tone: 'border-t-slate-700 text-slate-900',
    },
    {
      label: 'Open Incidents',
      value: summary.openIncidents ?? 0,
      icon: FolderOpen,
      tone: 'border-t-indigo-600 text-indigo-700',
    },
    {
      label: 'Critical Incidents',
      value: summary.criticalIncidents ?? 0,
      icon: Flame,
      tone: 'border-t-rose-600 text-rose-700',
    },
    {
      label: 'Overdue Incidents',
      value: summary.overdueIncidents ?? 0,
      icon: AlertTriangle,
      tone: 'border-t-amber-600 text-amber-700',
    },
    {
      label: 'Resolved Incidents',
      value: summary.resolvedIncidents ?? 0,
      icon: CheckCircle2,
      tone: 'border-t-emerald-600 text-emerald-700',
    },
    {
      label: 'Avg Resolution',
      value: `${summary.avgResolutionHours ?? 0}h`,
      icon: Clock,
      tone: 'border-t-sky-600 text-slate-900',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
            <BarChart3 className="h-3.5 w-3.5" />
            Server-Side MongoDB Aggregations
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            Incident &amp; Operations Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Live metrics aggregated directly from MongoDB collections across incidents, service
            units, and field worker assignments.
          </p>
        </div>

        <button
          type="button"
          onClick={loadAnalytics}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Filters & Quick Date Presets */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Filter Window &amp; Granularity
          </span>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => applyDatePreset(7)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              Last 7d
            </button>
            <button
              type="button"
              onClick={() => applyDatePreset(30)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              Last 30d
            </button>
            <button
              type="button"
              onClick={() => applyDatePreset(null)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              All Time
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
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
                setError('');
              }}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Reset Filters
            </button>
          </div>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
        >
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
            {kpiCards.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.label}
                  className={`rounded-2xl border border-slate-200 border-t-4 bg-white p-4 shadow-xs ${card.tone}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-slate-500">{card.label}</p>
                    <Icon className="h-4 w-4 text-slate-400" />
                  </div>
                  <p className="mt-2 text-2xl font-bold">{card.value}</p>
                </div>
              );
            })}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Daily / Weekly Trends */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-base font-semibold text-slate-900">
                {granularity === 'weekly' ? 'Weekly' : 'Daily'} Report &amp; Resolution Trends
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Consolidated incidents, individual reports, and resolutions (UTC).
              </p>
              {trendSeries.length === 0 ? (
                <p className="mt-12 text-center text-xs text-slate-500">
                  No trend points in selected UTC window.
                </p>
              ) : (
                <div className="mt-4 h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={trendSeries}
                      margin={{ top: 10, right: 16, left: -12, bottom: 8 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      <Area
                        type="monotone"
                        dataKey="reports"
                        name="Reports"
                        stroke="#0ea5e9"
                        fill="#e0f2fe"
                        strokeWidth={2}
                        dot={{ r: 3 }}
                      />
                      <Area
                        type="monotone"
                        dataKey="incidents"
                        name="Incidents"
                        stroke="#4f46e5"
                        fill="#e0e7ff"
                        strokeWidth={2}
                        dot={{ r: 3 }}
                      />
                      <Area
                        type="monotone"
                        dataKey="resolved"
                        name="Resolved"
                        stroke="#10b981"
                        fill="#d1fae5"
                        strokeWidth={2}
                        dot={{ r: 3 }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* By Category */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-base font-semibold text-slate-900">Incidents by Category</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Total vs resolved volume across municipal categories.
              </p>
              <div className="mt-4 h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={byCategory}
                    margin={{ top: 10, right: 16, left: -12, bottom: 26 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis
                      dataKey="shortCategory"
                      interval={0}
                      angle={-18}
                      textAnchor="end"
                      height={54}
                      tick={{ fontSize: 11 }}
                    />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip
                      labelFormatter={(_label, payload) =>
                        payload?.[0]?.payload?.category || _label
                      }
                    />
                    <Legend />
                    <Bar dataKey="count" name="Total" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                    <Bar
                      dataKey="resolvedCount"
                      name="Resolved"
                      fill="#10b981"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* By Priority (Donut with non-zero slices + Legend -> zero overlapping text labels) */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-base font-semibold text-slate-900">Incidents by Priority</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Severity stratification from explainable rule-based priority scoring.
              </p>
              {byPriorityActive.length === 0 ? (
                <p className="mt-12 text-center text-xs text-slate-500">No priority data.</p>
              ) : (
                <div className="mt-4 h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={byPriorityActive}
                        dataKey="count"
                        nameKey="priority"
                        cx="50%"
                        cy="46%"
                        innerRadius={52}
                        outerRadius={90}
                        paddingAngle={3}
                      >
                        {byPriorityActive.map((entry) => (
                          <Cell
                            key={entry.priority}
                            fill={PRIORITY_CHART_COLORS[entry.priority] || '#64748b'}
                          />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend verticalAlign="bottom" height={36} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* By Workflow Status */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-base font-semibold text-slate-900">Workflow Status Breakdown</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Distribution across intake, dispatch, field work, and closure.
              </p>
              <div className="mt-4 h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={byStatus}
                    margin={{ top: 10, right: 16, left: -12, bottom: 20 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis
                      dataKey="label"
                      interval={0}
                      angle={-15}
                      textAnchor="end"
                      height={48}
                      tick={{ fontSize: 11 }}
                    />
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
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Department Performance</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Dual-scale view comparing Resolution Rate (%) against Overdue incident counts.
                </p>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={departmentPerformance}
                    margin={{ top: 8, right: 8, left: -12, bottom: 24 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis
                      dataKey="shortDepartment"
                      interval={0}
                      angle={-18}
                      textAnchor="end"
                      height={52}
                      tick={{ fontSize: 11 }}
                    />
                    <YAxis
                      yAxisId="pct"
                      domain={[0, 100]}
                      tick={{ fontSize: 11 }}
                      unit="%"
                    />
                    <YAxis
                      yAxisId="cnt"
                      orientation="right"
                      allowDecimals={false}
                      tick={{ fontSize: 11 }}
                    />
                    <Tooltip
                      labelFormatter={(_label, payload) =>
                        payload?.[0]?.payload?.department || _label
                      }
                    />
                    <Legend />
                    <Bar
                      yAxisId="pct"
                      dataKey="resolutionRatePct"
                      name="Resolution Rate %"
                      fill="#10b981"
                      radius={[6, 6, 0, 0]}
                    />
                    <Bar
                      yAxisId="cnt"
                      dataKey="overdueIncidents"
                      name="Overdue"
                      fill="#ef4444"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {departmentPerformance.length > 0 ? (
                <div className="overflow-x-auto border-t border-slate-100 pt-3">
                  <table className="min-w-full text-left text-xs">
                    <thead className="text-slate-500">
                      <tr>
                        <th className="py-1.5 pr-3 font-semibold">Unit / Category</th>
                        <th className="px-2 py-1.5 font-semibold">Total</th>
                        <th className="px-2 py-1.5 font-semibold">Resolved</th>
                        <th className="px-2 py-1.5 font-semibold">Overdue</th>
                        <th className="px-2 py-1.5 font-semibold">Rate</th>
                        <th className="pl-2 py-1.5 font-semibold">Avg Hrs</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {departmentPerformance.map((row) => (
                        <tr key={row.department}>
                          <td className="py-1.5 pr-3 font-medium text-slate-900">
                            {row.department}
                          </td>
                          <td className="px-2 py-1.5">{row.totalIncidents ?? '—'}</td>
                          <td className="px-2 py-1.5 text-emerald-700">
                            {row.resolvedIncidents ?? '—'}
                          </td>
                          <td className="px-2 py-1.5 text-rose-600">
                            {row.overdueIncidents ?? 0}
                          </td>
                          <td className="px-2 py-1.5 font-semibold">{row.resolutionRatePct ?? 0}%</td>
                          <td className="pl-2 py-1.5">{row.avgResolutionHours ?? 0}h</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </div>

            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Worker Workload</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Active vs completed field assignments per active worker.
                </p>
              </div>
              {workerWorkload.length === 0 ? (
                <p className="mt-6 text-sm text-slate-500">No active field workers found.</p>
              ) : (
                <>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={workerWorkload}
                        margin={{ top: 8, right: 16, left: -12, bottom: 24 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis
                          dataKey="shortName"
                          interval={0}
                          angle={-15}
                          textAnchor="end"
                          height={50}
                          tick={{ fontSize: 11 }}
                        />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip
                          labelFormatter={(_label, payload) =>
                            payload?.[0]?.payload?.fullName || _label
                          }
                        />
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

                  <div className="overflow-x-auto border-t border-slate-100 pt-3">
                    <table className="min-w-full text-left text-xs">
                      <thead className="text-slate-500">
                        <tr>
                          <th className="py-1.5 pr-3 font-semibold">Worker</th>
                          <th className="px-2 py-1.5 font-semibold">Status</th>
                          <th className="px-2 py-1.5 font-semibold">Active</th>
                          <th className="px-2 py-1.5 font-semibold">Done</th>
                          <th className="pl-2 py-1.5 font-semibold">Avg Time</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-slate-700">
                        {workerWorkload.map((worker) => (
                          <tr key={worker.workerId || worker.fullName}>
                            <td className="py-1.5 pr-3 font-medium text-slate-900">
                              {worker.shortName}
                            </td>
                            <td className="px-2 py-1.5">
                              <span
                                className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  worker.isAvailable === false
                                    ? 'bg-slate-100 text-slate-600'
                                    : 'bg-emerald-50 text-emerald-700'
                                }`}
                              >
                                {worker.isAvailable === false ? 'Busy' : 'Available'}
                              </span>
                            </td>
                            <td className="px-2 py-1.5 font-semibold text-amber-700">
                              {worker.activeAssignments ?? 0}
                            </td>
                            <td className="px-2 py-1.5 text-indigo-700">
                              {worker.completedAssignments ?? 0}
                            </td>
                            <td className="pl-2 py-1.5">{worker.avgCompletionHours ?? 0}h</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
