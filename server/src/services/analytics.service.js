import {
  ASSIGNMENT_STATUSES,
  INCIDENT_STATUSES,
  OPEN_INCIDENT_STATUSES,
  PRIORITY_LEVEL_LIST,
} from '../config/incidentConstants.js';
import { ROLES } from '../config/roles.js';
import { Assignment, Incident, User } from '../models/index.js';

const PRIORITY_RANK = new Map(PRIORITY_LEVEL_LIST.map((p, idx) => [p, idx]));

function parseUtcRange({ startDate, endDate, defaultDays = null }) {
  const match = {};
  const now = new Date();

  let start = startDate ? new Date(startDate) : null;
  let end = endDate ? new Date(endDate) : null;

  if (!start && defaultDays) {
    start = new Date(now);
    start.setUTCDate(start.getUTCDate() - (defaultDays - 1));
    start.setUTCHours(0, 0, 0, 0);
  }

  if (start && !Number.isNaN(start.getTime())) {
    match.$gte = start;
  }
  if (end && !Number.isNaN(end.getTime())) {
    if (typeof endDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      end.setUTCHours(23, 59, 59, 999);
    }
    match.$lte = end;
  }

  return {
    dateFilter: Object.keys(match).length ? match : null,
    resolvedStart: start && !Number.isNaN(start.getTime()) ? start.toISOString() : null,
    resolvedEnd: end && !Number.isNaN(end.getTime()) ? end.toISOString() : null,
  };
}

