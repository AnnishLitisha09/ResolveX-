import {
  ALLOWED_ASSIGNMENT_TRANSITIONS,
  ASSIGNMENT_STATUSES,
  INCIDENT_STATUSES,
} from '../config/incidentConstants.js';
import { ROLES } from '../config/roles.js';
import { Assignment } from '../models/Assignment.model.js';
import { Incident } from '../models/Incident.model.js';
import { IncidentActivity } from '../models/IncidentActivity.model.js';
import { Report } from '../models/Report.model.js';
import { User } from '../models/User.model.js';
import { emitIncidentEvent } from '../sockets/index.js';
import { ApiError } from '../utils/ApiError.js';
import { uploadIncidentEvidence } from './cloudinary.service.js';
import { createAndEmitNotification } from './notification.service.js';
import { markIncidentResponded, markIncidentSlaFinalStatus } from './sla.service.js';

export async function createAssignment({ incidentId, workerId, notes = '', adminUser }) {
  const [incident, worker] = await Promise.all([
    Incident.findById(incidentId),
    User.findById(workerId),
  ]);

  if (!incident) {
    throw new ApiError(404, 'Incident not found');
  }
  if (!worker || worker.role !== ROLES.FIELD_WORKER || !worker.isActive) {
    throw new ApiError(400, 'Selected user must be an active FIELD_WORKER');
  }
  if ([INCIDENT_STATUSES.CLOSED, INCIDENT_STATUSES.REJECTED].includes(incident.status)) {
    throw new ApiError(400, `Cannot assign a field worker to a ${incident.status} incident`);
  }

  // Prevent overwriting an already accepted or in-progress assignment by another worker
  const activeAccepted = await Assignment.findOne({
    incidentId: incident._id,
    status: { $in: [ASSIGNMENT_STATUSES.ACCEPTED, ASSIGNMENT_STATUSES.IN_PROGRESS] },
  });
  if (activeAccepted && !activeAccepted.workerId.equals(worker._id)) {
    throw new ApiError(
      409,
      'An active assignment is already accepted or in progress for this incident'
    );
  }

  // Supersede any pending unaccepted assignment
  await Assignment.updateMany(
    { incidentId: incident._id, status: ASSIGNMENT_STATUSES.ASSIGNED },
    {
      $set: {
        status: ASSIGNMENT_STATUSES.REJECTED,
        rejectionReason: 'Superseded by administrator reassignment',
      },
    }
  );

  const assignment = await Assignment.create({
    incidentId: incident._id,
    workerId: worker._id,
    assignedBy: adminUser._id,
    status: ASSIGNMENT_STATUSES.ASSIGNED,
    assignedAt: new Date(),
    notes: notes.trim(),
    ...(notes.trim()
      ? {
          investigationNotes: [
            {
              authorId: adminUser._id,
              text: `Dispatch note: ${notes.trim()}`,
              createdAt: new Date(),
            },
          ],
        }
      : {}),
  });

  const previousIncidentStatus = incident.status;
  incident.assignedWorkerId = worker._id;
  if (
    incident.status === INCIDENT_STATUSES.SUBMITTED ||
    incident.status === INCIDENT_STATUSES.UNDER_REVIEW
  ) {
    incident.status = INCIDENT_STATUSES.ASSIGNED;
  }
  await incident.save();
  await markIncidentResponded(incident._id);

  const activity = await IncidentActivity.create({
    incidentId: incident._id,
    actorId: adminUser._id,
    actorRole: adminUser.role,
    actionType: 'WORKER_ASSIGNED',
    fromStatus: previousIncidentStatus,
    toStatus: incident.status,
    note:
      notes.trim() || `Assigned field worker ${worker.fullName} (${worker.email}) to incident.`,
  });

  await Promise.all([
    assignment.populate('incidentId'),
    assignment.populate('workerId', 'fullName email phone skills isAvailable'),
    assignment.populate('assignedBy', 'fullName email role'),
    incident.populate('citizenId', 'fullName email phone role'),
    incident.populate('assignedWorkerId', 'fullName email phone skills isAvailable'),
    activity.populate('actorId', 'fullName email role'),
  ]);

  await createAndEmitNotification({
    recipientId: worker._id,
    type: 'ASSIGNMENT_CREATED',
    title: 'New Field Assignment',
    message: `You have been assigned to "${incident.title}" (${incident.priorityLevel}).`,
    relatedIncidentId: incident._id,
    relatedAssignmentId: assignment._id,
  });

  emitIncidentEvent('incident:assigned', {
    incident,
    activity,
    assignmentId: assignment._id,
    assignmentStatus: assignment.status,
  });

  return {
    assignment,
    incident,
    activity,
  };
}

