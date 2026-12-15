import { Outlet } from 'react-router-dom';
import { Navbar } from '../components/Navbar.jsx';
import { useApp } from '../context/AppContext.jsx';

export function AppLayout() {
  const { appName } = useApp();

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <Navbar />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-4 text-xs text-slate-500 sm:flex-row sm:px-6">
          <span>{appName} — Community Incident Intelligence &amp; Resolution Platform</span>
          <span>Foundation Phase • API &amp; Workspace Ready</span>
        </div>
      </footer>
    </div>
  );
}
