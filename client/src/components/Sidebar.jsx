import { NavLink } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Clock,
  FilePlus2,
  FolderKanban,
  Home,
  LayoutDashboard,
  MapPin,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { ROLES } from '../utils/constants.js';

function getSidebarItems(role) {
  if (role === ROLES.CITIZEN) {
    return [
      { to: '/citizen', label: 'My Incidents', icon: FolderKanban, end: true },
      { to: '/citizen/report', label: 'Report Incident', icon: FilePlus2, end: true },
      { to: '/citizen/map', label: 'Incident Map', icon: MapPin, end: true },
      { to: '/', label: 'Platform Overview', icon: Home, end: true },
      { to: '/system-status', label: 'System Health', icon: Activity, end: true },
    ];
  }

  if (role === ROLES.DEPARTMENT_ADMIN) {
    return [
      { to: '/admin', label: 'Incident Management', icon: LayoutDashboard, end: true },
      { to: '/admin/sla', label: 'SLA & Escalations', icon: Clock, end: true },
      { to: '/admin/analytics', label: 'Analytics', icon: BarChart3, end: true },
      { to: '/admin/map', label: 'Incident Map', icon: MapPin, end: true },
      { to: '/admin/users', label: 'User Directory', icon: Users, end: true },
      { to: '/', label: 'Platform Overview', icon: Home, end: true },
      { to: '/system-status', label: 'System Health', icon: Activity, end: true },
    ];
  }

  if (role === ROLES.FIELD_WORKER) {
    return [
      { to: '/worker', label: 'Assigned Work Orders', icon: Wrench, end: true },
      { to: '/worker/map', label: 'Assigned Map', icon: MapPin, end: true },
      { to: '/', label: 'Platform Overview', icon: Home, end: true },
      { to: '/system-status', label: 'System Health', icon: Activity, end: true },
    ];
  }

  return [];
}

export function Sidebar({ isMobileOpen, onCloseMobile }) {
  const { user } = useAuth();
  const items = getSidebarItems(user?.role);

  const linkClass = ({ isActive }) =>
    `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-indigo-50 text-indigo-700'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;

  const navContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-6">
        <div>
          <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Navigation
          </p>
          <nav aria-label="Sidebar navigation" className="mt-2 space-y-1">
            {items.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={onCloseMobile}
                  className={linkClass}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
        <p className="truncate text-xs font-semibold text-slate-900">{user?.fullName}</p>
        <p className="mt-0.5 truncate text-[11px] text-slate-500">{user?.email}</p>
        <span className="mt-2 inline-block rounded bg-indigo-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-indigo-700">
          {user?.role}
        </span>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:block">
        <div className="sticky top-16 h-[calc(100vh-4rem)]">{navContent}</div>
      </aside>

      {isMobileOpen ? (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-50 flex w-72 max-w-[85vw] flex-col bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <span className="text-sm font-bold text-slate-900">Menu</span>
              <button
                type="button"
                aria-label="Close sidebar"
                onClick={onCloseMobile}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{navContent}</div>
          </aside>
        </div>
      ) : null}
    </>
  );
}
