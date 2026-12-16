import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, UserPlus, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { createFieldWorker, fetchUsers } from '../services/adminService.js';

export function AdminUsersPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [workerForm, setWorkerForm] = useState({
    fullName: '',
    email: '',
    password: '',
    phone: '',
    skillsText: '',
    isAvailable: true,
  });
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetchUsers();
      setUsers(response.data?.users ?? []);
    } catch (err) {
      setError(err.message || 'Failed to load user directory.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleCreateWorker = async (event) => {
    event.preventDefault();
    setFormError('');
    setIsSubmitting(true);

    const skills = workerForm.skillsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      await createFieldWorker({
        fullName: workerForm.fullName.trim(),
        email: workerForm.email.trim(),
        password: workerForm.password,
        phone: workerForm.phone.trim(),
        skills,
        isAvailable: workerForm.isAvailable,
      });

      showToast({
        type: 'success',
        title: 'Field worker created',
        message: `${workerForm.fullName.trim()} can now sign in and receive incident dispatches.`,
      });

      setWorkerForm({
        fullName: '',
        email: '',
        password: '',
        phone: '',
        skillsText: '',
        isAvailable: true,
      });
      setIsFormOpen(false);
      await loadUsers();
    } catch (err) {
      const detail = err.errors?.length ? err.errors.map((e) => e.message).join(' ') : err.message;
      setFormError(detail || 'Failed to provision field worker.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 font-mono text-xs font-semibold text-indigo-700">
            <Users className="h-3.5 w-3.5" />
            {user.role}
          </span>
          <h1 className="text-2xl font-bold text-slate-900">User Directory</h1>
          <p className="text-sm text-slate-600">
            Manage registered Citizen, Department Admin, and Field Worker accounts.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setIsFormOpen((prev) => !prev)}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
          >
            <UserPlus className="h-4 w-4" />
            {isFormOpen ? 'Close Form' : 'Add Field Worker'}
          </button>

          <button
            type="button"
            onClick={loadUsers}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </section>

      {isFormOpen ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="text-base font-semibold text-slate-900">Provision New Field Worker</h2>
          <p className="mt-1 text-xs text-slate-500">
            Create an active FIELD_WORKER account with skills for incident dispatch.
          </p>

          {formError ? (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
            >
              {formError}
            </div>
          ) : null}

          <form onSubmit={handleCreateWorker} className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="worker-name" className="block text-xs font-medium text-slate-700">
                Full Name
              </label>
              <input
                id="worker-name"
                type="text"
                required
                value={workerForm.fullName}
                onChange={(e) => setWorkerForm((prev) => ({ ...prev, fullName: e.target.value }))}
                placeholder="Sam Technician"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="worker-email" className="block text-xs font-medium text-slate-700">
                Email Address
              </label>
              <input
                id="worker-email"
                type="email"
                required
                value={workerForm.email}
                onChange={(e) => setWorkerForm((prev) => ({ ...prev, email: e.target.value }))}
                placeholder="sam.worker@resolvex.local"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="worker-password" className="block text-xs font-medium text-slate-700">
                Initial Password
              </label>
              <input
                id="worker-password"
                type="password"
                required
                value={workerForm.password}
                onChange={(e) => setWorkerForm((prev) => ({ ...prev, password: e.target.value }))}
                placeholder="Min 8 chars, upper, lower & number"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="worker-phone" className="block text-xs font-medium text-slate-700">
                Phone Number (optional)
              </label>
              <input
                id="worker-phone"
                type="tel"
                value={workerForm.phone}
                onChange={(e) => setWorkerForm((prev) => ({ ...prev, phone: e.target.value }))}
                placeholder="+1 555 019 8877"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="worker-skills" className="block text-xs font-medium text-slate-700">
                Skills (comma-separated)
              </label>
              <input
                id="worker-skills"
                type="text"
                value={workerForm.skillsText}
                onChange={(e) => setWorkerForm((prev) => ({ ...prev, skillsText: e.target.value }))}
                placeholder="electrical, road repair, drainage"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2 sm:col-span-2">
              <input
                id="worker-available"
                type="checkbox"
                checked={workerForm.isAvailable}
                onChange={(e) =>
                  setWorkerForm((prev) => ({ ...prev, isAvailable: e.target.checked }))
                }
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
              <label htmlFor="worker-available" className="text-sm text-slate-700">
                Mark worker as available for immediate dispatch
              </label>
            </div>

            <div className="flex justify-end gap-2 sm:col-span-2">
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {isSubmitting ? 'Creating...' : 'Create Field Worker'}
              </button>
            </div>
          </form>
        </section>
      ) : null}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Registered Accounts ({users.length})
          </h2>
        </div>

        {error ? (
          <div role="alert" className="p-6 text-sm text-rose-700">
            {error}
          </div>
        ) : loading ? (
          <div className="p-6 text-sm text-slate-500">Loading directory...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-6 py-3">Name</th>
                  <th className="px-6 py-3">Email</th>
                  <th className="px-6 py-3">Role</th>
                  <th className="px-6 py-3">Skills / Availability</th>
                  <th className="px-6 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {users.map((entry) => (
                  <tr key={entry._id || entry.email}>
                    <td className="px-6 py-3 font-medium text-slate-900">{entry.fullName}</td>
                    <td className="px-6 py-3 text-slate-600">{entry.email}</td>
                    <td className="px-6 py-3 font-mono text-xs text-slate-700">{entry.role}</td>
                    <td className="px-6 py-3 text-xs text-slate-600">
                      {entry.role === 'FIELD_WORKER' ? (
                        <div className="space-y-1">
                          <span>{entry.isAvailable ? 'Available' : 'Unavailable'}</span>
                          {entry.skills?.length ? (
                            <p className="text-[11px] text-slate-500">{entry.skills.join(', ')}</p>
                          ) : null}
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-6 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          entry.isActive
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {entry.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
