import {
  ALLOWED_STATUS_TRANSITIONS,
  INCIDENT_STATUSES,
  OPEN_INCIDENT_STATUSES,
  WORKER_ALLOWED_STATUS_TRANSITIONS,
} from '../config/incidentConstants.js';
import { ROLES } from '../config/roles.js';
import { Incident } from '../models/Incident.model.js';
import { IncidentActivity } from '../models/IncidentActivity.model.js';
import { Report } from '../models/Report.model.js';
import { User } from '../models/User.model.js';
import { emitIncidentEvent } from '../sockets/index.js';
import { ApiError } from '../utils/ApiError.js';
import { uploadIncidentEvidence } from './cloudinary.service.js';
import { findDuplicateSuggestionsForIncident } from './intelligence/duplicateDetection.service.js';
import { evaluateIncidentPriority } from './intelligence/priorityScoring.service.js';

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildSearchAndFilterQuery({ search, category, status, priority, startDate, endDate }) {
  const filter = {};

  if (category) {
    filter.category = category;
  }
  if (status) {
    filter.status = status;
  }
  if (priority) {
    filter.priorityLevel = priority;
  }

  if (startDate || endDate) {
    filter.createdAt = {};
    if (startDate) {
      filter.createdAt.$gte = new Date(startDate);
    }
    if (endDate) {
      const end = new Date(endDate);
      if (/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
        end.setUTCHours(23, 59, 59, 999);
      }
      filter.createdAt.$lte = end;
    }
  }

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ title: regex }, { description: regex }, { 'location.address': regex }];
  }

  return filter;
}

