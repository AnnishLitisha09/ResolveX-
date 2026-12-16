export function IncidentCardSkeleton({ count = 3 }) {
  return (
    <div className="space-y-4" aria-label="Loading incidents">
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className="animate-pulse rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
        >
          <div className="flex items-center justify-between gap-4">
            <div className="h-5 w-1/3 rounded bg-slate-200" />
            <div className="h-6 w-24 rounded-full bg-slate-200" />
          </div>
          <div className="mt-3 h-4 w-2/3 rounded bg-slate-100" />
          <div className="mt-4 flex gap-3">
            <div className="h-4 w-28 rounded bg-slate-100" />
            <div className="h-4 w-36 rounded bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function IncidentTableSkeleton({ rows = 5 }) {
  return (
    <div className="animate-pulse divide-y divide-slate-200 bg-white" aria-label="Loading table">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="grid grid-cols-5 gap-4 px-6 py-4">
          <div className="col-span-2 h-4 rounded bg-slate-200" />
          <div className="h-4 rounded bg-slate-100" />
          <div className="h-4 rounded bg-slate-100" />
          <div className="h-4 rounded bg-slate-200" />
        </div>
      ))}
    </div>
  );
}

export function IncidentDetailSkeleton() {
  return (
    <div className="animate-pulse space-y-6" aria-label="Loading incident details">
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="h-7 w-1/2 rounded bg-slate-200" />
        <div className="mt-3 h-4 w-3/4 rounded bg-slate-100" />
        <div className="mt-2 h-4 w-2/3 rounded bg-slate-100" />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="h-64 rounded-2xl border border-slate-200 bg-white lg:col-span-2" />
        <div className="h-64 rounded-2xl border border-slate-200 bg-white" />
      </div>
    </div>
  );
}
