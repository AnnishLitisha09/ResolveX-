import { DUPLICATE_DETECTION_CONFIG } from '../../config/intelligenceConfig.js';
import { INCIDENT_STATUSES } from '../../config/incidentConstants.js';
import { Incident } from '../../models/Incident.model.js';
import { IncidentActivity } from '../../models/IncidentActivity.model.js';
import { Report } from '../../models/Report.model.js';
import { emitIncidentEvent } from '../../sockets/index.js';
import { ApiError } from '../../utils/ApiError.js';
import { calculateDistanceMeters, hasValidCoordinates } from '../../utils/geo.util.js';
import { evaluateIncidentPriority } from './priorityScoring.service.js';
import { markIncidentSlaFinalStatus, syncIncidentSla } from '../sla.service.js';

const STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'are',
  'at',
  'be',
  'by',
  'for',
  'from',
  'has',
  'have',
  'in',
  'is',
  'it',
  'near',
  'of',
  'on',
  'or',
  'that',
  'the',
  'this',
  'to',
  'was',
  'with',
]);

export function tokenizeText(text = '') {
  if (typeof text !== 'string' || !text.trim()) {
    return new Set();
  }

  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token));

  return new Set(tokens);
}

/**
 * Computes token-based Jaccard similarity |A ∩ B| / |A ∪ B| in range [0, 1].
 */
export function calculateJaccardSimilarity(textA, textB) {
  const setA = tokenizeText(textA);
  const setB = tokenizeText(textB);

  if (setA.size === 0 || setB.size === 0) {
    return 0;
  }

  let intersectionCount = 0;
  for (const token of setA) {
    if (setB.has(token)) {
      intersectionCount += 1;
    }
  }

  const unionCount = setA.size + setB.size - intersectionCount;
  if (unionCount === 0) {
    return 0;
  }

  return Number((intersectionCount / unionCount).toFixed(4));
}

export function calculateGeographicSimilarity(
  distanceMeters,
  maxDistanceMeters = DUPLICATE_DETECTION_CONFIG.maxDistanceMeters
) {
  if (typeof distanceMeters !== 'number' || !Number.isFinite(distanceMeters) || distanceMeters < 0) {
    return 0;
  }
  if (distanceMeters >= maxDistanceMeters) {
    return 0;
  }
  return Number((1 - distanceMeters / maxDistanceMeters).toFixed(4));
}

export function calculateTimeProximity(
  dateA,
  dateB,
  maxTimeHours = DUPLICATE_DETECTION_CONFIG.maxTimeHours
) {
  const timeA = dateA ? new Date(dateA).getTime() : NaN;
  const timeB = dateB ? new Date(dateB).getTime() : NaN;

  if (Number.isNaN(timeA) || Number.isNaN(timeB)) {
    return 0;
  }

  const hoursDiff = Math.abs(timeA - timeB) / (1000 * 60 * 60);
  if (hoursDiff >= maxTimeHours) {
    return 0;
  }

  return Number((1 - hoursDiff / maxTimeHours).toFixed(4));
}

/**
 * Rule-based explainable duplicate scoring formula:
 * D = (0.40 * textSimilarity) + (0.30 * geoSimilarity) + (0.20 * categoryMatch) + (0.10 * timeProximity)
 */
