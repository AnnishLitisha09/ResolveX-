import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  Play,
  RefreshCw,
  ShieldAlert,
  Sliders,
} from 'lucide-react';
import { EmptyState } from '../components/common/EmptyState.jsx';
import { IncidentStatusBadge, PriorityBadge } from '../components/common/IncidentBadges.jsx';
import { IncidentCardSkeleton } from '../components/common/Skeletons.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import {
  fetchEscalationHistory,
  fetchOverdueIncidents,
  fetchSlaOverview,
  triggerManualSlaCheck,
  updateSlaPolicy,
} from '../services/slaService.js';
import { PRIORITY_LEVEL_LIST } from '../utils/constants.js';

const SLA_STATUS_BADGES = {
  ON_TRACK: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  WARNING: 'bg-amber-50 text-amber-800 border-amber-200',
  OVERDUE: 'bg-rose-50 text-rose-700 border-rose-200',
  ESCALATED: 'bg-purple-50 text-purple-800 border-purple-200',
  COMPLETED: 'bg-slate-100 text-slate-700 border-slate-300',
  CANCELLED: 'bg-slate-100 text-slate-500 border-slate-200',
};

const EVENT_TYPE_LABELS = {
  SLA_WARNING: '75% Warning',
  SLA_OVERDUE: '100% Overdue',
  SLA_ESCALATED: '125% Escalation',
};

