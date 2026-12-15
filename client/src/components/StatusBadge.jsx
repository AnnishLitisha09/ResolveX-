const STATUS_STYLES = {
  ok: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  degraded: 'bg-amber-50 text-amber-700 border-amber-200',
  error: 'bg-rose-50 text-rose-700 border-rose-200',
  loading: 'bg-slate-100 text-slate-600 border-slate-200',
};

const DOT_STYLES = {
  ok: 'bg-emerald-500',
  degraded: 'bg-amber-500',
  error: 'bg-rose-500',
  loading: 'bg-slate-400 animate-pulse',
};

export function StatusBadge({ status = 'loading', label }) {
  const style = STATUS_STYLES[status] ?? STATUS_STYLES.loading;
  const dot = DOT_STYLES[status] ?? DOT_STYLES.loading;

  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${style}`}
    >
      <span className={`h-2 w-2 rounded-full ${dot}`} aria-hidden="true" />
      {label}
    </span>
  );
}