export function scoreDuplicateCandidate(
  sourceIncident,
  candidateIncident,
  config = DUPLICATE_DETECTION_CONFIG
) {
  const sourceId = sourceIncident?._id?.toString();
  const candidateId = candidateIncident?._id?.toString();

  if (sourceId && candidateId && sourceId === candidateId) {
    return null;
  }

  const sourceText = `${sourceIncident.title || ''} ${sourceIncident.description || ''}`;
  const candidateText = `${candidateIncident.title || ''} ${candidateIncident.description || ''}`;

  const textSimilarity = calculateJaccardSimilarity(sourceText, candidateText);

  let distanceMeters = null;
  if (
    hasValidCoordinates(sourceIncident.location) &&
    hasValidCoordinates(candidateIncident.location)
  ) {
    const rawDistance = calculateDistanceMeters(
      sourceIncident.location.latitude,
      sourceIncident.location.longitude,
      candidateIncident.location.latitude,
      candidateIncident.location.longitude
    );
    distanceMeters = rawDistance !== null ? Math.round(rawDistance) : null;
  }

  const geoSimilarity = calculateGeographicSimilarity(distanceMeters, config.maxDistanceMeters);
  const categoryMatch = sourceIncident.category === candidateIncident.category ? 1 : 0;
  const timeProximity = calculateTimeProximity(
    sourceIncident.createdAt || new Date(),
    candidateIncident.createdAt || new Date(),
    config.maxTimeHours
  );

  const { weights } = config;
  const score = Number(
    (
      weights.text * textSimilarity +
      weights.geo * geoSimilarity +
      weights.category * categoryMatch +
      weights.time * timeProximity
    ).toFixed(4)
  );

  const reasons = [];
  reasons.push(`${Math.round(textSimilarity * 100)}% text keyword similarity`);
  if (distanceMeters !== null) {
    reasons.push(`${distanceMeters}m geographic distance`);
  } else {
    reasons.push('coordinates unavailable for distance comparison');
  }
  reasons.push(
    categoryMatch === 1
      ? `matching category (${candidateIncident.category})`
      : `different category (${candidateIncident.category})`
  );
  reasons.push(`${Math.round(timeProximity * 100)}% time proximity`);

  return {
    incidentId: candidateId || null,
    title: candidateIncident.title,
    status: candidateIncident.status,
    category: candidateIncident.category,
    address: candidateIncident.location?.address || '',
    createdAt: candidateIncident.createdAt,
    reportCount: candidateIncident.reportCount ?? 1,
    similarityScore: score,
    distanceMeters,
    factors: {
      textSimilarity,
      geoSimilarity,
      categoryMatch,
      timeProximity,
    },
    explanation: `Similarity ${(score * 100).toFixed(1)}%: ${reasons.join('; ')}.`,
  };
}

export async function findDuplicateSuggestionsForIncident(
  incidentId,
  { threshold = DUPLICATE_DETECTION_CONFIG.similarityThreshold } = {}
) {
  const sourceIncident = await Incident.findById(incidentId);
  if (!sourceIncident) {
    throw new ApiError(404, 'Incident not found');
  }

  const dismissedIds = (sourceIncident.dismissedDuplicates || []).map((id) => id.toString());

  const candidates = await Incident.find({
    _id: { $ne: sourceIncident._id, $nin: dismissedIds },
    status: { $ne: INCIDENT_STATUSES.REJECTED },
  }).sort({ createdAt: -1 });

  const suggestions = candidates
    .map((candidate) => scoreDuplicateCandidate(sourceIncident, candidate))
    .filter((entry) => entry && entry.similarityScore >= threshold)
    .sort((a, b) => b.similarityScore - a.similarityScore);

  return {
    incidentId: sourceIncident._id.toString(),
    threshold,
    suggestions,
  };
}

export async function previewDuplicatesForDraft(
  draftPayload,
  { threshold = DUPLICATE_DETECTION_CONFIG.similarityThreshold } = {}
) {
  const candidates = await Incident.find({
    status: { $ne: INCIDENT_STATUSES.REJECTED },
  }).sort({ createdAt: -1 });

  const sourceDraft = {
    title: draftPayload.title,
    description: draftPayload.description,
    category: draftPayload.category,
    location: {
      address: draftPayload.address,
      latitude: draftPayload.latitude,
      longitude: draftPayload.longitude,
    },
    createdAt: new Date(),
  };

  const suggestions = candidates
    .map((candidate) => scoreDuplicateCandidate(sourceDraft, candidate))
    .filter((entry) => entry && entry.similarityScore >= threshold)
    .sort((a, b) => b.similarityScore - a.similarityScore);

  return {
    threshold,
    suggestions,
  };
}

/**
 * Explicitly links a citizen's Report(s) from sourceIncidentId onto an existing targetIncidentId
 * ONLY after explicit user/admin confirmation. Preserves original Report records.
 */
