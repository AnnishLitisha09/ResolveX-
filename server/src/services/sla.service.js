import {
  INCIDENT_STATUSES,
  OPEN_INCIDENT_STATUSES,
  PRIORITY_LEVEL_LIST,
  PRIORITY_RESPONSE_HOURS,
  PRIORITY_SLA_HOURS,
  SLA_DEFAULT_THRESHOLDS,
} from '../config/incidentConstants.js';
import { ROLES } from '../config/roles.js';
import {
  EscalationRecord,
  Incident,
  IncidentActivity,
  IncidentSla,
  SlaPolicy,
  User,
} from '../models/index.js';
import { emitDashboardRefresh, emitIncidentEvent } from '../sockets/index.js';
import { ApiError } from '../utils/ApiError.js';
import { notifyAdmins } from './notification.service.js';

const COMPLETED_INCIDENT_STATUSES = new Set([
  INCIDENT_STATUSES.RESOLVED,
  INCIDENT_STATUSES.CLOSED,
]);

const CANCELLED_INCIDENT_STATUSES = new Set([INCIDENT_STATUSES.REJECTED]);

function getUtcDate(input = new Date()) {
  const date = input instanceof Date ? new Date(input.getTime()) : new Date(input);
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

/**
 * Seeds or fetches the configurable SLA policies.
 * Note: 4h/12h/24h/72h resolution defaults (and 1h/3h/6h/12h response defaults)
 * are demonstration defaults, not real-world municipal standards.
 */
export async function ensureDefaultSlaPolicies() {
  const ops = PRIORITY_LEVEL_LIST.map((priorityLevel) => ({
    updateOne: {
      filter: { priorityLevel },
      update: {
        $setOnInsert: {
          priorityLevel,
          responseHours: PRIORITY_RESPONSE_HOURS[priorityLevel],
          resolutionHours: PRIORITY_SLA_HOURS[priorityLevel],
          warningThresholdPct: SLA_DEFAULT_THRESHOLDS.warningPct,
          overdueThresholdPct: SLA_DEFAULT_THRESHOLDS.overduePct,
          escalationThresholdPct: SLA_DEFAULT_THRESHOLDS.escalationPct,
          isActive: true,
          description: `Demonstration SLA policy for ${priorityLevel} priority (not a municipal standard).`,
        },
      },
      upsert: true,
    },
  }));

  await SlaPolicy.bulkWrite(ops);
  const policies = await SlaPolicy.find().lean();
  const order = new Map(PRIORITY_LEVEL_LIST.map((level, idx) => [level, idx]));
  policies.sort((a, b) => (order.get(b.priorityLevel) ?? 0) - (order.get(a.priorityLevel) ?? 0));
  return policies;
}

/**
 * Computes UTC response and resolution deadlines separately.
 * - responseDeadline: target time for initial triage/acknowledgment or assignment.
 * - resolutionDeadline: target time for final incident resolution.
 */
export function calculateSlaDeadlines({ priorityLevel, createdAt = new Date(), policy = null }) {
  const baseDate = getUtcDate(createdAt);
  const responseHours =
    policy?.responseHours ?? PRIORITY_RESPONSE_HOURS[priorityLevel] ?? 12;
  const resolutionHours =
    policy?.resolutionHours ?? PRIORITY_SLA_HOURS[priorityLevel] ?? 72;

  return {
    responseDeadline: new Date(baseDate.getTime() + responseHours * 60 * 60 * 1000),
    resolutionDeadline: new Date(baseDate.getTime() + resolutionHours * 60 * 60 * 1000),
    responseHours,
    resolutionHours,
  };
}

export function computeElapsedSlaMetrics({ createdAt, resolutionDeadline, now = new Date() }) {
  const startMs = getUtcDate(createdAt).getTime();
  const deadlineMs = getUtcDate(resolutionDeadline).getTime();
  const nowMs = getUtcDate(now).getTime();

  const totalMs = deadlineMs - startMs;
  const elapsedMs = Math.max(0, nowMs - startMs);
  const remainingMs = deadlineMs - nowMs;
  const elapsedPct =
    totalMs > 0 ? Math.round((elapsedMs / totalMs) * 10000) / 100 : 100;

  return {
    totalMs,
    elapsedMs,
    remainingMs,
    elapsedPct,
  };
}

/**
 * Creates or updates the IncidentSla record whenever an incident is created,
 * its priority changes, or its workflow status transitions.
 */
export async function syncIncidentSla(incident, { now = new Date() } = {}) {
  if (!incident?._id) return null;

  const utcNow = getUtcDate(now);
  const policies = await ensureDefaultSlaPolicies();
  const policy = policies.find((p) => p.priorityLevel === incident.priorityLevel) || null;
  const { responseDeadline, resolutionDeadline } = calculateSlaDeadlines({
    priorityLevel: incident.priorityLevel,
    createdAt: incident.createdAt || utcNow,
    policy,
  });

  const existing = await IncidentSla.findOne({ incidentId: incident._id });
  const isCompleted = COMPLETED_INCIDENT_STATUSES.has(incident.status);
  const isCancelled = CANCELLED_INCIDENT_STATUSES.has(incident.status);

  let nextStatus = existing?.status || 'ON_TRACK';
  let resolvedAt = existing?.resolvedAt || null;
  let isOverdue = Boolean(incident.isOverdue);

  if (isCompleted) {
    nextStatus = 'COMPLETED';
    resolvedAt = resolvedAt || incident.resolvedAt || utcNow;
    isOverdue = false;
  } else if (isCancelled) {
    nextStatus = 'CANCELLED';
    isOverdue = false;
  } else {
    const { elapsedPct } = computeElapsedSlaMetrics({
      createdAt: incident.createdAt || utcNow,
      resolutionDeadline,
      now: utcNow,
    });
    const warningPct = policy?.warningThresholdPct ?? SLA_DEFAULT_THRESHOLDS.warningPct;
    const overduePct = policy?.overdueThresholdPct ?? SLA_DEFAULT_THRESHOLDS.overduePct;

    if (existing?.escalatedAt) {
      nextStatus = 'ESCALATED';
      isOverdue = true;
    } else if (elapsedPct >= overduePct) {
      nextStatus = 'OVERDUE';
      isOverdue = true;
    } else if (elapsedPct >= warningPct) {
      nextStatus = 'WARNING';
      isOverdue = false;
    } else {
      nextStatus = 'ON_TRACK';
      isOverdue = false;
    }
  }

  const slaRecord = await IncidentSla.findOneAndUpdate(
    { incidentId: incident._id },
    {
      $set: {
        priorityLevel: incident.priorityLevel,
        responseDeadline,
        resolutionDeadline,
        policyId: policy?._id || null,
        status: nextStatus,
        resolvedAt,
      },
      $setOnInsert: {
        incidentId: incident._id,
        escalationLevel: incident.escalationLevel || 0,
      },
    },
    { upsert: true, new: true }
  );

  const incidentChanged =
    !incident.slaDeadline ||
    new Date(incident.slaDeadline).getTime() !== resolutionDeadline.getTime() ||
    Boolean(incident.isOverdue) !== isOverdue;

  if (incidentChanged && typeof incident.save === 'function') {
    incident.slaDeadline = resolutionDeadline;
    incident.isOverdue = isOverdue;
    await incident.save();
  } else if (incidentChanged) {
    await Incident.updateOne(
      { _id: incident._id },
      { $set: { slaDeadline: resolutionDeadline, isOverdue } }
    );
  }

  return slaRecord;
}

export async function markIncidentResponded(incidentId, at = new Date()) {
  if (!incidentId) return null;
  return IncidentSla.findOneAndUpdate(
    { incidentId, respondedAt: null },
    { $set: { respondedAt: getUtcDate(at) } },
    { new: true }
  );
}

export async function markIncidentSlaFinalStatus(incidentId, incidentStatus, at = new Date()) {
  if (!incidentId) return null;
  const utcAt = getUtcDate(at);

  if (COMPLETED_INCIDENT_STATUSES.has(incidentStatus)) {
    await Incident.updateOne({ _id: incidentId }, { $set: { isOverdue: false } });
    return IncidentSla.findOneAndUpdate(
      { incidentId },
      { $set: { status: 'COMPLETED', resolvedAt: utcAt } },
      { new: true }
    );
  }

  if (CANCELLED_INCIDENT_STATUSES.has(incidentStatus)) {
    await Incident.updateOne({ _id: incidentId }, { $set: { isOverdue: false } });
    return IncidentSla.findOneAndUpdate(
      { incidentId },
      { $set: { status: 'CANCELLED' } },
      { new: true }
    );
  }

  return null;
}

async function insertEscalationRecordIdempotent({
  incidentId,
  incidentSlaId,
  eventType,
  thresholdPct,
  elapsedPct,
  escalationLevel,
  escalatedToLevel,
  reason,
  triggeredAt,
}) {
  try {
    const record = await EscalationRecord.create({
      incidentId,
      incidentSlaId,
      eventType,
      thresholdPct,
      elapsedPct,
      escalationLevel,
      escalatedToLevel,
      reason,
      triggeredAt,
    });
    return { created: true, record };
  } catch (err) {
    if (err?.code === 11000) {
      return { created: false, record: null };
    }
    throw err;
  }
}

async function resolveActivityActor(triggeredByUser) {
  if (triggeredByUser?._id) {
    return { _id: triggeredByUser._id, role: triggeredByUser.role };
  }
  const admin = await User.findOne({ role: ROLES.DEPARTMENT_ADMIN, isActive: true })
    .select('_id role')
    .lean();
  return admin || null;
}

/**
 * Scheduled and manually-triggerable idempotent SLA escalation check.
 * Uses UTC timestamps exclusively and prevents duplicate warnings, overdue marks,
 * notifications, or escalation records across repeated executions.
 */
export async function runSlaEscalationCheck({
  now = new Date(),
  triggeredBy = 'scheduler',
  triggeredByUser = null,
} = {}) {
  const utcNow = getUtcDate(now);
  const policies = await ensureDefaultSlaPolicies();
  const policyMap = new Map(policies.map((p) => [p.priorityLevel, p]));

  // Backfill SLA records for any open incidents that pre-date SLA tracking
  const openIncidents = await Incident.find({
    status: { $in: OPEN_INCIDENT_STATUSES },
  });
  const existingSlaIds = new Set(
    (
      await IncidentSla.find({
        incidentId: { $in: openIncidents.map((inc) => inc._id) },
      })
        .select('incidentId')
        .lean()
    ).map((doc) => doc.incidentId.toString())
  );

  for (const incident of openIncidents) {
    if (!existingSlaIds.has(incident._id.toString())) {
      await syncIncidentSla(incident, { now: utcNow });
    }
  }

  // Reconcile any active SLA records whose incidents became completed or cancelled
  const activeSlaRecords = await IncidentSla.find({
    status: { $nin: ['COMPLETED', 'CANCELLED'] },
  });

  const incidentsById = new Map(
    (
      await Incident.find({
        _id: { $in: activeSlaRecords.map((sla) => sla.incidentId) },
      })
    ).map((inc) => [inc._id.toString(), inc])
  );

  const actor = await resolveActivityActor(triggeredByUser);

  let evaluatedCount = 0;
  let skippedCompletedCount = 0;
  let warningsTriggered = 0;
  let overdueMarked = 0;
  let escalationsTriggered = 0;
  const events = [];
  let dashboardNeedsRefresh = false;

  for (const sla of activeSlaRecords) {
    const incident = incidentsById.get(sla.incidentId.toString());
    if (!incident) continue;

    if (COMPLETED_INCIDENT_STATUSES.has(incident.status)) {
      await markIncidentSlaFinalStatus(incident._id, incident.status, utcNow);
      skippedCompletedCount += 1;
      continue;
    }

    if (CANCELLED_INCIDENT_STATUSES.has(incident.status)) {
      await markIncidentSlaFinalStatus(incident._id, incident.status, utcNow);
      skippedCompletedCount += 1;
      continue;
    }

    evaluatedCount += 1;
    const policy = policyMap.get(sla.priorityLevel) || policyMap.get(incident.priorityLevel);
    const warningPct = policy?.warningThresholdPct ?? SLA_DEFAULT_THRESHOLDS.warningPct;
    const overduePct = policy?.overdueThresholdPct ?? SLA_DEFAULT_THRESHOLDS.overduePct;
    const escalationPct =
      policy?.escalationThresholdPct ?? SLA_DEFAULT_THRESHOLDS.escalationPct;

    const { elapsedPct } = computeElapsedSlaMetrics({
      createdAt: incident.createdAt || utcNow,
      resolutionDeadline: sla.resolutionDeadline,
      now: utcNow,
    });

    sla.lastCheckedAt = utcNow;
    let incidentModified = false;
    let escalatedInRun = false;

    // 1. 75% Warning threshold
    if (elapsedPct >= warningPct && !sla.warningSentAt) {
      const reason = `Incident "${incident.title}" reached ${elapsedPct}% of its ${sla.priorityLevel} SLA resolution window (warning threshold ${warningPct}%).`;
      const inserted = await insertEscalationRecordIdempotent({
        incidentId: incident._id,
        incidentSlaId: sla._id,
        eventType: 'SLA_WARNING',
        thresholdPct: warningPct,
        elapsedPct,
        escalationLevel: sla.escalationLevel || 0,
        escalatedToLevel: 'DEPARTMENT_ADMIN',
        reason,
        triggeredAt: utcNow,
      });

      sla.warningSentAt = utcNow;
      if (sla.status === 'ON_TRACK') {
        sla.status = 'WARNING';
      }

      if (inserted.created) {
        warningsTriggered += 1;
        dashboardNeedsRefresh = true;
        events.push({
          incidentId: incident._id.toString(),
          eventType: 'SLA_WARNING',
          elapsedPct,
        });

        await notifyAdmins({
          type: 'SLA_WARNING',
          title: `SLA Warning (${elapsedPct}%): ${incident.title}`,
          message: reason,
          relatedIncidentId: incident._id,
        });

        if (actor) {
          await IncidentActivity.create({
            incidentId: incident._id,
            actorId: actor._id,
            actorRole: actor.role,
            actionType: 'SLA_WARNING',
            fromStatus: incident.status,
            toStatus: incident.status,
            note: reason,
          });
        }
      }
    }

    // 2. 100% Overdue threshold
    if (elapsedPct >= overduePct && !sla.overdueMarkedAt) {
      const reason = `Incident "${incident.title}" exceeded its SLA resolution deadline (${elapsedPct}% elapsed, overdue threshold ${overduePct}%).`;
      const inserted = await insertEscalationRecordIdempotent({
        incidentId: incident._id,
        incidentSlaId: sla._id,
        eventType: 'SLA_OVERDUE',
        thresholdPct: overduePct,
        elapsedPct,
        escalationLevel: sla.escalationLevel || 0,
        escalatedToLevel: 'DEPARTMENT_ADMIN',
        reason,
        triggeredAt: utcNow,
      });

      sla.overdueMarkedAt = utcNow;
      if (sla.status !== 'ESCALATED') {
        sla.status = 'OVERDUE';
      }

      if (!incident.isOverdue) {
        incident.isOverdue = true;
        incidentModified = true;
      }

      if (inserted.created) {
        overdueMarked += 1;
        dashboardNeedsRefresh = true;
        events.push({
          incidentId: incident._id.toString(),
          eventType: 'SLA_OVERDUE',
          elapsedPct,
        });

        await notifyAdmins({
          type: 'SLA_OVERDUE',
          title: `SLA Overdue: ${incident.title}`,
          message: reason,
          relatedIncidentId: incident._id,
        });

        if (actor) {
          await IncidentActivity.create({
            incidentId: incident._id,
            actorId: actor._id,
            actorRole: actor.role,
            actionType: 'SLA_OVERDUE',
            fromStatus: incident.status,
            toStatus: incident.status,
            note: reason,
          });
        }
      }
    }

    // 3. 125% Escalation threshold
    if (elapsedPct >= escalationPct && !sla.escalatedAt) {
      const nextEscalationLevel = Math.max(1, (sla.escalationLevel || 0) + 1);
      const reason = `Incident "${incident.title}" escalated to Level ${nextEscalationLevel} (SENIOR_DEPARTMENT_ADMIN) after reaching ${elapsedPct}% of SLA resolution window (threshold ${escalationPct}%).`;
      const inserted = await insertEscalationRecordIdempotent({
        incidentId: incident._id,
        incidentSlaId: sla._id,
        eventType: 'SLA_ESCALATED',
        thresholdPct: escalationPct,
        elapsedPct,
        escalationLevel: nextEscalationLevel,
        escalatedToLevel: 'SENIOR_DEPARTMENT_ADMIN',
        reason,
        triggeredAt: utcNow,
      });

      sla.escalatedAt = utcNow;
      sla.escalationLevel = nextEscalationLevel;
      sla.status = 'ESCALATED';

      if (incident.escalationLevel !== nextEscalationLevel || !incident.isOverdue) {
        incident.escalationLevel = nextEscalationLevel;
        incident.isOverdue = true;
        incidentModified = true;
      }

      if (inserted.created) {
        escalationsTriggered += 1;
        escalatedInRun = true;
        dashboardNeedsRefresh = true;
        events.push({
          incidentId: incident._id.toString(),
          eventType: 'SLA_ESCALATED',
          elapsedPct,
          escalationLevel: nextEscalationLevel,
        });

        await notifyAdmins({
          type: 'INCIDENT_ESCALATED',
          title: `SLA Escalated (Level ${nextEscalationLevel}): ${incident.title}`,
          message: reason,
          relatedIncidentId: incident._id,
        });

        if (actor) {
          await IncidentActivity.create({
            incidentId: incident._id,
            actorId: actor._id,
            actorRole: actor.role,
            actionType: 'SLA_ESCALATED',
            fromStatus: incident.status,
            toStatus: incident.status,
            note: reason,
          });
        }
      }
    }

    await sla.save();
    if (incidentModified) {
      await incident.save();
    }

    if (escalatedInRun) {
      emitIncidentEvent('incident:escalated', {
        incident,
        extra: {
          escalationLevel: sla.escalationLevel,
          elapsedPct,
        },
      });
    } else if (incidentModified) {
      emitIncidentEvent('incident:updated', {
        incident,
        extra: {
          isOverdue: incident.isOverdue,
          slaStatus: sla.status,
        },
      });
    }
  }

  if (dashboardNeedsRefresh) {
    emitDashboardRefresh({ reason: 'sla_escalation_check' });
  }

  return {
    checkedAt: utcNow.toISOString(),
    triggeredBy,
    evaluatedCount,
    skippedCompletedCount,
    warningsTriggered,
    overdueMarked,
    escalationsTriggered,
    events,
  };
}

export async function getSlaOverview({ status, priorityLevel, page = 1, limit = 20 } = {}) {
  const utcNow = new Date();
  const policies = await ensureDefaultSlaPolicies();

  // Ensure open incidents have SLA tracking rows populated
  const openIncidents = await Incident.find({ status: { $in: OPEN_INCIDENT_STATUSES } })
    .select('_id priorityLevel createdAt status resolvedAt isOverdue escalationLevel slaDeadline')
    .limit(200);
  const existingIds = new Set(
    (
      await IncidentSla.find({ incidentId: { $in: openIncidents.map((i) => i._id) } })
        .select('incidentId')
        .lean()
    ).map((doc) => doc.incidentId.toString())
  );
  for (const incident of openIncidents) {
    if (!existingIds.has(incident._id.toString())) {
      await syncIncidentSla(incident, { now: utcNow });
    }
  }

  const statusCountsRaw = await IncidentSla.aggregate([
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);
  const counts = {
    totalTracked: 0,
    onTrack: 0,
    warning: 0,
    overdue: 0,
    escalated: 0,
    completed: 0,
    cancelled: 0,
  };

  for (const row of statusCountsRaw) {
    counts.totalTracked += row.count;
    if (row._id === 'ON_TRACK') counts.onTrack = row.count;
    else if (row._id === 'WARNING') counts.warning = row.count;
    else if (row._id === 'OVERDUE') counts.overdue = row.count;
    else if (row._id === 'ESCALATED') counts.escalated = row.count;
    else if (row._id === 'COMPLETED') counts.completed = row.count;
    else if (row._id === 'CANCELLED') counts.cancelled = row.count;
  }

  const filter = {};
  if (status) filter.status = status;
  if (priorityLevel) filter.priorityLevel = priorityLevel;

  const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
  const safePage = Math.max(Number(page) || 1, 1);
  const skip = (safePage - 1) * safeLimit;

  const [records, totalItems, latestCheckRow] = await Promise.all([
    IncidentSla.find(filter)
      .populate(
        'incidentId',
        'title category status priorityLevel priorityScore isOverdue escalationLevel createdAt assignedWorkerId'
      )
      .sort({ resolutionDeadline: 1 })
      .skip(skip)
      .limit(safeLimit)
      .lean(),
    IncidentSla.countDocuments(filter),
    IncidentSla.findOne({ lastCheckedAt: { $ne: null } })
      .sort({ lastCheckedAt: -1 })
      .select('lastCheckedAt')
      .lean(),
  ]);

  const items = records
    .filter((row) => row.incidentId)
    .map((row) => {
      const inc = row.incidentId;
      const metrics = computeElapsedSlaMetrics({
        createdAt: inc.createdAt || row.createdAt,
        resolutionDeadline: row.resolutionDeadline,
        now: utcNow,
      });

      return {
        _id: row._id,
        incident: inc,
        priorityLevel: row.priorityLevel,
        status: row.status,
        escalationLevel: row.escalationLevel,
        responseDeadline: row.responseDeadline,
        resolutionDeadline: row.resolutionDeadline,
        respondedAt: row.respondedAt,
        resolvedAt: row.resolvedAt,
        warningSentAt: row.warningSentAt,
        overdueMarkedAt: row.overdueMarkedAt,
        escalatedAt: row.escalatedAt,
        lastCheckedAt: row.lastCheckedAt,
        elapsedPct: metrics.elapsedPct,
        remainingMs: metrics.remainingMs,
      };
    });

  return {
    policies,
    summary: {
      ...counts,
      lastCheckedAt: latestCheckRow?.lastCheckedAt || null,
    },
    items,
    pagination: {
      page: safePage,
      limit: safeLimit,
      totalItems,
      totalPages: Math.max(Math.ceil(totalItems / safeLimit), 1),
    },
  };
}

export async function getOverdueIncidents({ priorityLevel, page = 1, limit = 20 } = {}) {
  const utcNow = new Date();
  const filter = {
    status: { $in: OPEN_INCIDENT_STATUSES },
    $or: [{ isOverdue: true }, { slaDeadline: { $lt: utcNow } }],
  };
  if (priorityLevel) {
    filter.priorityLevel = priorityLevel;
  }

  const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
  const safePage = Math.max(Number(page) || 1, 1);
  const skip = (safePage - 1) * safeLimit;

  const [incidents, totalItems] = await Promise.all([
    Incident.find(filter)
      .populate('assignedWorkerId', 'fullName email')
      .sort({ slaDeadline: 1 })
      .skip(skip)
      .limit(safeLimit)
      .lean(),
    Incident.countDocuments(filter),
  ]);

  const slaRows = await IncidentSla.find({
    incidentId: { $in: incidents.map((i) => i._id) },
  }).lean();
  const slaMap = new Map(slaRows.map((row) => [row.incidentId.toString(), row]));

  const items = incidents.map((incident) => {
    const sla = slaMap.get(incident._id.toString()) || null;
    const deadline = sla?.resolutionDeadline || incident.slaDeadline;
    const overdueMs = deadline ? Math.max(0, utcNow.getTime() - new Date(deadline).getTime()) : 0;
    const metrics = deadline
      ? computeElapsedSlaMetrics({
          createdAt: incident.createdAt,
          resolutionDeadline: deadline,
          now: utcNow,
        })
      : { elapsedPct: 100 };

    return {
      ...incident,
      sla: sla
        ? {
            _id: sla._id,
            status: sla.status,
            responseDeadline: sla.responseDeadline,
            resolutionDeadline: sla.resolutionDeadline,
            escalationLevel: sla.escalationLevel,
            respondedAt: sla.respondedAt,
          }
        : null,
      overdueHours: Math.round((overdueMs / (60 * 60 * 1000)) * 10) / 10,
      elapsedPct: metrics.elapsedPct,
    };
  });

  return {
    items,
    pagination: {
      page: safePage,
      limit: safeLimit,
      totalItems,
      totalPages: Math.max(Math.ceil(totalItems / safeLimit), 1),
    },
  };
}

export async function getEscalationHistory({ eventType, page = 1, limit = 25 } = {}) {
  const filter = {};
  if (eventType) {
    filter.eventType = eventType;
  }

  const safeLimit = Math.min(Math.max(Number(limit) || 25, 1), 100);
  const safePage = Math.max(Number(page) || 1, 1);
  const skip = (safePage - 1) * safeLimit;

  const [records, totalItems] = await Promise.all([
    EscalationRecord.find(filter)
      .populate(
        'incidentId',
        'title category priorityLevel status isOverdue escalationLevel slaDeadline'
      )
      .sort({ triggeredAt: -1 })
      .skip(skip)
      .limit(safeLimit)
      .lean(),
    EscalationRecord.countDocuments(filter),
  ]);

  return {
    items: records,
    pagination: {
      page: safePage,
      limit: safeLimit,
      totalItems,
      totalPages: Math.max(Math.ceil(totalItems / safeLimit), 1),
    },
  };
}

export async function updateSlaPolicy(priorityLevel, payload) {
  await ensureDefaultSlaPolicies();
  const policy = await SlaPolicy.findOne({ priorityLevel });
  if (!policy) {
    throw new ApiError(404, `SLA policy for priority ${priorityLevel} was not found.`);
  }

  if (payload.responseHours !== undefined) policy.responseHours = payload.responseHours;
  if (payload.resolutionHours !== undefined) policy.resolutionHours = payload.resolutionHours;
  if (payload.warningThresholdPct !== undefined) {
    policy.warningThresholdPct = payload.warningThresholdPct;
  }
  if (payload.overdueThresholdPct !== undefined) {
    policy.overdueThresholdPct = payload.overdueThresholdPct;
  }
  if (payload.escalationThresholdPct !== undefined) {
    policy.escalationThresholdPct = payload.escalationThresholdPct;
  }
  if (payload.description !== undefined) policy.description = payload.description;
  if (payload.isActive !== undefined) policy.isActive = payload.isActive;

  if (policy.responseHours > policy.resolutionHours) {
    throw new ApiError(
      400,
      'responseHours cannot exceed resolutionHours for an SLA policy.'
    );
  }
  if (
    policy.warningThresholdPct >= policy.overdueThresholdPct ||
    policy.overdueThresholdPct >= policy.escalationThresholdPct
  ) {
    throw new ApiError(
      400,
      'Thresholds must follow warningThresholdPct < overdueThresholdPct < escalationThresholdPct.'
    );
  }

  await policy.save();

  // Re-sync open incidents of this priority level so deadlines reflect updated policy
  const openIncidents = await Incident.find({
    priorityLevel,
    status: { $in: OPEN_INCIDENT_STATUSES },
  });
  for (const incident of openIncidents) {
    await syncIncidentSla(incident);
  }

  return policy.toObject();
}
