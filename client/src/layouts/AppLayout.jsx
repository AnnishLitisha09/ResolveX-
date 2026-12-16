import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Navbar } from '../components/Navbar.jsx';
import { Sidebar } from '../components/Sidebar.jsx';
import { useApp } from '../context/AppContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export function AppLayout() {
  const { appName } = useApp();
  const { isAuthenticated } = useAuth();
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <Navbar onOpenSidebar={() => setIsMobileSidebarOpen(true)} />

      <div className="flex flex-1">
        {isAuthenticated ? (
          <Sidebar
            isMobileOpen={isMobileSidebarOpen}
            onCloseMobile={() => setIsMobileSidebarOpen(false)}
          />
        ) : null}

        <main
          className={`mx-auto w-full flex-1 px-4 py-6 sm:px-6 sm:py-8 ${
            isAuthenticated ? 'max-w-7xl' : 'max-w-6xl'
          }`}
        >
          <Outlet />
        </main>
      </div>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-4 text-xs text-slate-500 sm:flex-row sm:px-6">
          <span>{appName} — Intelligent Community Incident Intelligence &amp; Resolution Platform</span>
          <span>Explainable Triage • Real-Time Dispatch • UTC SLA Monitoring</span>
        </div>
      </footer>
    </div>
  );
}