export async function confirmLinkIncidentReports({
  sourceIncidentId,
  targetIncidentId,
  actorUser,
}) {
  if (sourceIncidentId === targetIncidentId) {
    throw new ApiError(400, 'Cannot link an incident to itself');
  }

  const [sourceIncident, targetIncident] = await Promise.all([
    Incident.findById(sourceIncidentId),
    Incident.findById(targetIncidentId),
  ]);

  if (!sourceIncident || !targetIncident) {
    throw new ApiError(404, 'Source or target incident not found');
  }

  const movedReports = await Report.updateMany(
    { incidentId: sourceIncident._id },
    { $set: { incidentId: targetIncident._id } }
  );

  const addedReportCount = Math.max(1, movedReports.modifiedCount || 0);
  targetIncident.reportCount += addedReportCount;

  if (sourceIncident.images?.length > 0) {
    const existingPublicIds = new Set(targetIncident.images.map((img) => img.publicId));
    for (const img of sourceIncident.images) {
      if (!existingPublicIds.has(img.publicId) && targetIncident.images.length < 10) {
        targetIncident.images.push(img);
      }
    }
  }

  const priorityEval = evaluateIncidentPriority({
    category: targetIncident.category,
    impactLevel: targetIncident.impactLevel,
    affectedPopulation: targetIncident.affectedPopulation,
    reportedRisk: targetIncident.reportedRisk,
    createdAt: targetIncident.createdAt,
    status: targetIncident.status,
    reportCount: targetIncident.reportCount,
  });

  targetIncident.priorityScore = priorityEval.priorityScore;
  targetIncident.priorityLevel = priorityEval.priorityLevel;
  targetIncident.slaDeadline = priorityEval.slaDeadline;
  targetIncident.priorityBreakdown = priorityEval.priorityBreakdown;

  const previousSourceStatus = sourceIncident.status;
  sourceIncident.status = INCIDENT_STATUSES.CLOSED;

  await Promise.all([targetIncident.save(), sourceIncident.save()]);
  await Promise.all([
    syncIncidentSla(targetIncident),
    markIncidentSlaFinalStatus(sourceIncident._id, sourceIncident.status),
  ]);

  const [targetActivity] = await Promise.all([
    IncidentActivity.create({
      incidentId: targetIncident._id,
      actorId: actorUser._id,
      actorRole: actorUser.role,
      actionType: 'REPORT_LINKED',
      fromStatus: targetIncident.status,
      toStatus: targetIncident.status,
      note: `Linked ${addedReportCount} preserved report(s) from incident ${sourceIncident._id}. Priority updated to ${targetIncident.priorityScore} (${targetIncident.priorityLevel}).`,
    }),
    IncidentActivity.create({
      incidentId: sourceIncident._id,
      actorId: actorUser._id,
      actorRole: actorUser.role,
      actionType: 'REPORT_LINKED',
      fromStatus: previousSourceStatus,
      toStatus: INCIDENT_STATUSES.CLOSED,
      note: `Confirmed duplicate of incident ${targetIncident._id}; original citizen report(s) linked and preserved.`,
    }),
  ]);

  emitIncidentEvent('incident:updated', { incident: targetIncident, activity: targetActivity });

  return {
    sourceIncident,
    targetIncident,
    linkedReportsCount: addedReportCount,
  };
}

export async function rejectDuplicateSuggestion({
  incidentId,
  suggestedIncidentId,
  adminUser,
}) {
  if (incidentId === suggestedIncidentId) {
    throw new ApiError(400, 'Invalid duplicate suggestion ID');
  }

  const incident = await Incident.findById(incidentId);
  if (!incident) {
    throw new ApiError(404, 'Incident not found');
  }

  await Incident.updateOne(
    { _id: incident._id },
    { $addToSet: { dismissedDuplicates: suggestedIncidentId } }
  );

  const activity = await IncidentActivity.create({
    incidentId: incident._id,
    actorId: adminUser._id,
    actorRole: adminUser.role,
    actionType: 'DUPLICATE_REJECTED',
    fromStatus: incident.status,
    toStatus: incident.status,
    note: `Rejected duplicate suggestion for incident ${suggestedIncidentId}.`,
  });

  return { activity };
}
