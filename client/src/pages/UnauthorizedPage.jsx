import { Link } from 'react-router-dom';
import { ShieldOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { getRoleHomePath } from '../utils/constants.js';

export function UnauthorizedPage() {
  const { user, isAuthenticated } = useAuth();
  const returnPath = isAuthenticated ? getRoleHomePath(user.role) : '/';

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
        <ShieldOff className="h-6 w-6" />
      </div>
      <h1 className="mt-4 text-2xl font-bold text-slate-900">Access Restricted</h1>
      <p className="mt-2 text-sm text-slate-600">
        Your account role ({user?.role ?? 'Guest'}) does not have permission to view this page.
      </p>
      <Link
        to={returnPath}
        className="mt-6 inline-flex items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700"
      >
        {isAuthenticated ? 'Go to My Workspace' : 'Back to Overview'}
      </Link>
    </div>
  );
}
