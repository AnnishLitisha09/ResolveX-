import { Link, Outlet } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  MapPin,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';

const PLATFORM_HIGHLIGHTS = [
  {
    icon: Sparkles,
    title: 'Explainable Rule-Based Intelligence',
    description:
      'Transparent duplicate detection, 0–100 priority scoring, and ranked worker matching without black-box guesswork.',
  },
  {
    icon: MapPin,
    title: 'Interactive OpenStreetMap Reporting',
    description:
      'Geo-pin municipal issues with validated image evidence while preserving every citizen report.',
  },
  {
    icon: Clock,
    title: 'Automated UTC SLA Escalation',
    description:
      'Dedicated response and resolution targets with 75% warnings, 100% overdue flags, and 125% escalation.',
  },
  {
    icon: CheckCircle2,
    title: 'Live Socket.IO Dispatch Loop',
    description:
      'Instant status broadcasts, role-scoped notifications, and field worker proof uploads from report to resolution.',
  },
];

export function AuthLayout() {
  const { appName } = useApp();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 lg:grid lg:grid-cols-12">
      {/* Desktop Brand Showcase Panel */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-slate-950 p-10 text-white lg:col-span-5 lg:flex xl:p-14">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-indigo-600/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-0 bottom-0 h-72 w-72 rounded-full bg-sky-500/15 blur-3xl"
        />

        <div className="relative z-10">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-xs font-medium text-slate-300 transition hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Overview
          </Link>

          <div className="mt-10 flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-lg shadow-indigo-950/50">
              <ShieldAlert className="h-6 w-6" />
            </span>
            <div>
              <p className="text-xl font-bold tracking-tight">{appName}</p>
              <p className="text-xs text-slate-400">
                Community Incident Intelligence &amp; Resolution
              </p>
            </div>
          </div>

          <h2 className="mt-10 text-2xl font-bold leading-snug tracking-tight text-white xl:text-3xl">
            Faster civic triage, accountable SLAs, and transparent field resolution.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-300">
            One unified operational workspace connecting citizens, department administrators, and
            dispatched field crews in real time.
          </p>

          <div className="mt-10 space-y-5">
            {PLATFORM_HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="flex items-start gap-3.5">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-indigo-300">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-white">{item.title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                      {item.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <p className="relative z-10 text-xs text-slate-500">
          Protected with JWT authentication, bcrypt hashing, and role-based access control.
        </p>
      </aside>

      {/* Focused Auth Form Area */}
      <div className="flex min-h-screen flex-col justify-between px-4 py-6 sm:px-8 lg:col-span-7 lg:px-12 lg:py-10">
        {/* Compact Mobile Back Link + Brand (no app navbar clutter) */}
        <div className="mx-auto flex w-full max-w-md items-center justify-between lg:hidden">
          <Link to="/" className="flex items-center gap-2 text-slate-900">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <ShieldAlert className="h-4 w-4" />
            </span>
            <span className="text-sm font-bold tracking-tight">{appName}</span>
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Overview
          </Link>
        </div>

        <main className="mx-auto my-auto w-full max-w-md py-6">
          <Outlet />
        </main>

        <p className="mx-auto w-full max-w-md text-center text-[11px] text-slate-400">
          {appName} Civic Operations Platform
        </p>
      </div>
    </div>
  );
}
