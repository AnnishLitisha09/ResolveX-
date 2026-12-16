import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  ImagePlus,
  MapPin,
  MessageSquarePlus,
  User,
  Wrench,
} from 'lucide-react';
import { ConfirmDialog } from '../components/common/ConfirmDialog.jsx';
import {
  CategoryBadge,
  IncidentStatusBadge,
  PriorityBadge,
} from '../components/common/IncidentBadges.jsx';
import { IncidentDetailSkeleton } from '../components/common/Skeletons.jsx';
import { DuplicateSuggestionsPanel } from '../components/intelligence/DuplicateSuggestionsPanel.jsx';
import { PriorityBreakdownPanel } from '../components/intelligence/PriorityBreakdownPanel.jsx';
import { WorkerRecommendationsPanel } from '../components/intelligence/WorkerRecommendationsPanel.jsx';
import { ReadOnlyIncidentMap } from '../components/map/IncidentMap.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { fetchUsers } from '../services/adminService.js';
import {
  addAdminNote,
  assignWorkerToIncident,
  fetchIncidentById,
  updateIncidentStatus,
  updateWorkerIncidentStatus,
} from '../services/incidentService.js';
import {
  INCIDENT_STATUSES,
  ROLES,
  STATUS_LABELS,
  WORKFLOW_PROGRESS_STEPS,
} from '../utils/constants.js';
import { formatTimestamp } from '../utils/formatters.js';

