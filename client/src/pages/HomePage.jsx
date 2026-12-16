import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Clock,
  MapPin,
  RefreshCw,
  Server,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { RoleOverviewCard } from '../components/RoleOverviewCard.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { getRoleHomePath, ROLE_DEFINITIONS } from '../utils/constants.js';
import { formatUptime } from '../utils/formatters.js';

const CAPABILITIES = [
  {
    icon: Sparkles,
    title: 'Explainable Intelligence',
    description:
      'Deterministic duplicate scoring, weighted 0–100 priority breakdowns, and skill/workload worker recommendations.',
  },
  {
    icon: Clock,
    title: 'UTC SLA & Escalation',
    description:
      'Distinct response and resolution targets with automated 75% warnings, 100% overdue flags, and 125% escalation.',
  },
  {
    icon: MapPin,
    title: 'Interactive Geo-Map',
    description:
      'OpenStreetMap location pinning with priority-styled markers, category filters, and verified Cloudinary evidence.',
  },
  {
    icon: BarChart3,
    title: 'Real-Time Analytics',
    description:
      'Socket.IO live dashboard synchronization backed by MongoDB aggregations for daily/weekly trends and workloads.',
  },
];

export function HomePage() {
  const { appName, health, healthLoading, healthError, refreshHealth } = useApp();
  const { user, isAuthenticated } = useAuth();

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
      <section className="relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-white via-white to-indigo-50/60 p-6 shadow-xs sm:p-10">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-3.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200/70">
              Civic Operations &amp; Triage Platform
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              {appName} — Intelligent Community Incident &amp; Resolution Platform
            </h1>
            <p className="text-sm leading-relaxed text-slate-600 sm:text-base">
              Report neighborhood infrastructure issues with geo-pinned photo evidence, prevent
              duplicate chaos, prioritize fairly using explainable rules, and track SLA-backed
              field resolution in real time.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={refreshHealth}
              disabled={healthLoading}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${healthLoading ? 'animate-spin' : ''}`} />
              Refresh Health
            </button>
            {isAuthenticated ? (
              <Link
                to={getRoleHomePath(user.role)}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
              >
                Open Workspace
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-100"
                >
                  Create Account
                </Link>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
                >
                  Sign In
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {CAPABILITIES.map((cap) => {
          const Icon = cap.icon;
          return (
            <div
              key={cap.title}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-indigo-200"
            >
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <Icon className="h-4.5 w-4.5" />
              </span>
              <h2 className="mt-3 text-sm font-semibold text-slate-900">{cap.title}</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{cap.description}</p>
            </div>
          );
        })}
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
              ? 'Atlas cluster connection verified'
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
          <h2 className="text-lg font-semibold text-slate-900">Role-Based Workspaces</h2>
          <p className="text-sm text-slate-600">
            Dedicated portals for community reporters, department dispatchers, and field engineers.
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