async function aggregateIncidentCounts(baseMatch = {}) {
  const [statusCounts, priorityCounts, total] = await Promise.all([
    Incident.aggregate([{ $match: baseMatch }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    Incident.aggregate([
      { $match: baseMatch },
      { $group: { _id: '$priorityLevel', count: { $sum: 1 } } },
    ]),
    Incident.countDocuments(baseMatch),
  ]);

  const byStatus = {};
  for (const item of statusCounts) {
    byStatus[item._id] = item.count;
  }

  const byPriority = {};
  for (const item of priorityCounts) {
    byPriority[item._id] = item.count;
  }

  return { total, byStatus, byPriority };
}

export async function createIncidentWithReport({ citizenId, payload, files }) {
  const uploadedImages = await uploadIncidentEvidence(files);

  const location = {
    address: payload.address,
    latitude: payload.latitude,
    longitude: payload.longitude,
  };

  const impactLevel = payload.impactLevel || 'MODERATE';
  const affectedPopulation = payload.affectedPopulation ?? 10;
  const reportedRisk = payload.reportedRisk || 'MODERATE';

  const priorityEvaluation = evaluateIncidentPriority({
    category: payload.category,
    impactLevel,
    affectedPopulation,
    reportedRisk,
    createdAt: new Date(),
    status: INCIDENT_STATUSES.SUBMITTED,
    reportCount: 1,
  });

  const incident = await Incident.create({
    title: payload.title,
    description: payload.description,
    category: payload.category,
    location,
    images: uploadedImages,
    citizenId,
    impactLevel,
    affectedPopulation,
    reportedRisk,
    priorityScore: priorityEvaluation.priorityScore,
    priorityLevel: priorityEvaluation.priorityLevel,
    priorityBreakdown: priorityEvaluation.priorityBreakdown,
    status: INCIDENT_STATUSES.SUBMITTED,
    reportCount: 1,
    slaDeadline: priorityEvaluation.slaDeadline,
  });

  try {
    const [report, activity, duplicateCheck] = await Promise.all([
      Report.create({
        incidentId: incident._id,
        citizenId,
        title: payload.title,
        description: payload.description,
        category: payload.category,
        location,
        images: uploadedImages,
      }),
      IncidentActivity.create({
        incidentId: incident._id,
        actorId: citizenId,
        actorRole: ROLES.CITIZEN,
        actionType: 'REPORT_SUBMITTED',
        fromStatus: null,
        toStatus: INCIDENT_STATUSES.SUBMITTED,
        note: 'Initial citizen report submitted.',
      }),
      findDuplicateSuggestionsForIncident(incident._id),
    ]);

    emitIncidentEvent('incident:created', {
      incident,
      activity,
      report,
    });

    return {
      incident,
      report,
      activity,
      duplicateSuggestions: duplicateCheck.suggestions,
    };
  } catch (error) {
    await Promise.allSettled([
      Incident.deleteOne({ _id: incident._id }),
      Report.deleteMany({ incidentId: incident._id }),
      IncidentActivity.deleteMany({ incidentId: incident._id }),
    ]);
    throw error;
  }
}

export async function listCitizenIncidents({ citizenId, query }) {
  const reportedIncidentIds = await Report.distinct('incidentId', { citizenId });

  const ownershipFilter = {
    $or: [{ citizenId }, { _id: { $in: reportedIncidentIds } }],
  };

  const queryFilter = buildSearchAndFilterQuery(query);
  const combinedFilter = Object.keys(queryFilter).length
    ? { $and: [ownershipFilter, queryFilter] }
    : ownershipFilter;

  const skip = (query.page - 1) * query.limit;

  const [incidents, filteredTotal, counts] = await Promise.all([
    Incident.find(combinedFilter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .populate('assignedWorkerId', 'fullName email phone'),
    Incident.countDocuments(combinedFilter),
    aggregateIncidentCounts(ownershipFilter),
  ]);

  return {
    incidents,
    pagination: {
      page: query.page,
      limit: query.limit,
      total: filteredTotal,
      totalPages: Math.max(1, Math.ceil(filteredTotal / query.limit)),
    },
    counts,
  };
}

export async function listWorkerIncidents({ workerId, query }) {
  const ownershipFilter = { assignedWorkerId: workerId };
  const queryFilter = buildSearchAndFilterQuery(query);
  const combinedFilter = Object.keys(queryFilter).length
    ? { $and: [ownershipFilter, queryFilter] }
    : ownershipFilter;

  const skip = (query.page - 1) * query.limit;

  const [incidents, filteredTotal, counts] = await Promise.all([
    Incident.find(combinedFilter)
      .sort({ priorityScore: -1, createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .populate('citizenId', 'fullName email phone'),
    Incident.countDocuments(combinedFilter),
    aggregateIncidentCounts(ownershipFilter),
  ]);

  return {
    incidents,
    pagination: {
      page: query.page,
      limit: query.limit,
      total: filteredTotal,
      totalPages: Math.max(1, Math.ceil(filteredTotal / query.limit)),
    },
    counts,
  };
}

export async function listAllIncidentsForAdmin({ query }) {
  const filter = buildSearchAndFilterQuery(query);
  const skip = (query.page - 1) * query.limit;

  const [incidents, filteredTotal, counts] = await Promise.all([
    Incident.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .populate('citizenId', 'fullName email phone')
      .populate('assignedWorkerId', 'fullName email phone skills isAvailable'),
    Incident.countDocuments(filter),
    aggregateIncidentCounts({}),
  ]);

  return {
    incidents,
    pagination: {
      page: query.page,
      limit: query.limit,
      total: filteredTotal,
      totalPages: Math.max(1, Math.ceil(filteredTotal / query.limit)),
    },
    counts,
  };
}

export async function getIncidentDetails({ incidentId, requester }) {
  const incident = await Incident.findById(incidentId)
    .populate('citizenId', 'fullName email phone role')
    .populate('assignedWorkerId', 'fullName email phone skills isAvailable');

  if (!incident) {
    throw new ApiError(404, 'Incident not found');
  }

  const [reports, activities] = await Promise.all([
    Report.find({ incidentId: incident._id })
      .sort({ createdAt: 1 })
      .populate('citizenId', 'fullName email phone'),
    IncidentActivity.find({ incidentId: incident._id })
      .sort({ createdAt: 1 })
      .populate('actorId', 'fullName email role'),
  ]);

  if (requester.role === ROLES.CITIZEN) {
    const isPrimaryCitizen = incident.citizenId?._id?.equals(requester._id);
    const hasLinkedReport = reports.some((report) => report.citizenId?._id?.equals(requester._id));

    if (!isPrimaryCitizen && !hasLinkedReport) {
      throw new ApiError(403, 'You do not have permission to view this incident');
    }
  } else if (requester.role === ROLES.FIELD_WORKER) {
    const isAssignedWorker = incident.assignedWorkerId?._id?.equals(requester._id);
    if (!isAssignedWorker) {
      throw new ApiError(403, 'You are not assigned to this incident');
    }
  }

  let allowedTransitions = [];
  if (requester.role === ROLES.DEPARTMENT_ADMIN) {
    allowedTransitions = ALLOWED_STATUS_TRANSITIONS[incident.status] || [];
  } else if (requester.role === ROLES.FIELD_WORKER) {
    allowedTransitions = WORKER_ALLOWED_STATUS_TRANSITIONS[incident.status] || [];
  }

  return {
    incident,
    reports,
    activities,
    allowedTransitions,
  };
}

export async function updateIncidentStatus({ incidentId, status: nextStatus, note = '', adminUser }) {
  const incident = await Incident.findById(incidentId);
  if (!incident) {
    throw new ApiError(404, 'Incident not found');
  }

  const allowedNext = ALLOWED_STATUS_TRANSITIONS[incident.status] || [];
  if (!allowedNext.includes(nextStatus)) {
    throw new ApiError(
      400,
      `Invalid status transition from ${incident.status} to ${nextStatus}. Allowed: ${
        allowedNext.length ? allowedNext.join(', ') : 'none'
      }`
    );
  }

  const previousStatus = incident.status;
  incident.status = nextStatus;
  if (nextStatus === INCIDENT_STATUSES.RESOLVED && !incident.resolvedAt) {
    incident.resolvedAt = new Date();
  }

  const updatedPriority = evaluateIncidentPriority({
    category: incident.category,
    impactLevel: incident.impactLevel,
    affectedPopulation: incident.affectedPopulation,
    reportedRisk: incident.reportedRisk,
    createdAt: incident.createdAt,
    status: incident.status,
    reportCount: incident.reportCount,
  });
  incident.priorityScore = updatedPriority.priorityScore;
  incident.priorityLevel = updatedPriority.priorityLevel;
  incident.priorityBreakdown = updatedPriority.priorityBreakdown;

  await incident.save();

  const activity = await IncidentActivity.create({
    incidentId: incident._id,
    actorId: adminUser._id,
    actorRole: adminUser.role,
    actionType: 'STATUS_CHANGED',
    fromStatus: previousStatus,
    toStatus: nextStatus,
    note: note.trim() || `Status changed from ${previousStatus} to ${nextStatus}.`,
  });

  await activity.populate('actorId', 'fullName email role');
  await incident.populate('citizenId', 'fullName email phone role');
  await incident.populate('assignedWorkerId', 'fullName email phone skills isAvailable');

  emitIncidentEvent('incident:updated', { incident, activity });

  return {
    incident,
    activity,
    allowedTransitions: ALLOWED_STATUS_TRANSITIONS[incident.status] || [],
  };
}

export async function assignWorkerToIncident({ incidentId, workerId, note = '', adminUser }) {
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
  if (
    [INCIDENT_STATUSES.CLOSED, INCIDENT_STATUSES.REJECTED].includes(incident.status)
  ) {
    throw new ApiError(400, `Cannot assign a field worker to a ${incident.status} incident`);
  }

  const previousStatus = incident.status;
  incident.assignedWorkerId = worker._id;

  if (
    incident.status === INCIDENT_STATUSES.SUBMITTED ||
    incident.status === INCIDENT_STATUSES.UNDER_REVIEW
  ) {
    incident.status = INCIDENT_STATUSES.ASSIGNED;
  }

  await incident.save();

  const activity = await IncidentActivity.create({
    incidentId: incident._id,
    actorId: adminUser._id,
    actorRole: adminUser.role,
    actionType: 'WORKER_ASSIGNED',
    fromStatus: previousStatus,
    toStatus: incident.status,
    note:
      note.trim() || `Assigned field worker ${worker.fullName} (${worker.email}) to incident.`,
  });

  await activity.populate('actorId', 'fullName email role');
  await incident.populate('citizenId', 'fullName email phone role');
  await incident.populate('assignedWorkerId', 'fullName email phone skills isAvailable');

  emitIncidentEvent('incident:assigned', { incident, activity });

  return {
    incident,
    activity,
    allowedTransitions: ALLOWED_STATUS_TRANSITIONS[incident.status] || [],
  };
}

export async function updateWorkerIncidentStatus({
  incidentId,
  status: nextStatus,
  note = '',
  files = [],
  workerUser,
}) {
  const incident = await Incident.findById(incidentId);
  if (!incident) {
    throw new ApiError(404, 'Incident not found');
  }

  if (!incident.assignedWorkerId || !incident.assignedWorkerId.equals(workerUser._id)) {
    throw new ApiError(403, 'You are not assigned to this incident');
  }

  const allowedNext = WORKER_ALLOWED_STATUS_TRANSITIONS[incident.status] || [];
  if (!allowedNext.includes(nextStatus)) {
    throw new ApiError(
      400,
      `Field workers cannot transition status from ${incident.status} to ${nextStatus}. Allowed: ${
        allowedNext.length ? allowedNext.join(', ') : 'none'
      }`
    );
  }

  const uploadedProof = await uploadIncidentEvidence(files);

  const previousStatus = incident.status;
  incident.status = nextStatus;

  if (nextStatus === INCIDENT_STATUSES.RESOLVED) {
    incident.resolvedAt = new Date();
    if (note.trim()) {
      incident.resolutionNote = note.trim();
    }
    if (uploadedProof.length > 0) {
      incident.resolutionImages.push(...uploadedProof);
    }
  }

  await incident.save();

  const actionType =
    nextStatus === INCIDENT_STATUSES.RESOLVED ? 'WORKER_RESOLVED' : 'STATUS_CHANGED';

  const activity = await IncidentActivity.create({
    incidentId: incident._id,
    actorId: workerUser._id,
    actorRole: workerUser.role,
    actionType,
    fromStatus: previousStatus,
    toStatus: nextStatus,
    note:
      note.trim() ||
      (nextStatus === INCIDENT_STATUSES.RESOLVED
        ? 'Field worker marked incident as resolved.'
        : 'Field worker started on-site resolution.'),
  });

  await activity.populate('actorId', 'fullName email role');
  await incident.populate('citizenId', 'fullName email phone role');
  await incident.populate('assignedWorkerId', 'fullName email phone skills isAvailable');

  emitIncidentEvent('incident:updated', { incident, activity });

  return {
    incident,
    activity,
    allowedTransitions: WORKER_ALLOWED_STATUS_TRANSITIONS[incident.status] || [],
  };
}

export async function addAdministrativeNote({ incidentId, note, adminUser }) {
  const incident = await Incident.findById(incidentId);
  if (!incident) {
    throw new ApiError(404, 'Incident not found');
  }

  const activity = await IncidentActivity.create({
    incidentId: incident._id,
    actorId: adminUser._id,
    actorRole: adminUser.role,
    actionType: 'ADMIN_NOTE',
    fromStatus: incident.status,
    toStatus: incident.status,
    note: note.trim(),
  });

  await activity.populate('actorId', 'fullName email role');
  emitIncidentEvent('incident:activity', { incident, activity });

  return { activity };
}

export async function getIncidentAnalytics() {
  const now = new Date();
  const fourteenDaysAgo = new Date(now);
  fourteenDaysAgo.setUTCDate(fourteenDaysAgo.getUTCDate() - 13);
  fourteenDaysAgo.setUTCHours(0, 0, 0, 0);

  const [summaryAgg, byCategoryAgg, byStatusAgg, byPriorityAgg, dailyAgg] = await Promise.all([
    Incident.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          totalReports: { $sum: '$reportCount' },
          avgPriorityScore: { $avg: '$priorityScore' },
          openCount: {
            $sum: {
              $cond: [{ $in: ['$status', OPEN_INCIDENT_STATUSES] }, 1, 0],
            },
          },
          resolvedCount: {
            $sum: {
              $cond: [
                { $in: ['$status', [INCIDENT_STATUSES.RESOLVED, INCIDENT_STATUSES.CLOSED]] },
                1,
                0,
              ],
            },
          },
          overdueCount: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $in: ['$status', OPEN_INCIDENT_STATUSES] },
                    { $lt: ['$slaDeadline', now] },
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
    ]),
    Incident.aggregate([
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    Incident.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    Incident.aggregate([
      { $group: { _id: '$priorityLevel', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    Incident.aggregate([
      { $match: { createdAt: { $gte: fourteenDaysAgo } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          incidents: { $sum: 1 },
          reports: { $sum: '$reportCount' },
        },
      },
      { $sort: { _id: 1 } },
    ]),
  ]);

  const rawSummary = summaryAgg[0] || {
    total: 0,
    totalReports: 0,
    avgPriorityScore: 0,
    openCount: 0,
    resolvedCount: 0,
    overdueCount: 0,
  };

  return {
    summary: {
      total: rawSummary.total,
      totalReports: rawSummary.totalReports,
      avgPriorityScore: Math.round(rawSummary.avgPriorityScore || 0),
      openCount: rawSummary.openCount,
      resolvedCount: rawSummary.resolvedCount,
      overdueCount: rawSummary.overdueCount,
    },
    byCategory: byCategoryAgg.map((item) => ({ category: item._id, count: item.count })),
    byStatus: byStatusAgg.map((item) => ({ status: item._id, count: item.count })),
    byPriority: byPriorityAgg.map((item) => ({ priority: item._id, count: item.count })),
    dailyTrend: dailyAgg.map((item) => ({
      date: item._id,
      incidents: item.incidents,
      reports: item.reports,
    })),
  };
}