export async function listWorkerAssignments({ workerId, query }) {
  const filter = { workerId };
  if (query.status) {
    filter.status = query.status;
  }

  const page = query.page || 1;
  const limit = query.limit || 20;
  const skip = (page - 1) * limit;

  const [assignments, total, statusCounts, totalOwned] = await Promise.all([
    Assignment.find(filter)
      .sort({ assignedAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate({
        path: 'incidentId',
        populate: { path: 'citizenId', select: 'fullName' },
      })
      .populate('assignedBy', 'fullName email'),
    Assignment.countDocuments(filter),
    Assignment.aggregate([
      { $match: { workerId } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Assignment.countDocuments({ workerId }),
  ]);

  const byStatus = {};
  for (const item of statusCounts) {
    byStatus[item._id] = item.count;
  }

  return {
    assignments,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
    counts: {
      total: totalOwned,
      byStatus,
    },
  };
}

export async function listAllAssignmentsForAdmin({ query }) {
  const filter = {};
  if (query.status) filter.status = query.status;
  if (query.workerId) filter.workerId = query.workerId;
  if (query.incidentId) filter.incidentId = query.incidentId;

  const page = query.page || 1;
  const limit = query.limit || 20;
  const skip = (page - 1) * limit;

  const [assignments, total] = await Promise.all([
    Assignment.find(filter)
      .sort({ assignedAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('incidentId', 'title category status priorityLevel priorityScore slaDeadline location')
      .populate('workerId', 'fullName email phone isAvailable')
      .populate('assignedBy', 'fullName email'),
    Assignment.countDocuments(filter),
  ]);

  return {
    assignments,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getAssignmentDetails({ assignmentId, requester }) {
  const assignment = await Assignment.findById(assignmentId)
    .populate({
      path: 'incidentId',
      populate: [
        { path: 'citizenId', select: 'fullName email phone' },
        { path: 'assignedWorkerId', select: 'fullName email phone skills' },
      ],
    })
    .populate('workerId', 'fullName email phone skills isAvailable')
    .populate('assignedBy', 'fullName email role')
    .populate('investigationNotes.authorId', 'fullName role');

  if (!assignment) {
    throw new ApiError(404, 'Assignment not found');
  }

  if (
    requester.role === ROLES.FIELD_WORKER &&
    !assignment.workerId?._id?.equals(requester._id)
  ) {
    throw new ApiError(403, 'You do not have permission to view this assignment');
  }

  const incidentId = assignment.incidentId?._id;
  const [reports, activities] = incidentId
    ? await Promise.all([
        Report.find({ incidentId })
          .sort({ createdAt: 1 })
          .populate('citizenId', 'fullName'),
        IncidentActivity.find({ incidentId })
          .sort({ createdAt: 1 })
          .populate('actorId', 'fullName role'),
      ])
    : [[], []];

  const allowedTransitions =
    requester.role === ROLES.FIELD_WORKER
      ? ALLOWED_ASSIGNMENT_TRANSITIONS[assignment.status] || []
      : [];

  return {
    assignment,
    reports,
    activities,
    allowedTransitions,
  };
}

export async function acceptAssignment({ assignmentId, workerUser }) {
  const assignment = await Assignment.findById(assignmentId);
  if (!assignment) {
    throw new ApiError(404, 'Assignment not found');
  }
  if (!assignment.workerId.equals(workerUser._id)) {
    throw new ApiError(403, 'You can only accept your own assignments');
  }
  if (assignment.status !== ASSIGNMENT_STATUSES.ASSIGNED) {
    throw new ApiError(
      400,
      `Cannot accept assignment in ${assignment.status} state. Only ASSIGNED tasks can be accepted.`
    );
  }

  assignment.status = ASSIGNMENT_STATUSES.ACCEPTED;
  assignment.acceptedAt = new Date();
  await assignment.save();

  const incident = await Incident.findById(assignment.incidentId);
  let activity = null;

  if (incident) {
    await markIncidentResponded(incident._id, assignment.acceptedAt);
    activity = await IncidentActivity.create({
      incidentId: incident._id,
      actorId: workerUser._id,
      actorRole: workerUser.role,
      actionType: 'STATUS_CHANGED',
      fromStatus: incident.status,
      toStatus: incident.status,
      note: `Field worker ${workerUser.fullName} accepted the assignment.`,
    });

    await createAndEmitNotification({
      recipientId: assignment.assignedBy,
      type: 'ASSIGNMENT_ACCEPTED',
      title: 'Assignment Accepted',
      message: `${workerUser.fullName} accepted work order for "${incident.title}".`,
      relatedIncidentId: incident._id,
      relatedAssignmentId: assignment._id,
    });

    emitIncidentEvent('incident:updated', {
      incident,
      activity,
      assignmentId: assignment._id,
      assignmentStatus: assignment.status,
    });
  }

  return {
    assignment,
    allowedTransitions: ALLOWED_ASSIGNMENT_TRANSITIONS[assignment.status],
  };
}

export async function rejectAssignment({ assignmentId, rejectionReason, workerUser }) {
  const assignment = await Assignment.findById(assignmentId);
  if (!assignment) {
    throw new ApiError(404, 'Assignment not found');
  }
  if (!assignment.workerId.equals(workerUser._id)) {
    throw new ApiError(403, 'You can only reject your own assignments');
  }
  if (assignment.status !== ASSIGNMENT_STATUSES.ASSIGNED) {
    throw new ApiError(
      400,
      `Cannot reject assignment in ${assignment.status} state. Rejection is only allowed before acceptance.`
    );
  }

  assignment.status = ASSIGNMENT_STATUSES.REJECTED;
  assignment.rejectionReason = rejectionReason.trim();
  await assignment.save();

  const incident = await Incident.findById(assignment.incidentId);
  let activity = null;

  if (incident) {
    const previousStatus = incident.status;
    incident.assignedWorkerId = null;
    if (incident.status === INCIDENT_STATUSES.ASSIGNED) {
      incident.status = INCIDENT_STATUSES.UNDER_REVIEW;
    }
    await incident.save();

    activity = await IncidentActivity.create({
      incidentId: incident._id,
      actorId: workerUser._id,
      actorRole: workerUser.role,
      actionType: 'STATUS_CHANGED',
      fromStatus: previousStatus,
      toStatus: incident.status,
      note: `Assignment rejected by ${workerUser.fullName}: ${assignment.rejectionReason}`,
    });

    await createAndEmitNotification({
      recipientId: assignment.assignedBy,
      type: 'ASSIGNMENT_REJECTED',
      title: 'Assignment Rejected',
      message: `${workerUser.fullName} rejected "${incident.title}": ${assignment.rejectionReason}`,
      relatedIncidentId: incident._id,
      relatedAssignmentId: assignment._id,
    });

    emitIncidentEvent('incident:updated', {
      incident,
      activity,
      assignmentId: assignment._id,
      assignmentStatus: assignment.status,
      extraWorkerId: workerUser._id,
    });
  }

  return {
    assignment,
    allowedTransitions: [],
  };
}

export async function updateAssignmentProgress({
  assignmentId,
  status: nextStatus,
  notes = '',
  evidencePhase = 'after',
  files = [],
  workerUser,
}) {
  const assignment = await Assignment.findById(assignmentId);
  if (!assignment) {
    throw new ApiError(404, 'Assignment not found');
  }
  if (!assignment.workerId.equals(workerUser._id)) {
    throw new ApiError(403, 'You can only update your own assignments');
  }

  const allowedNext = ALLOWED_ASSIGNMENT_TRANSITIONS[assignment.status] || [];
  if (nextStatus && nextStatus !== assignment.status && !allowedNext.includes(nextStatus)) {
    throw new ApiError(
      400,
      `Invalid assignment transition from ${assignment.status} to ${nextStatus}. Allowed: ${
        allowedNext.length ? allowedNext.join(', ') : 'none'
      }`
    );
  }

  const uploadedEvidence = await uploadIncidentEvidence(files);
  const targetStatus = nextStatus || assignment.status;
  const trimmedNotes = notes.trim();

  if (trimmedNotes) {
    assignment.notes = trimmedNotes;
    assignment.investigationNotes.push({
      authorId: workerUser._id,
      text: trimmedNotes,
      createdAt: new Date(),
    });
  }

  if (uploadedEvidence.length > 0) {
    if (evidencePhase === 'before') {
      assignment.beforeImages.push(...uploadedEvidence);
    } else {
      assignment.afterImages.push(...uploadedEvidence);
    }
  }

  assignment.status = targetStatus;
  if (targetStatus === ASSIGNMENT_STATUSES.COMPLETED) {
    assignment.completedAt = new Date();
  }
  await assignment.save();

  const incident = await Incident.findById(assignment.incidentId);
  if (incident) {
    const prevIncidentStatus = incident.status;
    if (targetStatus === ASSIGNMENT_STATUSES.IN_PROGRESS) {
      incident.status = INCIDENT_STATUSES.IN_PROGRESS;
    } else if (targetStatus === ASSIGNMENT_STATUSES.COMPLETED) {
      incident.status = INCIDENT_STATUSES.RESOLVED;
      incident.resolvedAt = new Date();
      if (trimmedNotes) {
        incident.resolutionNote = trimmedNotes;
      }
      if (assignment.afterImages.length > 0) {
        incident.resolutionImages = [...assignment.afterImages];
      }
    }
    await incident.save();
    if (targetStatus === ASSIGNMENT_STATUSES.COMPLETED) {
      await markIncidentSlaFinalStatus(incident._id, incident.status, incident.resolvedAt);
    }

    const activity = await IncidentActivity.create({
      incidentId: incident._id,
      actorId: workerUser._id,
      actorRole: workerUser.role,
      actionType:
        targetStatus === ASSIGNMENT_STATUSES.COMPLETED ? 'WORKER_RESOLVED' : 'STATUS_CHANGED',
      fromStatus: prevIncidentStatus,
      toStatus: incident.status,
      note:
        trimmedNotes ||
        (targetStatus === ASSIGNMENT_STATUSES.COMPLETED
          ? `Work order completed by ${workerUser.fullName}.`
          : `Work order updated to ${targetStatus}.`),
    });

    const notifType =
      targetStatus === ASSIGNMENT_STATUSES.COMPLETED ? 'ASSIGNMENT_COMPLETED' : 'INCIDENT_UPDATED';
    const notifTitle =
      targetStatus === ASSIGNMENT_STATUSES.COMPLETED
        ? 'Incident Resolved'
        : 'Work Order In Progress';
    const notifMessage =
      targetStatus === ASSIGNMENT_STATUSES.COMPLETED
        ? `"${incident.title}" has been completed by ${workerUser.fullName}.`
        : `${workerUser.fullName} started work on "${incident.title}".`;

    await Promise.all([
      createAndEmitNotification({
        recipientId: incident.citizenId,
        type: notifType,
        title: notifTitle,
        message: notifMessage,
        relatedIncidentId: incident._id,
        relatedAssignmentId: assignment._id,
      }),
      createAndEmitNotification({
        recipientId: assignment.assignedBy,
        type: notifType,
        title: notifTitle,
        message: notifMessage,
        relatedIncidentId: incident._id,
        relatedAssignmentId: assignment._id,
      }),
    ]);

    emitIncidentEvent('incident:updated', {
      incident,
      activity,
      assignmentId: assignment._id,
      assignmentStatus: assignment.status,
    });
  }

  return {
    assignment,
    allowedTransitions: ALLOWED_ASSIGNMENT_TRANSITIONS[assignment.status] || [],
  };
}
