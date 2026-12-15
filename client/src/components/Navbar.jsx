import { NavLink } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { StatusBadge } from './StatusBadge.jsx';

export function Navbar() {
  const { appName, health, healthLoading, healthError } = useApp();

  let badgeStatus = 'loading';
  let badgeLabel = 'Checking API...';

  if (!healthLoading) {
    if (healthError) {
      badgeStatus = 'error';
      badgeLabel = 'API Offline';
    } else if (health?.status === 'ok') {
      badgeStatus = 'ok';
      badgeLabel = 'API Healthy';
    } else {
      badgeStatus = 'degraded';
      badgeLabel = 'API Degraded';
    }
  }

  const navLinkClass = ({ isActive }) =>
    `rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-indigo-50 text-indigo-700'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
        <div className="flex items-center gap-6">
          <NavLink to="/" className="flex items-center gap-2.5 text-slate-900">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-sm">
              <ShieldAlert className="h-5 w-5" />
            </span>
            <div>
              <span className="block text-base font-bold tracking-tight">{appName}</span>
              <span className="block text-[11px] font-medium text-slate-500">
                Incident Intelligence
              </span>
            </div>
          </NavLink>

          <nav aria-label="Primary navigation" className="flex items-center gap-1">
            <NavLink to="/" end className={navLinkClass}>
              Overview
            </NavLink>
            <NavLink to="/system-status" className={navLinkClass}>
              System Health
            </NavLink>
          </nav>
        </div>

        <StatusBadge status={badgeStatus} label={badgeLabel} />
      </div>
    </header>
  );
}
