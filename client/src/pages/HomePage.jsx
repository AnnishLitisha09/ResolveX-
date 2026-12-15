import { Link } from 'react-router-dom';
import { Activity, ArrowRight, RefreshCw, Server } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { RoleOverviewCard } from '../components/RoleOverviewCard.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { ROLE_DEFINITIONS } from '../utils/constants.js';
import { formatUptime } from '../utils/formatters.js';

export function HomePage() {
  const { appName, health, healthLoading, healthError, refreshHealth } = useApp();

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
      ? 'Unreachable'
      : health?.status === 'ok'
        ? 'Operational'
        : 'Degraded';

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
              Phase 1 • Project Foundation
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {appName} — Intelligent Community Incident Intelligence &amp; Resolution Platform
            </h1>
            <p className="text-sm leading-relaxed text-slate-600 sm:text-base">
              Full-stack MERN architecture initialized with Express, Mongoose, Zod validation,
              Socket.IO, React Router, Axios, and Tailwind CSS.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={refreshHealth}
              disabled={healthLoading}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${healthLoading ? 'animate-spin' : ''}`} />
              Refresh Health
            </button>
            <Link
              to="/system-status"
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-2xs transition hover:bg-indigo-700"
            >
              Inspect Diagnostics
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Backend API
            </span>
            <Server className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-3">
            <StatusBadge status={statusTone} label={statusLabel} />
          </div>
          <p className="mt-3 text-xs text-slate-500">
            {healthError
              ? healthError
              : `Environment: ${health?.environment ?? 'pending'}`}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
              MongoDB State
            </span>
            <Activity className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-3 text-lg font-semibold capitalize text-slate-900">
            {healthLoading ? 'Checking...' : health?.database?.state ?? 'unavailable'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {health?.database?.configured
              ? 'Connection string configured'
              : 'Set MONGO_URI in server/.env to connect Atlas'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Server Uptime
            </span>
            <Activity className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-3 text-lg font-semibold text-slate-900">
            {healthLoading ? 'Checking...' : formatUptime(health?.uptimeSeconds)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Live response from /api/health</p>
        </div>
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Configured Product Roles</h2>
          <p className="text-sm text-slate-600">
            Role definitions shared across frontend and backend foundation layers.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {ROLE_DEFINITIONS.map((role) => (
            <RoleOverviewCard key={role.key} role={role} />
          ))}
        </div>
      </section>
    </div>
  );
}
