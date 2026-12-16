import { useEffect, useState } from 'react';
import { Calculator, SlidersHorizontal } from 'lucide-react';
import { PriorityBadge } from '../common/IncidentBadges.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { recalculateIncidentPriority } from '../../services/intelligenceService.js';
import { IMPACT_LEVEL_LIST, RISK_LEVEL_LIST } from '../../utils/constants.js';

const FACTOR_META = [
  { key: 'severity', label: 'Severity (35%)' },
  { key: 'affectedPopulation', label: 'Affected Population (25%)' },
  { key: 'urgency', label: 'Urgency / Risk (20%)' },
  { key: 'age', label: 'Incident Age (10%)' },
  { key: 'communitySupport', label: 'Community Support (10%)' },
];

export function PriorityBreakdownPanel({ incident, isAdmin = false, onRecalculated }) {
  const { showToast } = useToast();

  const [impactLevel, setImpactLevel] = useState(incident.impactLevel || 'MODERATE');
  const [affectedPopulation, setAffectedPopulation] = useState(incident.affectedPopulation ?? 10);
  const [reportedRisk, setReportedRisk] = useState(incident.reportedRisk || 'MODERATE');
  const [isRecalculating, setIsRecalculating] = useState(false);

  useEffect(() => {
    setImpactLevel(incident.impactLevel || 'MODERATE');
    setAffectedPopulation(incident.affectedPopulation ?? 10);
    setReportedRisk(incident.reportedRisk || 'MODERATE');
  }, [incident]);

  const factors = incident.priorityBreakdown?.factors || {};
  const explanation = incident.priorityBreakdown?.explanation;

  const handleRecalculate = async (event) => {
    event.preventDefault();
    setIsRecalculating(true);
    try {
      await recalculateIncidentPriority(incident._id, {
        impactLevel,
        affectedPopulation: Number(affectedPopulation) || 0,
        reportedRisk,
      });
      showToast({
        type: 'success',
        title: 'Priority recalculated',
        message: 'Weighted priority score and explanation updated.',
      });
      if (onRecalculated) {
        await onRecalculated();
      }
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Recalculation failed',
        message: err.message || 'Could not recalculate priority.',
      });
    } finally {
      setIsRecalculating(false);
    }
  };

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="inline-flex items-center gap-2 text-base font-semibold text-slate-900">
            <SlidersHorizontal className="h-4 w-4 text-indigo-600" />
            Explainable Priority Breakdown
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Deterministic weighted scoring (0–100) across five operational factors.
          </p>
        </div>
        <PriorityBadge level={incident.priorityLevel} score={incident.priorityScore} />
      </div>

      <div className="space-y-2.5">
        {FACTOR_META.map(({ key, label }) => {
          const val = factors[key] ?? 0;
          return (
            <div key={key} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="font-medium text-slate-700">{label}</span>
                <span className="font-mono font-semibold text-slate-900">{val}/100</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-indigo-600 transition-all"
                  style={{ width: `${Math.min(100, Math.max(0, val))}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {explanation ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-700">
          <span className="font-semibold text-slate-900">Reasoning: </span>
          {explanation}
        </div>
      ) : null}

      {isAdmin ? (
        <form onSubmit={handleRecalculate} className="space-y-3 border-t border-slate-100 pt-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Admin Priority Assessment
          </p>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="prio-impact" className="block text-xs font-medium text-slate-600">
                Impact
              </label>
              <select
                id="prio-impact"
                value={impactLevel}
                onChange={(e) => setImpactLevel(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                {IMPACT_LEVEL_LIST.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="prio-pop" className="block text-xs font-medium text-slate-600">
                Affected Pop.
              </label>
              <input
                id="prio-pop"
                type="number"
                min={0}
                value={affectedPopulation}
                onChange={(e) => setAffectedPopulation(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="prio-risk" className="block text-xs font-medium text-slate-600">
                Reported Risk
              </label>
              <select
                id="prio-risk"
                value={reportedRisk}
                onChange={(e) => setReportedRisk(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                {RISK_LEVEL_LIST.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={isRecalculating}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-60"
          >
            <Calculator className="h-3.5 w-3.5" />
            {isRecalculating ? 'Recalculating...' : 'Recalculate Priority'}
          </button>
        </form>
      ) : null}
    </section>
  );
}
