export function RoleOverviewCard({ role }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <span className="inline-block rounded-md bg-slate-100 px-2.5 py-1 font-mono text-xs font-semibold text-slate-700">
        {role.key}
      </span>
      <h3 className="mt-3 text-base font-semibold text-slate-900">{role.label}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{role.summary}</p>
    </div>
  );
}
