import { RefreshCw } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { formatTimestamp, formatUptime } from '../utils/formatters.js';

export function SystemStatusPage() {
  const { health, healthLoading, healthError, refreshHealth } = useApp();

  const statusTone = healthLoading
    ? 'loading'
    : healthError
      ? 'error'
      : health?.status === 'ok'
        ? 'ok'
        : 'degraded';

  const statusLabel = healthLoading
    ? 'Checking...'
    : healthError
      ? 'API Offline'
      : health?.status === 'ok'
        ? 'Healthy'
        : 'Degraded';

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">System Health</h1>
          <p className="mt-1 text-sm text-slate-600">
            Live telemetry from <code className="rounded bg-slate-200 px-1.5 py-0.5 text-xs">/api/health</code>.
          </p>
        </div>
        <button
          type="button"
          onClick={refreshHealth}
          disabled={healthLoading}
          className="inline-flex items-center gap-2 self-start rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-2xs transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${healthLoading ? 'animate-spin' : ''}`} />
          Check Health Now
        </button>
      </div>

      {healthError ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800"
        >
          <p className="font-semibold">Unable to reach backend health endpoint</p>
          <p className="mt-1">{healthError}</p>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <dl className="divide-y divide-slate-200">
          <div className="flex items-center justify-between px-6 py-4">
            <dt className="text-sm font-medium text-slate-600">Overall Status</dt>
            <dd>
              <StatusBadge status={statusTone} label={statusLabel} />
            </dd>
          </div>
          <div className="flex items-center justify-between px-6 py-4">
            <dt className="text-sm font-medium text-slate-600">Service Identifier</dt>
            <dd className="font-mono text-sm text-slate-900">{health?.service ?? '—'}</dd>
          </div>
          <div className="flex items-center justify-between px-6 py-4">
            <dt className="text-sm font-medium text-slate-600">Environment</dt>
            <dd className="font-mono text-sm text-slate-900">{health?.environment ?? '—'}</dd>
          </div>
          <div className="flex items-center justify-between px-6 py-4">
            <dt className="text-sm font-medium text-slate-600">Database State</dt>
            <dd className="font-mono text-sm capitalize text-slate-900">
              {health?.database?.state ?? '—'}
            </dd>
          </div>
          <div className="flex items-center justify-between px-6 py-4">
            <dt className="text-sm font-medium text-slate-600">Cloudinary Configured</dt>
            <dd className="font-mono text-sm text-slate-900">
              {health ? (health.integrations?.cloudinaryConfigured ? 'Yes' : 'No') : '—'}
            </dd>
          </div>
          <div className="flex items-center justify-between px-6 py-4">
            <dt className="text-sm font-medium text-slate-600">Process Uptime</dt>
            <dd className="font-mono text-sm text-slate-900">
              {formatUptime(health?.uptimeSeconds)}
            </dd>
          </div>
          <div className="flex items-center justify-between px-6 py-4">
            <dt className="text-sm font-medium text-slate-600">Last Checked</dt>
            <dd className="text-sm text-slate-900">{formatTimestamp(health?.timestamp)}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
