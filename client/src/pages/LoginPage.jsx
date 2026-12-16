import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, KeyRound, LogIn } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { getRoleHomePath } from '../utils/constants.js';

const DEV_DEMO_ACCOUNTS = [
  {
    roleLabel: 'Demo Admin',
    email: 'demo.admin@resolvex.local',
    password: 'AdminDemo123!',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100',
  },
  {
    roleLabel: 'Demo Citizen',
    email: 'citizen.one@resolvex.local',
    password: 'CitizenDemo123!',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100',
  },
  {
    roleLabel: 'Demo Worker',
    email: 'worker.water@resolvex.local',
    password: 'WorkerDemo123!',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100',
  },
];

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setErrorMessage('');
    setIsSubmitting(true);

    try {
      const authenticatedUser = await login({ email: email.trim(), password });
      const roleHome = getRoleHomePath(authenticatedUser.role);
      const requestedPath = location.state?.from?.pathname;
      const targetPath =
        requestedPath && requestedPath.startsWith(roleHome) ? requestedPath : roleHome;

      navigate(targetPath, { replace: true });
    } catch (error) {
      setErrorMessage(error.message || 'Invalid credentials.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const showDemoHelpers =
    import.meta.env.DEV || import.meta.env.VITE_SHOW_DEMO_CREDENTIALS === 'true';

  const handleApplyDemoAccount = (account) => {
    setErrorMessage('');
    setEmail(account.email);
    setPassword(account.password);
  };

  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm sm:p-8">
      <div className="mb-6 flex items-center gap-3.5">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
          <LogIn className="h-5 w-5" />
        </span>
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Sign in to ResolveX
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Access your Citizen, Department Admin, or Field Worker workspace
          </p>
        </div>
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
        >
          {errorMessage}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="login-email" className="block text-sm font-medium text-slate-700">
            Email Address
          </label>
          <input
            id="login-email"
            name="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="login-password" className="block text-sm font-medium text-slate-700">
            Password
          </label>
          <div className="relative mt-1.5">
            <input
              id="login-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
              className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-11 pl-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />
            <button
              type="button"
              aria-label={showPassword ? 'Hide entry' : 'Reveal entry'}
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-600"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="mt-2 w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? 'Signing in...' : 'Sign In'}
        </button>
      </form>

      {showDemoHelpers ? (
        <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/90 p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
            <KeyRound className="h-3.5 w-3.5 text-indigo-600" />
            Dev Demo Credentials (Quick Fill)
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            For local evaluation with <code className="font-mono">npm run seed:demo</code>:
          </p>
          <div className="mt-2.5 grid grid-cols-3 gap-2">
            {DEV_DEMO_ACCOUNTS.map((account) => (
              <button
                key={account.email}
                type="button"
                onClick={() => handleApplyDemoAccount(account)}
                className={`rounded-lg border px-2 py-1.5 text-xs font-semibold transition ${account.badgeClass}`}
              >
                {account.roleLabel}
              </button>
            ))}
          </div>
          <div className="mt-2.5 space-y-1 border-t border-slate-200/80 pt-2 font-mono text-[11px] text-slate-600">
            <p className="truncate">
              Admin: demo.admin@resolvex.local / AdminDemo123!
            </p>
            <p className="truncate">
              Citizen: citizen.one@resolvex.local / CitizenDemo123!
            </p>
            <p className="truncate">
              Worker: worker.water@resolvex.local / WorkerDemo123!
            </p>
          </div>
        </div>
      ) : null}

      <div className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-600">
        New citizen user?{' '}
        <Link to="/register" className="font-semibold text-indigo-600 hover:text-indigo-700">
          Create an account
        </Link>
      </div>
    </div>
  );
}
