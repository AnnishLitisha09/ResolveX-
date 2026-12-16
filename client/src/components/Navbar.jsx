import { NavLink, useNavigate } from 'react-router-dom';
import { LogOut, Menu, ShieldAlert } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { getRoleHomePath } from '../utils/constants.js';
import { NotificationBell } from './notifications/NotificationBell.jsx';
import { StatusBadge } from './StatusBadge.jsx';

export function Navbar({ onOpenSidebar }) {
  const { appName, health, healthLoading, healthError } = useApp();
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();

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

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const navLinkClass = ({ isActive }) =>
    `rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-indigo-50 text-indigo-700'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3 sm:gap-6">
          {isAuthenticated && onOpenSidebar ? (
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={onOpenSidebar}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
          ) : null}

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

          <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
            <NavLink to="/" end className={navLinkClass}>
              Overview
            </NavLink>
            {isAuthenticated ? (
              <NavLink to={getRoleHomePath(user.role)} className={navLinkClass}>
                Workspace
              </NavLink>
            ) : null}
            <NavLink to="/system-status" className={navLinkClass}>
              System Health
            </NavLink>
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <StatusBadge status={badgeStatus} label={badgeLabel} />
          <NotificationBell />

          {isAuthenticated ? (
            <div className="flex items-center gap-2.5 border-l border-slate-200 pl-3">
              <div className="hidden text-right sm:block">
                <p className="text-xs font-semibold text-slate-900">{user.fullName}</p>
                <p className="font-mono text-[11px] text-slate-500">{user.role}</p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                Logout
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 border-l border-slate-200 pl-3">
              <NavLink to="/login" className={navLinkClass}>
                Sign In
              </NavLink>
              <NavLink
                to="/register"
                className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-indigo-700"
              >
                Register
              </NavLink>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
