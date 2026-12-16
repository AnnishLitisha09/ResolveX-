import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GitMerge, Link2, RefreshCw, XCircle } from 'lucide-react';
import { ConfirmDialog } from '../common/ConfirmDialog.jsx';
import { IncidentStatusBadge } from '../common/IncidentBadges.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import {
  confirmLinkDuplicate,
  fetchDuplicateSuggestions,
  rejectDuplicateSuggestion,
} from '../../services/intelligenceService.js';

export function DuplicateSuggestionsPanel({
  incidentId,
  isAdmin = false,
  onLinked,
  hideWhenEmpty = false,
}) {
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [suggestions, setSuggestions] = useState([]);
  const [threshold, setThreshold] = useState(0.65);
  const [loading, setLoading] = useState(true);
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [isLinking, setIsLinking] = useState(false);

  const loadSuggestions = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetchDuplicateSuggestions(incidentId);
      setSuggestions(response.data?.suggestions ?? []);
      if (typeof response.data?.threshold === 'number') {
        setThreshold(response.data.threshold);
      }
    } catch {
      setSuggestions([]);
    } finally {
      setLoading(false);
    }
  }, [incidentId]);

  useEffect(() => {
    loadSuggestions();
  }, [loadSuggestions]);

  const handleConfirmLink = async () => {
    if (!confirmTarget) return;
    setIsLinking(true);
    try {
      await confirmLinkDuplicate(incidentId, confirmTarget.incidentId);
      const targetId = confirmTarget.incidentId;
      setConfirmTarget(null);
      showToast({
        type: 'success',
        title: 'Report linked to incident',
        message: 'Original citizen report was preserved and linked after confirmation.',
      });
      if (onLinked) {
        await onLinked(targetId);
      }
      navigate(isAdmin ? `/admin/incidents/${targetId}` : `/citizen/incidents/${targetId}`);
    } catch (err) {
      setConfirmTarget(null);
      showToast({
        type: 'error',
        title: 'Link failed',
        message: err.message || 'Could not link report to target incident.',
      });
    } finally {
      setIsLinking(false);
    }
  };

  const handleReject = async (suggestedIncidentId) => {
    try {
      await rejectDuplicateSuggestion(incidentId, suggestedIncidentId);
      setSuggestions((prev) => prev.filter((item) => item.incidentId !== suggestedIncidentId));
      showToast({
        type: 'info',
        title: 'Suggestion dismissed',
        message: 'This duplicate suggestion will no longer be shown for this incident.',
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Dismiss failed',
        message: err.message || 'Could not dismiss suggestion.',
      });
    }
  };

  if (hideWhenEmpty && !loading && suggestions.length === 0) {
    return null;
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="inline-flex items-center gap-2 text-base font-semibold text-slate-900">
            <GitMerge className="h-4 w-4 text-indigo-600" />
            Rule-Based Duplicate Suggestions
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Weighted score (40% text Jaccard, 30% Haversine proximity, 20% category, 10% time) ≥{' '}
            {Math.round(threshold * 100)}%.
          </p>
        </div>
        <button
          type="button"
          onClick={loadSuggestions}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Scan
        </button>
      </div>

      {loading ? (
        <p className="mt-4 text-xs text-slate-500">Scanning existing incidents for matches...</p>
      ) : suggestions.length === 0 ? (
        <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-xs text-slate-600">
          No similar incidents met the {Math.round(threshold * 100)}% similarity threshold.
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          {suggestions.map((item) => (
            <div
              key={item.incidentId}
              className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 text-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <Link
                    to={isAdmin ? `/admin/incidents/${item.incidentId}` : `/citizen/incidents/${item.incidentId}`}
                    className="font-semibold text-slate-900 hover:text-indigo-600"
                  >
                    {item.title}
                  </Link>
                  <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                    ID: {item.incidentId} • {item.category}
                    {typeof item.distanceMeters === 'number' ? ` • ${item.distanceMeters}m away` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                    {Math.round(item.similarityScore * 100)}% match
                  </span>
                  <IncidentStatusBadge status={item.status} />
                </div>
              </div>

              <p className="mt-2 text-xs leading-relaxed text-slate-700">{item.explanation}</p>

              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmTarget(item)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-700"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  Confirm Link Report
                </button>
                {isAdmin ? (
                  <button
                    type="button"
                    onClick={() => handleReject(item.incidentId)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Reject Suggestion
                  </button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(confirmTarget)}
        title="Confirm Linking Report to Existing Incident"
        description={
          confirmTarget
            ? `Link this report to "${confirmTarget.title}" (${Math.round(
                confirmTarget.similarityScore * 100
              )}% match)? The original citizen report record will be preserved under the target incident.`
            : ''
        }
        confirmLabel="Confirm Link"
        isLoading={isLinking}
        onConfirm={handleConfirmLink}
        onCancel={() => setConfirmTarget(null)}
      />
    </section>
  );
}