export async function getAnalyticsOverview({ startDate, endDate, category } = {}) {
  const utcNow = new Date();
  const { dateFilter, resolvedStart, resolvedEnd } = parseUtcRange({ startDate, endDate });

  const baseMatch = {};
  if (dateFilter) {
    baseMatch.createdAt = dateFilter;
  }
  if (category) {
    baseMatch.category = category;
  }

  const resolvedStatuses = [INCIDENT_STATUSES.RESOLVED, INCIDENT_STATUSES.CLOSED];

  const [
    summaryAgg,
    byCategoryAgg,
    byPriorityAgg,
    byStatusAgg,
    deptPerfAgg,
    workers,
    workerAssignmentAgg,
  ] = await Promise.all([
    Incident.aggregate([
      { $match: baseMatch },
      {
        $group: {
          _id: null,
          totalIncidents: { $sum: 1 },
          totalReports: { $sum: { $ifNull: ['$reportCount', 1] } },
          avgPriorityScore: { $avg: '$priorityScore' },
          openIncidents: {
            $sum: {
              $cond: [{ $in: ['$status', OPEN_INCIDENT_STATUSES] }, 1, 0],
            },
          },
          criticalIncidents: {
            $sum: {
              $cond: [{ $eq: ['$priorityLevel', 'CRITICAL'] }, 1, 0],
            },
          },
          overdueIncidents: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $in: ['$status', OPEN_INCIDENT_STATUSES] },
                    {
                      $or: [
                        { $eq: ['$isOverdue', true] },
                        {
                          $and: [
                            { $ne: ['$slaDeadline', null] },
                            { $lt: ['$slaDeadline', utcNow] },
                          ],
                        },
                      ],
                    },
                  ],
                },
                1,
                0,
              ],
            },
          },
          resolvedIncidents: {
            $sum: {
              $cond: [{ $in: ['$status', resolvedStatuses] }, 1, 0],
            },
          },
          avgResolutionHours: {
            $avg: {
              $cond: [
                {
                  $and: [
                    { $ne: ['$resolvedAt', null] },
                    { $ne: ['$createdAt', null] },
                    { $gte: ['$resolvedAt', '$createdAt'] },
                  ],
                },
                {
                  $divide: [{ $subtract: ['$resolvedAt', '$createdAt'] }, 3600000],
                },
                null,
              ],
            },
          },
        },
      },
    ]),
    Incident.aggregate([
      { $match: baseMatch },
      {
        $group: {
          _id: '$category',
          count: { $sum: 1 },
          openCount: {
            $sum: { $cond: [{ $in: ['$status', OPEN_INCIDENT_STATUSES] }, 1, 0] },
          },
          resolvedCount: {
            $sum: { $cond: [{ $in: ['$status', resolvedStatuses] }, 1, 0] },
          },
        },
      },
      { $sort: { count: -1, _id: 1 } },
    ]),
    Incident.aggregate([
      { $match: baseMatch },
      { $group: { _id: '$priorityLevel', count: { $sum: 1 } } },
    ]),
    Incident.aggregate([
      { $match: baseMatch },
      { $group: { _id: '$status', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    Incident.aggregate([
      { $match: baseMatch },
      {
        $group: {
          _id: { $ifNull: ['$departmentId', '$category'] },
          totalIncidents: { $sum: 1 },
          openIncidents: {
            $sum: { $cond: [{ $in: ['$status', OPEN_INCIDENT_STATUSES] }, 1, 0] },
          },
          resolvedIncidents: {
            $sum: { $cond: [{ $in: ['$status', resolvedStatuses] }, 1, 0] },
          },
          overdueIncidents: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $in: ['$status', OPEN_INCIDENT_STATUSES] },
                    {
                      $or: [
                        { $eq: ['$isOverdue', true] },
                        {
                          $and: [
                            { $ne: ['$slaDeadline', null] },
                            { $lt: ['$slaDeadline', utcNow] },
                          ],
                        },
                      ],
                    },
                  ],
                },
                1,
                0,
              ],
            },
          },
          avgResolutionHours: {
            $avg: {
              $cond: [
                {
                  $and: [
                    { $ne: ['$resolvedAt', null] },
                    { $ne: ['$createdAt', null] },
                    { $gte: ['$resolvedAt', '$createdAt'] },
                  ],
                },
                {
                  $divide: [{ $subtract: ['$resolvedAt', '$createdAt'] }, 3600000],
                },
                null,
              ],
            },
          },
        },
      },
      { $sort: { totalIncidents: -1 } },
    ]),
    User.find({ role: ROLES.FIELD_WORKER, isActive: true })
      .select('_id fullName email skills isAvailable')
      .lean(),
    Assignment.aggregate([
      ...(dateFilter ? [{ $match: { assignedAt: dateFilter } }] : []),
      {
        $group: {
          _id: '$workerId',
          activeAssignments: {
            $sum: {
              $cond: [
                {
                  $in: [
                    '$status',
                    [
                      ASSIGNMENT_STATUSES.ASSIGNED,
                      ASSIGNMENT_STATUSES.ACCEPTED,
                      ASSIGNMENT_STATUSES.IN_PROGRESS,
                    ],
                  ],
                },
                1,
                0,
              ],
            },
          },
          completedAssignments: {
            $sum: { $cond: [{ $eq: ['$status', ASSIGNMENT_STATUSES.COMPLETED] }, 1, 0] },
          },
          rejectedAssignments: {
            $sum: { $cond: [{ $eq: ['$status', ASSIGNMENT_STATUSES.REJECTED] }, 1, 0] },
          },
          avgCompletionHours: {
            $avg: {
              $cond: [
                {
                  $and: [
                    { $ne: ['$completedAt', null] },
                    { $ne: ['$assignedAt', null] },
                    { $gte: ['$completedAt', '$assignedAt'] },
                  ],
                },
                {
                  $divide: [{ $subtract: ['$completedAt', '$assignedAt'] }, 3600000],
                },
                null,
              ],
            },
          },
        },
      },
    ]),
  ]);

  const rawSummary = summaryAgg[0] || {};
  const totalIncidents = rawSummary.totalIncidents || 0;
  const openIncidents = rawSummary.openIncidents || 0;
  const criticalIncidents = rawSummary.criticalIncidents || 0;
  const overdueIncidents = rawSummary.overdueIncidents || 0;
  const resolvedIncidents = rawSummary.resolvedIncidents || 0;
  const avgResolutionHours =
    rawSummary.avgResolutionHours !== null && rawSummary.avgResolutionHours !== undefined
      ? Math.round(rawSummary.avgResolutionHours * 10) / 10
      : 0;

  const byPriorityMap = new Map(byPriorityAgg.map((item) => [item._id, item.count]));
  const byPriority = [...PRIORITY_LEVEL_LIST]
    .sort((a, b) => (PRIORITY_RANK.get(b) ?? 0) - (PRIORITY_RANK.get(a) ?? 0))
    .map((priority) => ({
      priority,
      count: byPriorityMap.get(priority) || 0,
    }));

  const departmentPerformance = deptPerfAgg.map((dept) => {
    const resolutionRatePct =
      dept.totalIncidents > 0
        ? Math.round((dept.resolvedIncidents / dept.totalIncidents) * 100)
        : 0;
    return {
      department: String(dept._id),
      totalIncidents: dept.totalIncidents,
      openIncidents: dept.openIncidents,
      resolvedIncidents: dept.resolvedIncidents,
      overdueIncidents: dept.overdueIncidents,
      resolutionRatePct,
      avgResolutionHours:
        dept.avgResolutionHours !== null && dept.avgResolutionHours !== undefined
          ? Math.round(dept.avgResolutionHours * 10) / 10
          : 0,
    };
  });

  const assignmentMap = new Map(
    workerAssignmentAgg.map((item) => [item._id.toString(), item])
  );
  const workerWorkload = workers
    .map((worker) => {
      const stats = assignmentMap.get(worker._id.toString()) || {};
      return {
        workerId: worker._id.toString(),
        fullName: worker.fullName,
        email: worker.email,
        isAvailable: worker.isAvailable,
        skills: worker.skills || [],
        activeAssignments: stats.activeAssignments || 0,
        completedAssignments: stats.completedAssignments || 0,
        rejectedAssignments: stats.rejectedAssignments || 0,
        avgCompletionHours:
          stats.avgCompletionHours !== null && stats.avgCompletionHours !== undefined
            ? Math.round(stats.avgCompletionHours * 10) / 10
            : 0,
      };
    })
    .sort(
      (a, b) =>
        b.activeAssignments - a.activeAssignments ||
        b.completedAssignments - a.completedAssignments
    );

  return {
    filters: {
      startDate: resolvedStart,
      endDate: resolvedEnd,
      category: category || null,
    },
    summary: {
      totalIncidents,
      totalReports: rawSummary.totalReports || 0,
      openIncidents,
      criticalIncidents,
      overdueIncidents,
      resolvedIncidents,
      avgResolutionHours,
      avgPriorityScore: Math.round(rawSummary.avgPriorityScore || 0),
      // Backwards-compatible aliases
      total: totalIncidents,
      openCount: openIncidents,
      resolvedCount: resolvedIncidents,
      overdueCount: overdueIncidents,
    },
    byCategory: byCategoryAgg.map((item) => ({
      category: item._id,
      count: item.count,
      openCount: item.openCount,
      resolvedCount: item.resolvedCount,
    })),
    byPriority,
    byStatus: byStatusAgg.map((item) => ({
      status: item._id,
      count: item.count,
    })),
    departmentPerformance,
    workerWorkload,
  };
}

