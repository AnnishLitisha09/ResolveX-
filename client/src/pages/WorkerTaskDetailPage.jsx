import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Clock,
  ExternalLink,
  ImagePlus,
  MapPin,
  Play,
  Trash2,
  XCircle,
} from 'lucide-react';
import { ConfirmDialog } from '../components/common/ConfirmDialog.jsx';
import {
  AssignmentStatusBadge,
  CategoryBadge,
  IncidentStatusBadge,
  PriorityBadge,
} from '../components/common/IncidentBadges.jsx';
import { IncidentDetailSkeleton } from '../components/common/Skeletons.jsx';
import { ReadOnlyIncidentMap } from '../components/map/IncidentMap.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import {
  acceptAssignment,
  fetchAssignmentById,
  rejectAssignment,
  updateAssignmentProgress,
} from '../services/assignmentService.js';
import {
  ASSIGNMENT_STATUS_LABELS,
  ASSIGNMENT_STATUSES,
} from '../utils/constants.js';
import { formatFileSize, formatTimestamp } from '../utils/formatters.js';

export function WorkerTaskDetailPage() {
  const { id } = useParams();
  const { showToast } = useToast();
  const { socket } = useSocket();

  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [notes, setNotes] = useState('');
  const [evidencePhase, setEvidencePhase] = useState('before');
  const [files, setFiles] = useState([]);
  const [rejectionReason, setRejectionReason] = useState('');
  const [showRejectBox, setShowRejectBox] = useState(false);

  const [confirmAction, setConfirmAction] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const loadAssignment = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetchAssignmentById(id);
      const data = response.data;
      setDetail(data);
      if (data?.assignment?.status === ASSIGNMENT_STATUSES.IN_PROGRESS) {
        setEvidencePhase('after');
      } else {
        setEvidencePhase('before');
      }
    } catch (err) {
      setError(err.message || 'Unable to load task details.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadAssignment();
  }, [loadAssignment]);

  useEffect(() => {
    const incidentId = detail?.assignment?.incidentId?._id;
    if (!socket || !incidentId) return undefined;

    socket.emit('incident:join', incidentId);
    const handleRefresh = () => loadAssignment();

    socket.on('incident:updated', handleRefresh);
    socket.on('dashboard:refresh', handleRefresh);

    return () => {
      socket.emit('incident:leave', incidentId);
      socket.off('incident:updated', handleRefresh);
      socket.off('dashboard:refresh', handleRefresh);
    };
  }, [socket, detail?.assignment?.incidentId?._id, loadAssignment]);

  const handleConfirmAction = async () => {
    if (!confirmAction) return;
    setIsProcessing(true);

    try {
      if (confirmAction.type === 'accept') {
        await acceptAssignment(id);
        showToast({
          type: 'success',
          title: 'Assignment accepted',
          message: 'You can now start on-site investigation and work.',
        });
      } else if (confirmAction.type === 'reject') {
        await rejectAssignment(id, rejectionReason.trim());
        showToast({
          type: 'info',
          title: 'Assignment rejected',
          message: 'Incident returned to review queue with your recorded reason.',
        });
        setShowRejectBox(false);
        setRejectionReason('');
      } else if (confirmAction.type === 'progress') {
        const formData = new FormData();
        formData.append('status', confirmAction.nextStatus);
        if (notes.trim()) {
          formData.append('notes', notes.trim());
        }
        formData.append('evidencePhase', evidencePhase);
        for (const file of files) {
          formData.append('images', file);
        }

        await updateAssignmentProgress(id, formData);
        setNotes('');
        setFiles([]);
        showToast({
          type: 'success',
          title: 'Task updated',
          message: `Task status updated to ${
            ASSIGNMENT_STATUS_LABELS[confirmAction.nextStatus] || confirmAction.nextStatus
          }.`,
        });
      }

      setConfirmAction(null);
      await loadAssignment();
    } catch (err) {
      setConfirmAction(null);
      showToast({
        type: 'error',
        title: 'Action failed',
        message: err.message || 'Could not update assignment.',
      });
    } finally {
      setIsProcessing(false);
    }
  };

  if (loading) {
    return <IncidentDetailSkeleton />;
  }

  if (error || !detail?.assignment) {
    return (
      <div className="space-y-4">
        <Link
          to="/worker"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Field Dashboard
        </Link>
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800"
        >
          {error || 'Task not found.'}
        </div>
      </div>
    );
  }

  const { assignment, activities = [] } = detail;
  const incident = assignment.incidentId || {};
  const hasCoords =
    typeof incident.location?.latitude === 'number' &&
    typeof incident.location?.longitude === 'number';
  const directionsUrl = hasCoords
    ? `https://www.google.com/maps/dir/?api=1&destination=${incident.location.latitude},${incident.location.longitude}`
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/worker"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Assigned Tasks
        </Link>
        <span className="font-mono text-xs text-slate-500">Task ID: {assignment._id}</span>
      </div>

      {/* Task Header */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              {incident.category ? <CategoryBadge category={incident.category} /> : null}
              {incident.priorityLevel ? (
                <PriorityBadge level={incident.priorityLevel} score={incident.priorityScore} />
              ) : null}
              {incident.status ? <IncidentStatusBadge status={incident.status} /> : null}
            </div>
            <h1 className="text-2xl font-bold text-slate-900">{incident.title}</h1>
          </div>
          <AssignmentStatusBadge status={assignment.status} />
        </div>

        <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-slate-700">
          {incident.description}
        </p>

        <div className="mt-5 grid gap-4 border-t border-slate-100 pt-4 text-xs text-slate-600 sm:grid-cols-3">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-slate-400" />
            <div>
              <p className="font-medium text-slate-500">SLA Deadline</p>
              <p className="text-slate-900">{formatTimestamp(incident.slaDeadline)}</p>
            </div>
          </div>
          <div>
            <p className="font-medium text-slate-500">Assigned At</p>
            <p className="text-slate-900">{formatTimestamp(assignment.assignedAt)}</p>
          </div>
          <div>
            <p className="font-medium text-slate-500">Dispatched By</p>
            <p className="text-slate-900">{assignment.assignedBy?.fullName || 'Department Admin'}</p>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Location & Directions */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Location &amp; Directions</h2>
                <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-slate-600">
                  <MapPin className="h-4 w-4 text-indigo-600" />
                  {incident.location?.address}
                </p>
              </div>
              {directionsUrl ? (
                <a
                  href={directionsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                >
                  Open Directions
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              ) : null}
            </div>
            <ReadOnlyIncidentMap
              latitude={incident.location?.latitude}
              longitude={incident.location?.longitude}
              address={incident.location?.address}
            />
          </section>

          {/* Before & After Evidence */}
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-base font-semibold text-slate-900">Field Evidence</h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Before Evidence ({assignment.beforeImages?.length || 0})
                </h3>
                {assignment.beforeImages?.length > 0 ? (
                  <div className="mt-2 grid gap-2">
                    {assignment.beforeImages.map((img) => (
                      <a
                        key={img.publicId}
                        href={img.url}
                        target="_blank"
                        rel="noreferrer"
                        className="overflow-hidden rounded-lg border border-slate-200"
                      >
                        <img src={img.url} alt="Before work" className="h-36 w-full object-cover" />
                      </a>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-slate-500">No before-work photos uploaded.</p>
                )}
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  After Evidence ({assignment.afterImages?.length || 0})
                </h3>
                {assignment.afterImages?.length > 0 ? (
                  <div className="mt-2 grid gap-2">
                    {assignment.afterImages.map((img) => (
                      <a
                        key={img.publicId}
                        href={img.url}
                        target="_blank"
                        rel="noreferrer"
                        className="overflow-hidden rounded-lg border border-emerald-200"
                      >
                        <img src={img.url} alt="After work" className="h-36 w-full object-cover" />
                      </a>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-slate-500">No completion photos uploaded yet.</p>
                )}
              </div>
            </div>
          </section>

          {/* Investigation Notes */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-base font-semibold text-slate-900">
              Investigation Notes ({assignment.investigationNotes?.length || 0})
            </h2>
            {assignment.investigationNotes?.length > 0 ? (
              <ul className="mt-3 space-y-2.5">
                {assignment.investigationNotes.map((entry) => (
                  <li
                    key={entry._id || entry.createdAt}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm"
                  >
                    <p className="text-slate-800">{entry.text}</p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {entry.authorId?.fullName || 'Field Team'} •{' '}
                      {formatTimestamp(entry.createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-slate-500">No investigation notes logged yet.</p>
            )}
          </section>
        </div>

        {/* Right Column: Workflow Controls & Timeline */}
        <div className="space-y-6">
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-base font-semibold text-slate-900">Task Workflow Controls</h2>

            {assignment.status === ASSIGNMENT_STATUSES.ASSIGNED ? (
              <div className="space-y-3">
                <p className="text-xs text-slate-600">
                  Accept this assignment to begin field work, or reject with a reason.
                </p>
                <button
                  type="button"
                  onClick={() => setConfirmAction({ type: 'accept' })}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  <Check className="h-4 w-4" />
                  Accept Assignment
                </button>
                <button
                  type="button"
                  onClick={() => setShowRejectBox((prev) => !prev)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-100"
                >
                  <XCircle className="h-4 w-4" />
                  Reject Assignment
                </button>

                {showRejectBox ? (
                  <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50/40 p-3">
                    <label htmlFor="reject-reason" className="block text-xs font-medium text-slate-700">
                      Rejection Reason
                    </label>
                    <textarea
                      id="reject-reason"
                      rows={2}
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      placeholder="Explain why you cannot take this assignment..."
                      className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                    />
                    <button
                      type="button"
                      disabled={rejectionReason.trim().length < 3}
                      onClick={() => setConfirmAction({ type: 'reject' })}
                      className="w-full rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                    >
                      Submit Rejection
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}

            {(assignment.status === ASSIGNMENT_STATUSES.ACCEPTED ||
              assignment.status === ASSIGNMENT_STATUSES.IN_PROGRESS) ? (
              <div className="space-y-3">
                <div>
                  <label htmlFor="task-notes" className="block text-xs font-medium text-slate-700">
                    Investigation / Resolution Notes
                  </label>
                  <textarea
                    id="task-notes"
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Record on-site findings or completion summary..."
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>

                <div>
                  <label htmlFor="evidence-phase" className="block text-xs font-medium text-slate-700">
                    Evidence Type
                  </label>
                  <select
                    id="evidence-phase"
                    value={evidencePhase}
                    onChange={(e) => setEvidencePhase(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    <option value="before">Before Work Evidence</option>
                    <option value="after">After Resolution Evidence</option>
                  </select>
                </div>

                <div>
                  <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-700 hover:border-indigo-400">
                    <ImagePlus className="h-4 w-4 text-indigo-600" />
                    <span>Attach Evidence Photos ({files.length} selected)</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      onChange={(e) => setFiles(Array.from(e.target.files || []))}
                      className="sr-only"
                    />
                  </label>
                  {files.length > 0 ? (
                    <ul className="mt-2 space-y-1 text-xs text-slate-600">
                      {files.map((file, idx) => (
                        <li key={idx} className="flex items-center justify-between">
                          <span className="truncate">
                            {file.name} ({formatFileSize(file.size)})
                          </span>
                          <button
                            type="button"
                            onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>

                {assignment.status === ASSIGNMENT_STATUSES.ACCEPTED ? (
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmAction({
                        type: 'progress',
                        nextStatus: ASSIGNMENT_STATUSES.IN_PROGRESS,
                      })
                    }
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-700"
                  >
                    <Play className="h-4 w-4" />
                    Start Work (In Progress)
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmAction({
                        type: 'progress',
                        nextStatus: ASSIGNMENT_STATUSES.COMPLETED,
                      })
                    }
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
                  >
                    <Check className="h-4 w-4" />
                    Mark Task Completed
                  </button>
                )}
              </div>
            ) : null}

            {assignment.status === ASSIGNMENT_STATUSES.COMPLETED ? (
              <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                Completed on {formatTimestamp(assignment.completedAt)}.
              </p>
            ) : null}

            {assignment.status === ASSIGNMENT_STATUSES.REJECTED ? (
              <p className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                Rejected: {assignment.rejectionReason}
              </p>
            ) : null}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-base font-semibold text-slate-900">Incident Activity</h2>
            <ol className="mt-3 space-y-3">
              {activities.map((activity) => (
                <li key={activity._id} className="border-l-2 border-indigo-200 pl-3 text-xs">
                  <p className="font-semibold text-slate-900">{activity.actionType}</p>
                  <p className="text-slate-700">{activity.note}</p>
                  <p className="text-[11px] text-slate-400">
                    {formatTimestamp(activity.createdAt)}
                  </p>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>

      <ConfirmDialog
        isOpen={Boolean(confirmAction)}
        title={
          confirmAction?.type === 'accept'
            ? 'Accept Assignment?'
            : confirmAction?.type === 'reject'
              ? 'Reject Assignment?'
              : 'Update Work Order Status?'
        }
        description={
          confirmAction?.type === 'accept'
            ? 'Confirm accepting this work order?'
            : confirmAction?.type === 'reject'
              ? `Reject this task with reason: "${rejectionReason.trim()}"?`
              : `Move task to ${
                  ASSIGNMENT_STATUS_LABELS[confirmAction?.nextStatus] || confirmAction?.nextStatus
                }?`
        }
        confirmLabel="Confirm"
        tone={confirmAction?.type === 'reject' ? 'danger' : 'primary'}
        isLoading={isProcessing}
        onConfirm={handleConfirmAction}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}
