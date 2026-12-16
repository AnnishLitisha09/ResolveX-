import { useCallback, useEffect, useState } from 'react';
import { Award, Check, RefreshCw, X } from 'lucide-react';
import { ConfirmDialog } from '../common/ConfirmDialog.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { assignWorkerToIncident } from '../../services/incidentService.js';
import { fetchWorkerRecommendations } from '../../services/intelligenceService.js';

export function WorkerRecommendationsPanel({ incidentId, onAssigned }) {
  const { showToast } = useToast();

  const [recommendations, setRecommendations] = useState([]);
  const [dismissedIds, setDismissedIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCandidate, setSelectedCandidate] = useState(null);
  const [isAssigning, setIsAssigning] = useState(false);

  const loadRecommendations = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetchWorkerRecommendations(incidentId);
      setRecommendations(response.data?.recommendations ?? []);
    } catch {
      setRecommendations([]);
    } finally {
      setLoading(false);
    }
  }, [incidentId]);

  useEffect(() => {
    loadRecommendations();
  }, [loadRecommendations]);

  const handleConfirmAssign = async () => {
    if (!selectedCandidate) return;
    setIsAssigning(true);
    try {
      await assignWorkerToIncident(incidentId, {
        workerId: selectedCandidate.worker._id,
        note: `Assigned via ranked recommendation (score ${selectedCandidate.totalScore}/100).`,
      });
      setSelectedCandidate(null);
      showToast({
        type: 'success',
        title: 'Worker assigned',
        message: `${selectedCandidate.worker.fullName} has been dispatched.`,
      });
      if (onAssigned) {
        await onAssigned();
      }
    } catch (err) {
      setSelectedCandidate(null);
      showToast({
        type: 'error',
        title: 'Assignment failed',
        message: err.message || 'Could not assign worker.',
      });
    } finally {
      setIsAssigning(false);
    }
  };

  const handleDismissRecommendation = (workerId) => {
    setDismissedIds((prev) => [...prev, workerId]);
    showToast({
      type: 'info',
      title: 'Recommendation dismissed',
      message: 'Worker removed from current recommendation list.',
    });
  };

  const visibleRecommendations = recommendations.filter(
    (item) => !dismissedIds.includes(item.worker._id)
  );

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="inline-flex items-center gap-2 text-base font-semibold text-slate-900">
            <Award className="h-4 w-4 text-indigo-600" />
            Recommended Field Workers
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Ranked by 40% skills, 30% workload, 20% distance, 10% availability. Admin confirmation
            required.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setDismissedIds([]);
            loadRecommendations();
          }}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Rank
        </button>
      </div>

      {loading ? (
        <p className="mt-4 text-xs text-slate-500">Evaluating eligible field workers...</p>
      ) : visibleRecommendations.length === 0 ? (
        <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-xs text-slate-600">
          No eligible active and available field workers to recommend.
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          {visibleRecommendations.map((rec, index) => (
            <div
              key={rec.worker._id}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-indigo-600">#{index + 1}</span>{' '}
                  <span className="font-semibold text-slate-900">{rec.worker.fullName}</span>
                  <p className="text-xs text-slate-500">{rec.worker.email}</p>
                </div>
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 font-mono text-xs font-bold text-indigo-700">
                  {rec.totalScore}/100
                </span>
              </div>

              <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11px] text-slate-600 sm:grid-cols-4">
                <span>Skills: {rec.factors.skillsMatch}</span>
                <span>Workload: {rec.factors.workloadSuitability}</span>
                <span>Distance: {rec.factors.distanceScore}</span>
                <span>Avail: {rec.factors.availability}</span>
              </div>

              <p className="mt-2 text-xs leading-relaxed text-slate-700">{rec.explanation}</p>

              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedCandidate(rec)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <Check className="h-3.5 w-3.5" />
                  Confirm Assignment
                </button>
                <button
                  type="button"
                  onClick={() => handleDismissRecommendation(rec.worker._id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <X className="h-3.5 w-3.5" />
                  Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(selectedCandidate)}
        title="Confirm Recommended Worker Assignment"
        description={
          selectedCandidate
            ? `Assign ${selectedCandidate.worker.fullName} (match score ${selectedCandidate.totalScore}/100) to this incident?`
            : ''
        }
        confirmLabel="Confirm Assignment"
        isLoading={isAssigning}
        onConfirm={handleConfirmAssign}
        onCancel={() => setSelectedCandidate(null)}
      />
    </section>
  );
}