export async function getAnalyticsTrends({
  startDate,
  endDate,
  granularity = 'daily',
  category,
} = {}) {
  const defaultDays = granularity === 'weekly' ? 84 : 30;
  const { dateFilter, resolvedStart, resolvedEnd } = parseUtcRange({
    startDate,
    endDate,
    defaultDays,
  });

  const match = {};
  if (dateFilter) {
    match.createdAt = dateFilter;
  }
  if (category) {
    match.category = category;
  }

  const dateFormat = granularity === 'weekly' ? '%G-W%V' : '%Y-%m-%d';
  const resolvedStatuses = [INCIDENT_STATUSES.RESOLVED, INCIDENT_STATUSES.CLOSED];

  const rows = await Incident.aggregate([
    { $match: match },
    {
      $group: {
        _id: {
          $dateToString: {
            format: dateFormat,
            date: '$createdAt',
            timezone: 'UTC',
          },
        },
        incidents: { $sum: 1 },
        reports: { $sum: { $ifNull: ['$reportCount', 1] } },
        resolved: {
          $sum: { $cond: [{ $in: ['$status', resolvedStatuses] }, 1, 0] },
        },
        critical: {
          $sum: { $cond: [{ $eq: ['$priorityLevel', 'CRITICAL'] }, 1, 0] },
        },
      },
    },
    { $sort: { _id: 1 } },
  ]);

  return {
    granularity,
    filters: {
      startDate: resolvedStart,
      endDate: resolvedEnd,
      category: category || null,
    },
    series: rows.map((row) => ({
      period: row._id,
      date: row._id,
      incidents: row.incidents,
      reports: row.reports,
      resolved: row.resolved,
      critical: row.critical,
    })),
  };
}