export function AdminSlaPage() {
  const { showToast } = useToast();
  const { socket } = useSocket();

  const [activeTab, setActiveTab] = useState('tracked');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');

  const [overview, setOverview] = useState(null);
  const [overdueData, setOverdueData] = useState(null);
  const [historyData, setHistoryData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  const [editingPolicy, setEditingPolicy] = useState(null);
  const [policyForm, setPolicyForm] = useState({
    responseHours: '',
    resolutionHours: '',
    warningThresholdPct: '',
    overdueThresholdPct: '',
    escalationThresholdPct: '',
  });
  const [savingPolicy, setSavingPolicy] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [overviewRes, overdueRes, historyRes] = await Promise.all([
        fetchSlaOverview({
          status: statusFilter || undefined,
          priorityLevel: priorityFilter || undefined,
          limit: 30,
        }),
        fetchOverdueIncidents({
          priorityLevel: priorityFilter || undefined,
          limit: 30,
        }),
        fetchEscalationHistory({ limit: 30 }),
      ]);
      setOverview(overviewRes.data);
      setOverdueData(overdueRes.data);
      setHistoryData(historyRes.data);
    } catch (err) {
      const message = err.message || 'Failed to load SLA monitoring data.';
      setError(message);
      showToast({ type: 'error', title: 'SLA load error', message });
    } finally {
      setLoading(false);
    }
  }, [priorityFilter, showToast, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!socket) return undefined;
    const refresh = () => loadData();
    socket.on('incident:escalated', refresh);
    socket.on('incident:updated', refresh);
    socket.on('incident:created', refresh);
    socket.on('dashboard:refresh', refresh);
    return () => {
      socket.off('incident:escalated', refresh);
      socket.off('incident:updated', refresh);
      socket.off('incident:created', refresh);
      socket.off('dashboard:refresh', refresh);
    };
  }, [socket, loadData]);

  const handleManualCheck = async () => {
    setChecking(true);
    try {
      const response = await triggerManualSlaCheck();
      const res = response.data;
      showToast({
        type: 'success',
        title: 'SLA check completed',
        message: `Evaluated ${res.evaluatedCount} open SLA(s): ${res.warningsTriggered} warning(s), ${res.overdueMarked} overdue, ${res.escalationsTriggered} escalated.`,
      });
      await loadData();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Check failed',
        message: err.message || 'Could not execute manual SLA check.',
      });
    } finally {
      setChecking(false);
    }
  };

  const openPolicyEditor = (policy) => {
    setEditingPolicy(policy);
    setPolicyForm({
      responseHours: String(policy.responseHours),
      resolutionHours: String(policy.resolutionHours),
      warningThresholdPct: String(policy.warningThresholdPct),
      overdueThresholdPct: String(policy.overdueThresholdPct),
      escalationThresholdPct: String(policy.escalationThresholdPct),
    });
  };

  const handleSavePolicy = async (event) => {
    event.preventDefault();
    if (!editingPolicy) return;
    setSavingPolicy(true);
    try {
      await updateSlaPolicy(editingPolicy.priorityLevel, {
        responseHours: Number(policyForm.responseHours),
        resolutionHours: Number(policyForm.resolutionHours),
        warningThresholdPct: Number(policyForm.warningThresholdPct),
        overdueThresholdPct: Number(policyForm.overdueThresholdPct),
        escalationThresholdPct: Number(policyForm.escalationThresholdPct),
      });
      showToast({
        type: 'success',
        title: 'SLA policy updated',
        message: `${editingPolicy.priorityLevel} policy deadlines recalculated for active incidents.`,
      });
      setEditingPolicy(null);
      await loadData();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Policy update rejected',
        message: err.message || 'Invalid policy configuration.',
      });
    } finally {
      setSavingPolicy(false);
    }
  };

  const summary = overview?.summary || {};
  const policies = overview?.policies || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
            <Clock className="h-3.5 w-3.5" />
            Automated UTC SLA Engine
          </span>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">SLA Monitoring & Escalations</h1>
          <p className="mt-1 text-sm text-slate-600">
            Tracks distinct response and resolution deadlines with automated 75% warnings, 100%
            overdue detection, and 125% administrative escalation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleManualCheck}
            disabled={checking}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            <Play className="h-4 w-4" />
            {checking ? 'Running Check...' : 'Run SLA Check Now'}
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 text-xs text-indigo-900">
        <div className="flex items-start gap-2.5">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
          <div className="space-y-1">
            <p className="font-semibold">
              Demonstration Defaults & Metric Definitions (Non-Municipal Standards)
            </p>
            <p className="text-indigo-800">
              Default targets (Critical 4h, High 12h, Medium 24h, Low 72h) are demonstration
              defaults. <strong>Response Deadline</strong> measures initial admin/worker triage,
              whereas <strong>Resolution Deadline</strong> governs final closure and escalation
              thresholds. All evaluations run on UTC timestamps in the scheduled backend job.
            </p>
          </div>
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">On Track</p>
          <p className="mt-2 text-2xl font-bold text-emerald-700">{summary.onTrack ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Warning (75%+)</p>
          <p className="mt-2 text-2xl font-bold text-amber-600">{summary.warning ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Overdue (100%+)</p>
          <p className="mt-2 text-2xl font-bold text-rose-600">{summary.overdue ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Escalated (125%+)</p>
          <p className="mt-2 text-2xl font-bold text-purple-700">{summary.escalated ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Completed / Closed</p>
          <p className="mt-2 text-2xl font-bold text-slate-800">{summary.completed ?? 0}</p>
        </div>
      </div>

      {/* Configurable SLA Policies */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Configurable SLA Policies</h2>
            <p className="text-xs text-slate-500">
              Demonstration targets applied automatically on incident creation or priority update.
            </p>
          </div>
          {summary.lastCheckedAt ? (
            <span className="text-xs text-slate-500">
              Last UTC check: {new Date(summary.lastCheckedAt).toUTCString()}
            </span>
          ) : null}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {policies.map((policy) => (
            <div
              key={policy.priorityLevel}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
            >
              <div className="flex items-center justify-between">
                <PriorityBadge level={policy.priorityLevel} />
                <button
                  type="button"
                  onClick={() => openPolicyEditor(policy)}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50"
                >
                  <Sliders className="h-3.5 w-3.5" />
                  Edit
                </button>
              </div>
              <dl className="mt-3 space-y-1 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate-500">Response target</dt>
                  <dd className="font-semibold text-slate-800">{policy.responseHours}h</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Resolution target</dt>
                  <dd className="font-semibold text-slate-800">{policy.resolutionHours}h</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Thresholds</dt>
                  <dd className="font-mono text-[11px] text-slate-700">
                    {policy.warningThresholdPct}% / {policy.overdueThresholdPct}% /{' '}
                    {policy.escalationThresholdPct}%
                  </dd>
                </div>
              </dl>
            </div>
          ))}
        </div>
      </div>

      {/* Tabs & Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="flex flex-wrap gap-2" role="tablist">
            {[
              { id: 'tracked', label: 'Tracked Incidents', count: overview?.pagination?.totalItems },
              {
                id: 'overdue',
                label: 'Overdue Queue',
                count: overdueData?.pagination?.totalItems,
              },
              {
                id: 'history',
                label: 'Escalation History',
                count: historyData?.pagination?.totalItems,
              },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                  activeTab === tab.id
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab.label} ({tab.count ?? 0})
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeTab === 'tracked' ? (
              <select
                aria-label="Filter SLA status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700"
              >
                <option value="">All SLA Statuses</option>
                <option value="ON_TRACK">On Track</option>
                <option value="WARNING">Warning</option>
                <option value="OVERDUE">Overdue</option>
                <option value="ESCALATED">Escalated</option>
                <option value="COMPLETED">Completed</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            ) : null}

            {activeTab !== 'history' ? (
              <select
                aria-label="Filter priority level"
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700"
              >
                <option value="">All Priorities</option>
                {PRIORITY_LEVEL_LIST.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            ) : null}
          </div>
        </div>

        <div className="mt-4">
          {loading ? (
            <IncidentCardSkeleton />
          ) : activeTab === 'tracked' ? (
            overview?.items?.length ? (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5 font-semibold">Incident</th>
                      <th className="px-3 py-2.5 font-semibold">Priority</th>
                      <th className="px-3 py-2.5 font-semibold">SLA State</th>
                      <th className="px-3 py-2.5 font-semibold">Response Deadline (UTC)</th>
                      <th className="px-3 py-2.5 font-semibold">Resolution Deadline (UTC)</th>
                      <th className="px-3 py-2.5 font-semibold">Elapsed</th>
                      <th className="px-3 py-2.5 font-semibold">Escalation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {overview.items.map((row) => (
                      <tr key={row._id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-3">
                          <Link
                            to={`/admin/incidents/${row.incident._id}`}
                            className="font-semibold text-indigo-700 hover:underline"
                          >
                            {row.incident.title}
                          </Link>
                          <div className="mt-1 flex items-center gap-2">
                            <span className="text-slate-500">{row.incident.category}</span>
                            <IncidentStatusBadge status={row.incident.status} />
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <PriorityBadge level={row.priorityLevel} />
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 font-semibold ${
                              SLA_STATUS_BADGES[row.status] || SLA_STATUS_BADGES.ON_TRACK
                            }`}
                          >
                            {row.status}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-slate-600">
                          {new Date(row.responseDeadline).toISOString().slice(0, 16).replace('T', ' ')}
                          {row.respondedAt ? (
                            <span className="mt-0.5 block text-[11px] text-emerald-700">
                              Responded
                            </span>
                          ) : null}
                        </td>
                        <td className="px-3 py-3 text-slate-600">
                          {new Date(row.resolutionDeadline).toISOString().slice(0, 16).replace('T', ' ')}
                        </td>
                        <td className="px-3 py-3 font-mono font-semibold text-slate-800">
                          {row.elapsedPct}%
                        </td>
                        <td className="px-3 py-3 text-slate-700">
                          {row.escalationLevel > 0 ? `Level ${row.escalationLevel}` : 'None'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState
                icon={CheckCircle2}
                title="No tracked SLA records match"
                description="Tracked SLA timelines appear automatically as incidents are reported."
              />
            )
          ) : activeTab === 'overdue' ? (
            overdueData?.items?.length ? (
              <div className="space-y-3">
                {overdueData.items.map((item) => (
                  <div
                    key={item._id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-rose-200 bg-rose-50/40 p-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <PriorityBadge level={item.priorityLevel} />
                        <IncidentStatusBadge status={item.status} />
                        {item.escalationLevel > 0 ? (
                          <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-semibold text-purple-800">
                            Escalation Level {item.escalationLevel}
                          </span>
                        ) : null}
                      </div>
                      <Link
                        to={`/admin/incidents/${item._id}`}
                        className="block text-sm font-semibold text-slate-900 hover:text-indigo-700"
                      >
                        {item.title}
                      </Link>
                      <p className="text-xs text-slate-600">
                        {item.category} • Overdue by {item.overdueHours}h ({item.elapsedPct}% of SLA)
                      </p>
                    </div>
                    <Link
                      to={`/admin/incidents/${item._id}`}
                      className="rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-rose-700 shadow-xs ring-1 ring-rose-200 hover:bg-rose-50"
                    >
                      Inspect Incident
                    </Link>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={CheckCircle2}
                title="No overdue incidents"
                description="All open incidents are currently within their resolution SLA windows."
              />
            )
          ) : historyData?.items?.length ? (
            <div className="space-y-3">
              {historyData.items.map((rec) => (
                <div
                  key={rec._id}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-semibold text-indigo-800">
                        {rec.eventType === 'SLA_ESCALATED' ? (
                          <ShieldAlert className="h-3.5 w-3.5" />
                        ) : (
                          <AlertTriangle className="h-3.5 w-3.5" />
                        )}
                        {EVENT_TYPE_LABELS[rec.eventType] || rec.eventType}
                      </span>
                      <span className="text-xs font-medium text-slate-500">
                        Target tier: {rec.escalatedToLevel} (Level {rec.escalationLevel})
                      </span>
                    </div>
                    <p className="text-sm font-medium text-slate-900">{rec.reason}</p>
                    <p className="text-xs text-slate-500">
                      Triggered at {new Date(rec.triggeredAt).toUTCString()} • Elapsed:{' '}
                      {rec.elapsedPct}%
                    </p>
                  </div>
                  {rec.incidentId?._id ? (
                    <Link
                      to={`/admin/incidents/${rec.incidentId._id}`}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      View Incident
                    </Link>
                  ) : null}
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={Clock}
              title="No SLA escalation events recorded yet"
              description="Threshold warnings, overdue marks, and escalations appear here with deduplicated audit history."
            />
          )}
        </div>
      </div>

      {/* Edit SLA Policy Modal */}
      {editingPolicy ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="sla-policy-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <form
            onSubmit={handleSavePolicy}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl"
          >
            <h3 id="sla-policy-modal-title" className="text-lg font-bold text-slate-900">
              Configure {editingPolicy.priorityLevel} SLA Policy
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs font-semibold text-slate-700">
                Response Hours
                <input
                  type="number"
                  step="0.25"
                  min="0.25"
                  required
                  value={policyForm.responseHours}
                  onChange={(e) =>
                    setPolicyForm((prev) => ({ ...prev, responseHours: e.target.value }))
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </label>
              <label className="text-xs font-semibold text-slate-700">
                Resolution Hours
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  required
                  value={policyForm.resolutionHours}
                  onChange={(e) =>
                    setPolicyForm((prev) => ({ ...prev, resolutionHours: e.target.value }))
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </label>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <label className="text-xs font-semibold text-slate-700">
                Warning %
                <input
                  type="number"
                  min="1"
                  max="99"
                  required
                  value={policyForm.warningThresholdPct}
                  onChange={(e) =>
                    setPolicyForm((prev) => ({ ...prev, warningThresholdPct: e.target.value }))
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
                />
              </label>
              <label className="text-xs font-semibold text-slate-700">
                Overdue %
                <input
                  type="number"
                  min="50"
                  max="200"
                  required
                  value={policyForm.overdueThresholdPct}
                  onChange={(e) =>
                    setPolicyForm((prev) => ({ ...prev, overdueThresholdPct: e.target.value }))
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
                />
              </label>
              <label className="text-xs font-semibold text-slate-700">
                Escalate %
                <input
                  type="number"
                  min="100"
                  max="500"
                  required
                  value={policyForm.escalationThresholdPct}
                  onChange={(e) =>
                    setPolicyForm((prev) => ({ ...prev, escalationThresholdPct: e.target.value }))
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingPolicy(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingPolicy}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {savingPolicy ? 'Saving...' : 'Save Policy'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