export function IncidentDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { showToast } = useToast();
  const { socket } = useSocket();

  const isAdmin = user?.role === ROLES.DEPARTMENT_ADMIN;
  const isWorker = user?.role === ROLES.FIELD_WORKER;
  const backPath = isAdmin ? '/admin' : isWorker ? '/worker' : '/citizen';

  const [detail, setDetail] = useState(null);
  const [workers, setWorkers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Admin status transition state
  const [selectedStatus, setSelectedStatus] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [isStatusConfirmOpen, setIsStatusConfirmOpen] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  // Admin worker assignment state
  const [selectedWorkerId, setSelectedWorkerId] = useState('');
  const [assignNote, setAssignNote] = useState('');
  const [isAssignConfirmOpen, setIsAssignConfirmOpen] = useState(false);
  const [isAssigningWorker, setIsAssigningWorker] = useState(false);

  // Admin note state
  const [adminNoteText, setAdminNoteText] = useState('');
  const [isAddingNote, setIsAddingNote] = useState(false);

  // Field worker status + proof upload state
  const [workerNextStatus, setWorkerNextStatus] = useState('');
  const [workerNote, setWorkerNote] = useState('');
  const [workerFiles, setWorkerFiles] = useState([]);
  const [isWorkerConfirmOpen, setIsWorkerConfirmOpen] = useState(false);
  const [isUpdatingWorker, setIsUpdatingWorker] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetchIncidentById(id);
      const data = response.data;
      setDetail(data);
      setSelectedStatus(data?.allowedTransitions?.[0] || '');
      setWorkerNextStatus(data?.allowedTransitions?.[0] || '');
      if (data?.incident?.assignedWorkerId?._id) {
        setSelectedWorkerId(data.incident.assignedWorkerId._id);
      }
    } catch (err) {
      setError(err.message || 'Unable to load incident details.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  useEffect(() => {
    if (!isAdmin) return;
    fetchUsers(ROLES.FIELD_WORKER)
      .then((res) => {
        const list = (res.data?.users ?? []).filter((w) => w.isActive);
        setWorkers(list);
      })
      .catch(() => {
        // Non-blocking if worker list fails
      });
  }, [isAdmin]);

  useEffect(() => {
    if (!socket || !id) return undefined;
    socket.emit('incident:join', id);

    const handleLiveUpdate = (payload) => {
      if (payload?.incident?._id === id || payload?.incidentId === id) {
        loadDetail();
      }
    };

    const handleReconnect = () => {
      socket.emit('incident:join', id);
      loadDetail();
    };

    socket.on('incident:updated', handleLiveUpdate);
    socket.on('incident:assigned', handleLiveUpdate);
    socket.on('incident:escalated', handleLiveUpdate);
    socket.on('incident:activity', handleLiveUpdate);
    socket.on('dashboard:refresh', handleLiveUpdate);
    socket.on('connect', handleReconnect);

    return () => {
      socket.emit('incident:leave', id);
      socket.off('incident:updated', handleLiveUpdate);
      socket.off('incident:assigned', handleLiveUpdate);
      socket.off('incident:escalated', handleLiveUpdate);
      socket.off('incident:activity', handleLiveUpdate);
      socket.off('dashboard:refresh', handleLiveUpdate);
      socket.off('connect', handleReconnect);
    };
  }, [socket, id, loadDetail]);

  const handleConfirmStatusChange = async () => {
    if (!selectedStatus) return;
    setIsUpdatingStatus(true);
    try {
      await updateIncidentStatus(id, {
        status: selectedStatus,
        note: statusNote.trim(),
      });
      setIsStatusConfirmOpen(false);
      setStatusNote('');
      showToast({
        type: 'success',
        title: 'Status updated',
        message: `Incident moved to ${STATUS_LABELS[selectedStatus] || selectedStatus}.`,
      });
      await loadDetail();
    } catch (err) {
      setIsStatusConfirmOpen(false);
      showToast({
        type: 'error',
        title: 'Status update failed',
        message: err.message || 'Could not update status.',
      });
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleConfirmAssignWorker = async () => {
    if (!selectedWorkerId) return;
    setIsAssigningWorker(true);
    try {
      await assignWorkerToIncident(id, {
        workerId: selectedWorkerId,
        note: assignNote.trim(),
      });
      setIsAssignConfirmOpen(false);
      setAssignNote('');
      showToast({
        type: 'success',
        title: 'Field worker assigned',
        message: 'Incident dispatched to the selected field worker.',
      });
      await loadDetail();
    } catch (err) {
      setIsAssignConfirmOpen(false);
      showToast({
        type: 'error',
        title: 'Assignment failed',
        message: err.message || 'Could not assign field worker.',
      });
    } finally {
      setIsAssigningWorker(false);
    }
  };

  const handleConfirmWorkerUpdate = async () => {
    if (!workerNextStatus) return;
    setIsUpdatingWorker(true);
    try {
      const formData = new FormData();
      formData.append('status', workerNextStatus);
      if (workerNote.trim()) {
        formData.append('note', workerNote.trim());
      }
      for (const file of workerFiles) {
        formData.append('images', file);
      }

      await updateWorkerIncidentStatus(id, formData);
      setIsWorkerConfirmOpen(false);
      setWorkerNote('');
      setWorkerFiles([]);
      showToast({
        type: 'success',
        title: 'Work order updated',
        message: `Status updated to ${STATUS_LABELS[workerNextStatus] || workerNextStatus}.`,
      });
      await loadDetail();
    } catch (err) {
      setIsWorkerConfirmOpen(false);
      showToast({
        type: 'error',
        title: 'Update failed',
        message: err.message || 'Could not update work order.',
      });
    } finally {
      setIsUpdatingWorker(false);
    }
  };

  const handleAddNote = async (event) => {
    event.preventDefault();
    if (adminNoteText.trim().length < 2) {
      showToast({
        type: 'error',
        title: 'Invalid note',
        message: 'Administrative note must be at least 2 characters.',
      });
      return;
    }

    setIsAddingNote(true);
    try {
      await addAdminNote(id, { note: adminNoteText.trim() });
      setAdminNoteText('');
      showToast({
        type: 'success',
        title: 'Note added',
        message: 'Administrative note recorded in incident history.',
      });
      await loadDetail();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Failed to add note',
        message: err.message || 'Could not save administrative note.',
      });
    } finally {
      setIsAddingNote(false);
    }
  };

  if (loading) {
    return <IncidentDetailSkeleton />;
  }

  if (error || !detail?.incident) {
    return (
      <div className="space-y-4">
        <Link
          to={backPath}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </Link>
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800"
        >
          {error || 'Incident not found.'}
        </div>
      </div>
    );
  }

  const { incident, reports = [], activities = [], allowedTransitions = [] } = detail;
  const currentStepIndex = WORKFLOW_PROGRESS_STEPS.indexOf(incident.status);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={backPath}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          {isAdmin
            ? 'Back to All Incidents'
            : isWorker
              ? 'Back to Work Orders'
              : 'Back to My Incidents'}
        </Link>
        <span className="font-mono text-xs text-slate-500">ID: {incident._id}</span>
      </div>

      {/* Header & Summary */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <CategoryBadge category={incident.category} />
              <PriorityBadge level={incident.priorityLevel} score={incident.priorityScore} />
            </div>
            <h1 className="text-2xl font-bold text-slate-900">{incident.title}</h1>
          </div>
          <IncidentStatusBadge status={incident.status} />
        </div>

        <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-slate-700">
          {incident.description}
        </p>

        <div className="mt-5 grid gap-4 border-t border-slate-100 pt-4 text-xs text-slate-600 sm:grid-cols-3">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-slate-400" />
            <div>
              <p className="font-medium text-slate-500">Reported On</p>
              <p className="text-slate-900">{formatTimestamp(incident.createdAt)}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-slate-400" />
            <div>
              <p className="font-medium text-slate-500">SLA Target</p>
              <p className="text-slate-900">{formatTimestamp(incident.slaDeadline)}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-slate-400" />
            <div>
              <p className="font-medium text-slate-500">Linked Citizen Reports</p>
              <p className="text-slate-900">{incident.reportCount}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Workflow Step Tracker */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-sm font-semibold text-slate-900">Resolution Progress</h2>
        {incident.status === INCIDENT_STATUSES.REJECTED ? (
          <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            This incident is currently marked as <strong>Rejected</strong>. See activity history for
            details.
          </p>
        ) : (
          <ol className="mt-4 grid gap-2 sm:grid-cols-6">
            {WORKFLOW_PROGRESS_STEPS.map((step, index) => {
              const completed = currentStepIndex >= index;
              const isCurrent = currentStepIndex === index;
              return (
                <li
                  key={step}
                  className={`rounded-xl border px-3 py-2.5 text-center text-xs font-medium ${
                    isCurrent
                      ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                      : completed
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 bg-slate-50 text-slate-500'
                  }`}
                >
                  {STATUS_LABELS[step]}
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Location & Map */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="mb-3 flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Incident Location</h2>
                <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-slate-600">
                  <MapPin className="h-4 w-4 text-indigo-600" />
                  {incident.location?.address}
                </p>
              </div>
              <span className="font-mono text-xs text-slate-500">
                {incident.location?.latitude?.toFixed(5)}, {incident.location?.longitude?.toFixed(5)}
              </span>
            </div>
            <ReadOnlyIncidentMap
              latitude={incident.location?.latitude}
              longitude={incident.location?.longitude}
              address={incident.location?.address}
            />
          </section>

          {/* Submitted Evidence */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-base font-semibold text-slate-900">
              Submitted Evidence ({incident.images?.length || 0})
            </h2>
            {incident.images?.length > 0 ? (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {incident.images.map((image) => (
                  <a
                    key={image.publicId || image.url}
                    href={image.url}
                    target="_blank"
                    rel="noreferrer"
                    className="group overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
                  >
                    <img
                      src={image.url}
                      alt={image.originalName || 'Incident evidence'}
                      className="h-48 w-full object-cover transition group-hover:scale-105"
                    />
                    <p className="truncate px-3 py-2 text-xs text-slate-600">
                      {image.originalName || 'Evidence photo'}
                    </p>
                  </a>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-sm text-slate-500">No photo evidence was attached.</p>
            )}
          </section>

          {/* Field Resolution Proof */}
          {incident.resolutionNote || incident.resolutionImages?.length > 0 ? (
            <section className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-6 shadow-xs">
              <div className="flex items-center gap-2 text-emerald-800">
                <CheckCircle2 className="h-5 w-5" />
                <h2 className="text-base font-semibold">Field Resolution Proof</h2>
              </div>
              {incident.resolutionNote ? (
                <p className="mt-2 text-sm text-slate-700">{incident.resolutionNote}</p>
              ) : null}
              {incident.resolutionImages?.length > 0 ? (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  {incident.resolutionImages.map((image) => (
                    <a
                      key={image.publicId || image.url}
                      href={image.url}
                      target="_blank"
                      rel="noreferrer"
                      className="overflow-hidden rounded-xl border border-emerald-200 bg-white"
                    >
                      <img
                        src={image.url}
                        alt={image.originalName || 'Resolution proof'}
                        className="h-44 w-full object-cover"
                      />
                    </a>
                  ))}
                </div>
              ) : null}
            </section>
          ) : null}

          {/* Preserved Citizen Reports */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-base font-semibold text-slate-900">
              Citizen Reports ({reports.length})
            </h2>
            <div className="mt-4 space-y-3">
              {reports.map((report) => (
                <div
                  key={report._id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      {report.citizenId?.fullName || 'Citizen'}
                    </span>
                    <span className="text-xs text-slate-500">
                      {formatTimestamp(report.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-slate-700">{report.description}</p>
                </div>
              ))}
            </div>
          </section>

          {isAdmin || user?.role === ROLES.CITIZEN ? (
            <DuplicateSuggestionsPanel
              incidentId={incident._id}
              isAdmin={isAdmin}
              hideWhenEmpty={!isAdmin}
              onLinked={loadDetail}
            />
          ) : null}

          {isAdmin &&
          ![INCIDENT_STATUSES.CLOSED, INCIDENT_STATUSES.REJECTED].includes(incident.status) ? (
            <WorkerRecommendationsPanel incidentId={incident._id} onAssigned={loadDetail} />
          ) : null}
        </div>

        {/* Right Column */}
        <div className="space-y-6">
          <PriorityBreakdownPanel
            incident={incident}
            isAdmin={isAdmin}
            onRecalculated={loadDetail}
          />
          {/* Reporter & Assigned Worker Info */}
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Reporter Information</h2>
              <div className="mt-3 flex items-start gap-3 text-sm">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                  <User className="h-4 w-4" />
                </span>
                <div>
                  <p className="font-semibold text-slate-900">
                    {incident.citizenId?.fullName || 'Citizen'}
                  </p>
                  <p className="text-xs text-slate-600">{incident.citizenId?.email}</p>
                  {incident.citizenId?.phone ? (
                    <p className="mt-0.5 text-xs text-slate-500">{incident.citizenId.phone}</p>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="border-t border-slate-100 pt-4">
              <h3 className="text-sm font-semibold text-slate-900">Assigned Field Worker</h3>
              {incident.assignedWorkerId ? (
                <div className="mt-2 flex items-start gap-3 text-sm">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-violet-50 text-violet-600">
                    <Wrench className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="font-semibold text-slate-900">
                      {incident.assignedWorkerId.fullName}
                    </p>
                    <p className="text-xs text-slate-600">{incident.assignedWorkerId.email}</p>
                  </div>
                </div>
              ) : (
                <p className="mt-1 text-xs text-slate-500">Not assigned yet.</p>
              )}
            </div>
          </section>

          {/* Field Worker Action Panel */}
          {isWorker && allowedTransitions.length > 0 ? (
            <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <h2 className="text-base font-semibold text-slate-900">Update Work Order</h2>
              <div>
                <label htmlFor="worker-next-status" className="block text-xs font-medium text-slate-600">
                  Next Status
                </label>
                <select
                  id="worker-next-status"
                  value={workerNextStatus}
                  onChange={(e) => setWorkerNextStatus(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                >
                  {allowedTransitions.map((status) => (
                    <option key={status} value={status}>
                      {STATUS_LABELS[status] || status}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="worker-note" className="block text-xs font-medium text-slate-600">
                  Field Notes
                </label>
                <textarea
                  id="worker-note"
                  rows={3}
                  value={workerNote}
                  onChange={(e) => setWorkerNote(e.target.value)}
                  placeholder="Describe repair work completed or on-site status..."
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              {workerNextStatus === INCIDENT_STATUSES.RESOLVED ? (
                <div>
                  <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-700 hover:border-indigo-400">
                    <ImagePlus className="h-4 w-4 text-indigo-600" />
                    <span>
                      {workerFiles.length > 0
                        ? `${workerFiles.length} proof image(s) attached`
                        : 'Attach Resolution Proof Photos (optional)'}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      onChange={(e) => setWorkerFiles(Array.from(e.target.files || []))}
                      className="sr-only"
                    />
                  </label>
                </div>
              ) : null}

              <button
                type="button"
                onClick={() => setIsWorkerConfirmOpen(true)}
                className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
              >
                Update Work Order Status
              </button>
            </section>
          ) : null}

          {/* Admin Workflow Controls */}
          {isAdmin ? (
            <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Assign Field Worker</h2>
                {workers.length > 0 ? (
                  <div className="mt-3 space-y-3">
                    <div>
                      <label htmlFor="assign-worker" className="block text-xs font-medium text-slate-600">
                        Select Worker
                      </label>
                      <select
                        id="assign-worker"
                        value={selectedWorkerId}
                        onChange={(e) => setSelectedWorkerId(e.target.value)}
                        className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                      >
                        <option value="">Choose a field worker...</option>
                        {workers.map((w) => (
                          <option key={w._id} value={w._id}>
                            {w.fullName} ({w.isAvailable ? 'Available' : 'Busy'})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="assign-note" className="block text-xs font-medium text-slate-600">
                        Dispatch Instructions (optional)
                      </label>
                      <input
                        id="assign-note"
                        type="text"
                        value={assignNote}
                        onChange={(e) => setAssignNote(e.target.value)}
                        placeholder="Priority repair instructions..."
                        className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={!selectedWorkerId}
                      onClick={() => setIsAssignConfirmOpen(true)}
                      className="w-full rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
                    >
                      Dispatch Field Worker
                    </button>
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-slate-500">
                    No active field workers found.{' '}
                    <Link to="/admin/users" className="font-semibold text-indigo-600 underline">
                      Create one in User Directory
                    </Link>
                    .
                  </p>
                )}
              </div>

              <div className="border-t border-slate-100 pt-4">
                <h2 className="text-base font-semibold text-slate-900">Update Workflow Status</h2>
                {allowedTransitions.length > 0 ? (
                  <div className="mt-3 space-y-3">
                    <div>
                      <label htmlFor="next-status" className="block text-xs font-medium text-slate-600">
                        Next Status
                      </label>
                      <select
                        id="next-status"
                        value={selectedStatus}
                        onChange={(event) => setSelectedStatus(event.target.value)}
                        className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                      >
                        {allowedTransitions.map((status) => (
                          <option key={status} value={status}>
                            {STATUS_LABELS[status] || status}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="status-note" className="block text-xs font-medium text-slate-600">
                        Transition Note (optional)
                      </label>
                      <textarea
                        id="status-note"
                        rows={2}
                        value={statusNote}
                        onChange={(event) => setStatusNote(event.target.value)}
                        placeholder="Reason or instructions for this status update..."
                        className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsStatusConfirmOpen(true)}
                      className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
                    >
                      Change Status
                    </button>
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-slate-500">
                    This incident is in a terminal state ({STATUS_LABELS[incident.status]}).
                  </p>
                )}
              </div>

              <form onSubmit={handleAddNote} className="space-y-3 border-t border-slate-100 pt-4">
                <label htmlFor="admin-note-input" className="block text-sm font-semibold text-slate-900">
                  Add Administrative Note
                </label>
                <textarea
                  id="admin-note-input"
                  rows={3}
                  required
                  value={adminNoteText}
                  onChange={(event) => setAdminNoteText(event.target.value)}
                  placeholder="Log triage notes, inspection findings, or follow-up details..."
                  className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={isAddingNote}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                >
                  <MessageSquarePlus className="h-4 w-4" />
                  {isAddingNote ? 'Saving Note...' : 'Save Administrative Note'}
                </button>
              </form>
            </section>
          ) : null}

          {/* Activity History */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-base font-semibold text-slate-900">Activity History</h2>
            <ol className="mt-4 space-y-4">
              {activities.map((activity) => (
                <li
                  key={activity._id}
                  className="relative border-l-2 border-indigo-200 pl-4 text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="font-semibold text-slate-900">
                      {activity.actionType === 'STATUS_CHANGED'
                        ? `Status → ${STATUS_LABELS[activity.toStatus] || activity.toStatus}`
                        : activity.actionType === 'WORKER_ASSIGNED'
                          ? 'Worker Assigned'
                          : activity.actionType === 'WORKER_RESOLVED'
                            ? 'Resolved by Field Worker'
                            : activity.actionType === 'ADMIN_NOTE'
                              ? 'Administrative Note'
                              : 'Report Submitted'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-700">{activity.note}</p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {activity.actorId?.fullName || activity.actorRole} •{' '}
                    {formatTimestamp(activity.createdAt)}
                  </p>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>

      <ConfirmDialog
        isOpen={isStatusConfirmOpen}
        title="Confirm Status Transition"
        description={`Change incident status from ${STATUS_LABELS[incident.status]} to ${
          STATUS_LABELS[selectedStatus] || selectedStatus
        }?`}
        confirmLabel="Confirm Update"
        tone={selectedStatus === INCIDENT_STATUSES.REJECTED ? 'danger' : 'primary'}
        isLoading={isUpdatingStatus}
        onConfirm={handleConfirmStatusChange}
        onCancel={() => setIsStatusConfirmOpen(false)}
      />

      <ConfirmDialog
        isOpen={isAssignConfirmOpen}
        title="Confirm Worker Dispatch"
        description="Assign this incident to the selected field worker and notify them?"
        confirmLabel="Confirm Dispatch"
        isLoading={isAssigningWorker}
        onConfirm={handleConfirmAssignWorker}
        onCancel={() => setIsAssignConfirmOpen(false)}
      />

      <ConfirmDialog
        isOpen={isWorkerConfirmOpen}
        title="Confirm Work Order Update"
        description={`Update work order status to ${
          STATUS_LABELS[workerNextStatus] || workerNextStatus
        }?`}
        confirmLabel="Confirm Update"
        isLoading={isUpdatingWorker}
        onConfirm={handleConfirmWorkerUpdate}
        onCancel={() => setIsWorkerConfirmOpen(false)}
      />
    </div>
  );
}
