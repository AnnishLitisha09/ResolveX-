import { Wrench } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export function WorkerPortalPage() {
  const { user } = useAuth();

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 font-mono text-xs font-semibold text-indigo-700">
              <Wrench className="h-3.5 w-3.5" />
              {user.role}
            </span>
            <h1 className="text-2xl font-bold text-slate-900">Field Worker Workspace</h1>
            <p className="text-sm text-slate-600">
              Signed in as <span className="font-semibold text-slate-900">{user.fullName}</span> (
              {user.email}).
            </p>
          </div>
          <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
            {user.isAvailable ? 'Available for Dispatch' : 'Unavailable'}
          </span>
        </div>

        <div className="mt-6 border-t border-slate-100 pt-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Assigned Skills
          </p>
          {user.skills?.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-2">
              {user.skills.map((skill) => (
                <span
                  key={skill}
                  className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700"
                >
                  {skill}
                </span>
              ))}
            </div>
          ) : (
            <p className="mt-1 text-sm text-slate-500">No skills listed yet.</p>
          )}
        </div>
      </section>
    </div>
  );
}
