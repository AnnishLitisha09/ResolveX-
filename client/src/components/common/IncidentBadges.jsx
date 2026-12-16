import { ASSIGNMENT_STATUS_LABELS, STATUS_LABELS } from '../../utils/constants.js';

const STATUS_BADGE_STYLES = {
  SUBMITTED: 'bg-sky-50 text-sky-700 border-sky-200',
  UNDER_REVIEW: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  ASSIGNED: 'bg-violet-50 text-violet-700 border-violet-200',
  IN_PROGRESS: 'bg-amber-50 text-amber-800 border-amber-200',
  RESOLVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
  CLOSED: 'bg-slate-100 text-slate-700 border-slate-300',
};

const PRIORITY_BADGE_STYLES = {
  LOW: 'bg-slate-100 text-slate-700 border-slate-200',
  MEDIUM: 'bg-amber-50 text-amber-700 border-amber-200',
  HIGH: 'bg-orange-50 text-orange-700 border-orange-200',
  CRITICAL: 'bg-rose-50 text-rose-700 border-rose-200',
};

export function IncidentStatusBadge({ status }) {
  const style = STATUS_BADGE_STYLES[status] || STATUS_BADGE_STYLES.SUBMITTED;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style}`}
    >
      {STATUS_LABELS[status] || status}
    </span>
  );
}

export function PriorityBadge({ level, score }) {
  const style = PRIORITY_BADGE_STYLES[level] || PRIORITY_BADGE_STYLES.MEDIUM;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style}`}
    >
      {level}
      {typeof score === 'number' ? <span className="opacity-75">({score})</span> : null}
    </span>
  );
}

export function CategoryBadge({ category }) {
  return (
    <span className="inline-flex items-center rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
      {category}
    </span>
  );
}

const ASSIGNMENT_BADGE_STYLES = {
  ASSIGNED: 'bg-sky-50 text-sky-700 border-sky-200',
  ACCEPTED: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  IN_PROGRESS: 'bg-amber-50 text-amber-800 border-amber-200',
  COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
};

export function AssignmentStatusBadge({ status }) {
  const style = ASSIGNMENT_BADGE_STYLES[status] || ASSIGNMENT_BADGE_STYLES.ASSIGNED;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style}`}
    >
      {ASSIGNMENT_STATUS_LABELS[status] || status}
    </span>
  );
}
