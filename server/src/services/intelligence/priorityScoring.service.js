import { INCIDENT_STATUSES, PRIORITY_LEVELS, PRIORITY_SLA_HOURS } from '../../config/incidentConstants.js';
import { PRIORITY_SCORING_CONFIG } from '../../config/intelligenceConfig.js';
import { Incident } from '../../models/Incident.model.js';
import { IncidentActivity } from '../../models/IncidentActivity.model.js';
import { emitIncidentEvent } from '../../sockets/index.js';
import { ApiError } from '../../utils/ApiError.js';
import { notifyAdmins } from '../notification.service.js';
import { syncIncidentSla } from '../sla.service.js';

function clampScore(value) {
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function mapPriorityScoreToLevel(score, thresholds = PRIORITY_SCORING_CONFIG.thresholds) {
  if (score >= thresholds[PRIORITY_LEVELS.CRITICAL]) return PRIORITY_LEVELS.CRITICAL;
  if (score >= thresholds[PRIORITY_LEVELS.HIGH]) return PRIORITY_LEVELS.HIGH;
  if (score >= thresholds[PRIORITY_LEVELS.MEDIUM]) return PRIORITY_LEVELS.MEDIUM;
  return PRIORITY_LEVELS.LOW;
}

export function computeSeverityFactor(category, impactLevel = 'MODERATE', config = PRIORITY_SCORING_CONFIG) {
  const base = config.categorySeverityScores[category] ?? 40;
  const modifier = config.impactModifiers[impactLevel] ?? 0;
  return clampScore(base + modifier);
}

export function computeAffectedPopulationFactor(affectedPopulation = 10) {
  const count = Number(affectedPopulation);
  if (!Number.isFinite(count) || count <= 0) return 10;
  if (count <= 10) return 20;
  if (count <= 50) return 45;
  if (count <= 200) return 70;
  if (count <= 500) return 85;
  return 100;
}

export function computeUrgencyFactor(reportedRisk = 'MODERATE', config = PRIORITY_SCORING_CONFIG) {
  return clampScore(config.riskUrgencyScores[reportedRisk] ?? 50);
}

export function computeAgeFactor(
  createdAt,
  status = INCIDENT_STATUSES.SUBMITTED,
  now = new Date(),
  maxAgeHours = PRIORITY_SCORING_CONFIG.maxAgeHours
) {
  if (
    status === INCIDENT_STATUSES.RESOLVED ||
    status === INCIDENT_STATUSES.CLOSED ||
    status === INCIDENT_STATUSES.REJECTED
  ) {
    return 0;
  }

  const createdDate = createdAt ? new Date(createdAt) : now;
  if (Number.isNaN(createdDate.getTime())) {
    return 0;
  }

  const hoursOpen = Math.max(0, (now.getTime() - createdDate.getTime()) / (1000 * 60 * 60));
  return clampScore((hoursOpen / maxAgeHours) * 100);
}

export function computeCommunitySupportFactor(reportCount = 1) {
  const count = Math.max(1, Number(reportCount) || 1);
  return clampScore(count * 20);
}

/**
 * Rule-based explainable priority scoring formula:
 * P = (0.35 * severity) + (0.25 * affectedPopulation) + (0.20 * urgency) + (0.10 * age) + (0.10 * communitySupport)
 */
export function evaluateIncidentPriority(
  {
    category,
    impactLevel = 'MODERATE',
    affectedPopulation = 10,
    reportedRisk = 'MODERATE',
    createdAt = new Date(),
    status = INCIDENT_STATUSES.SUBMITTED,
    reportCount = 1,
  },
  { now = new Date(), config = PRIORITY_SCORING_CONFIG } = {}
) {
  const factors = {
    severity: computeSeverityFactor(category, impactLevel, config),
    affectedPopulation: computeAffectedPopulationFactor(affectedPopulation),
    urgency: computeUrgencyFactor(reportedRisk, config),
    age: computeAgeFactor(createdAt, status, now, config.maxAgeHours),
    communitySupport: computeCommunitySupportFactor(reportCount),
  };

  const { weights } = config;
  const rawScore =
    weights.severity * factors.severity +
    weights.affectedPopulation * factors.affectedPopulation +
    weights.urgency * factors.urgency +
    weights.age * factors.age +
    weights.communitySupport * factors.communitySupport;

  const priorityScore = clampScore(rawScore);
  const priorityLevel = mapPriorityScoreToLevel(priorityScore, config.thresholds);
  const slaHours = PRIORITY_SLA_HOURS[priorityLevel] ?? 48;
  const baseTime = createdAt ? new Date(createdAt).getTime() : now.getTime();
  const slaDeadline = new Date((Number.isNaN(baseTime) ? now.getTime() : baseTime) + slaHours * 3600 * 1000);

  const explanation = [
    `Severity ${factors.severity}/100 (category "${category}" with ${impactLevel} impact)`,
    `Affected population ${factors.affectedPopulation}/100 (~${affectedPopulation} residents)`,
    `Urgency ${factors.urgency}/100 (${reportedRisk} reported risk)`,
    `Age ${factors.age}/100`,
    `Community support ${factors.communitySupport}/100 (${reportCount} linked report${
      reportCount === 1 ? '' : 's'
    })`,
    `-> Total ${priorityScore}/100 (${priorityLevel})`,
  ].join('; ');

  return {
    priorityScore,
    priorityLevel,
    slaDeadline,
    priorityBreakdown: {
      score: priorityScore,
      factors,
      explanation,
      calculatedAt: now,
    },
  };
}

export async function recalculateIncidentPriority(incidentId, overrides = {}, adminUser = null) {
  const incident = await Incident.findById(incidentId);
  if (!incident) {
    throw new ApiError(404, 'Incident not found');
  }

  if (overrides.impactLevel !== undefined) {
    incident.impactLevel = overrides.impactLevel;
  }
  if (overrides.affectedPopulation !== undefined) {
    incident.affectedPopulation = overrides.affectedPopulation;
  }
  if (overrides.reportedRisk !== undefined) {
    incident.reportedRisk = overrides.reportedRisk;
  }

  const previousScore = incident.priorityScore;
  const previousLevel = incident.priorityLevel;

  const evaluation = evaluateIncidentPriority({
    category: incident.category,
    impactLevel: incident.impactLevel,
    affectedPopulation: incident.affectedPopulation,
    reportedRisk: incident.reportedRisk,
    createdAt: incident.createdAt,
    status: incident.status,
    reportCount: incident.reportCount,
  });

  incident.priorityScore = evaluation.priorityScore;
  incident.priorityLevel = evaluation.priorityLevel;
  incident.slaDeadline = evaluation.slaDeadline;
  incident.priorityBreakdown = evaluation.priorityBreakdown;

  await incident.save();
  await syncIncidentSla(incident);

  let activity = null;
  if (adminUser) {
    activity = await IncidentActivity.create({
      incidentId: incident._id,
      actorId: adminUser._id,
      actorRole: adminUser.role,
      actionType: 'PRIORITY_UPDATED',
      fromStatus: incident.status,
      toStatus: incident.status,
      note: `Priority recalculated from ${previousScore} (${previousLevel}) to ${incident.priorityScore} (${incident.priorityLevel}). ${evaluation.priorityBreakdown.explanation}`,
    });
    await activity.populate('actorId', 'fullName email role');
  }

  await incident.populate('citizenId', 'fullName email phone role');
  await incident.populate('assignedWorkerId', 'fullName email phone skills isAvailable');

  const isEscalated =
    incident.priorityScore > previousScore &&
    (incident.priorityLevel === PRIORITY_LEVELS.HIGH ||
      incident.priorityLevel === PRIORITY_LEVELS.CRITICAL);

  if (isEscalated) {
    await notifyAdmins({
      type: 'INCIDENT_ESCALATED',
      title: 'Incident Priority Escalated',
      message: `"${incident.title}" escalated to ${incident.priorityLevel} (${incident.priorityScore}/100).`,
      relatedIncidentId: incident._id,
    });
    emitIncidentEvent('incident:escalated', { incident, activity });
  } else {
    emitIncidentEvent('incident:updated', { incident, activity });
  }

  return {
    incident,
    breakdown: evaluation.priorityBreakdown,
    weights: PRIORITY_SCORING_CONFIG.weights,
    thresholds: PRIORITY_SCORING_CONFIG.thresholds,
    activity,
  };
}
