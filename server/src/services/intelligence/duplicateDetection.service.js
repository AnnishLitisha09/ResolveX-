import { DUPLICATE_DETECTION_CONFIG } from '../../config/intelligenceConfig.js';
import { INCIDENT_STATUSES } from '../../config/incidentConstants.js';
import { Incident } from '../../models/Incident.model.js';
import { IncidentActivity } from '../../models/IncidentActivity.model.js';
import { Report } from '../../models/Report.model.js';
import { emitIncidentEvent } from '../../sockets/index.js';
import { ApiError } from '../../utils/ApiError.js';
import {
  calculateDistanceMeters,
  getBoundingBox,
  hasValidCoordinates,
} from '../../utils/geo.util.js';
import { evaluateIncidentPriority } from './priorityScoring.service.js';
import { markIncidentSlaFinalStatus, syncIncidentSla } from '../sla.service.js';

const GENERIC_STOP_WORDS = new Set([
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

export const DOMAIN_STOP_WORDS = new Set([
  'street',
  'road',
  'avenue',
  'ave',
  'lane',
  'boulevard',
  'blvd',
  'corner',
  'intersection',
  'block',
  'area',
  'location',
  'issue',
  'problem',
  'incident',
  'report',
  'complaint',
  'main',
  'central',
  'downtown',
  'uptown',
  'side',
]);

function extractOrderedTokens(text = '') {
  if (typeof text !== 'string' || !text.trim()) {
    return [];
  }

  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(
      (token) =>
        token.length > 1 && !GENERIC_STOP_WORDS.has(token) && !DOMAIN_STOP_WORDS.has(token)
    );
}

export function tokenizeText(text = '') {
  return new Set(extractOrderedTokens(text));
}

/**
 * Extracts stop-word-filtered unigrams plus ordered two-word bigrams
 * so multi-word concepts (e.g., "water pipe", "streetlight pole") preserve context.
 */
export function tokenizeWithBigrams(text = '') {
  const ordered = extractOrderedTokens(text);
  const unigrams = new Set(ordered);
  const bigrams = new Set();

  for (let i = 0; i < ordered.length - 1; i += 1) {
    bigrams.add(`${ordered[i]} ${ordered[i + 1]}`);
  }

  return { unigrams, bigrams };
}

/**
 * Computes token + bigram Jaccard similarity |A ∩ B| / |A ∪ B| in range [0, 1].
 */
export function calculateJaccardSimilarity(textA, textB) {
  const tokensA = tokenizeWithBigrams(textA);
  const tokensB = tokenizeWithBigrams(textB);
  const setA = new Set([...tokensA.unigrams, ...tokensA.bigrams]);
  const setB = new Set([...tokensB.unigrams, ...tokensB.bigrams]);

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

export function resolveCategoryThresholds(category, config = DUPLICATE_DETECTION_CONFIG) {
  const perCategory = config.categoryThresholds?.[category];
  return {
    maxDistanceMeters: perCategory?.maxDistanceMeters ?? config.maxDistanceMeters,
    maxTimeHours: perCategory?.maxTimeHours ?? config.maxTimeHours,
  };
}

export function calculateCategorySimilarity(
  categoryA,
  categoryB,
  matrix = DUPLICATE_DETECTION_CONFIG.categorySimilarityMatrix
) {
  if (!categoryA || !categoryB) return 0;
  if (categoryA === categoryB) return 1;
  return matrix?.[categoryA]?.[categoryB] ?? matrix?.[categoryB]?.[categoryA] ?? 0;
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
 * Uses domain stop-word + bigram tokenization, graded category similarity matrix,
 * per-category distance/time windows, and neutral 0.5 geo score when coordinates are missing.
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
  const { maxDistanceMeters, maxTimeHours } = resolveCategoryThresholds(
    sourceIncident.category,
    config
  );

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

  const neutralGeoScore = config.neutralGeoScore ?? 0.5;
  const geoSimilarity =
    distanceMeters !== null
      ? calculateGeographicSimilarity(distanceMeters, maxDistanceMeters)
      : neutralGeoScore;

  const categoryMatch = calculateCategorySimilarity(
    sourceIncident.category,
    candidateIncident.category,
    config.categorySimilarityMatrix
  );

  const timeProximity = calculateTimeProximity(
    sourceIncident.createdAt || new Date(),
    candidateIncident.createdAt || new Date(),
    maxTimeHours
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
  reasons.push(`${Math.round(textSimilarity * 100)}% text + bigram keyword similarity`);
  if (distanceMeters !== null) {
    reasons.push(`${distanceMeters}m distance (max ${maxDistanceMeters}m for ${sourceIncident.category})`);
  } else {
    reasons.push(`coordinates unavailable (neutral ${neutralGeoScore} distance score)`);
  }
  reasons.push(
    categoryMatch === 1
      ? `matching category (${candidateIncident.category})`
      : categoryMatch > 0
        ? `related category (${candidateIncident.category}, ${Math.round(categoryMatch * 100)}% similarity)`
        : `different category (${candidateIncident.category})`
  );
  reasons.push(`${Math.round(timeProximity * 100)}% time proximity (${maxTimeHours}h window)`);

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

function buildCandidateQueryFilter({
  excludeIncidentId = null,
  dismissedIds = [],
  excludeCitizenId = null,
  latitude = null,
  longitude = null,
  category = null,
}) {
  const queryFilter = {
    status: { $ne: INCIDENT_STATUSES.REJECTED },
  };

  if (excludeIncidentId || dismissedIds.length > 0) {
    queryFilter._id = {
      ...(excludeIncidentId ? { $ne: excludeIncidentId } : {}),
      ...(dismissedIds.length > 0 ? { $nin: dismissedIds } : {}),
    };
  }

  if (excludeCitizenId) {
    queryFilter.citizenId = { $ne: excludeCitizenId };
  }

  const { maxDistanceMeters } = resolveCategoryThresholds(category, DUPLICATE_DETECTION_CONFIG);
  if (
    typeof latitude === 'number' &&
    typeof longitude === 'number' &&
    hasValidCoordinates({ latitude, longitude })
  ) {
    const bbox = getBoundingBox(latitude, longitude, maxDistanceMeters);
    queryFilter.$or = [
      {
        'location.latitude': { $gte: bbox.minLat, $lte: bbox.maxLat },
        'location.longitude': { $gte: bbox.minLng, $lte: bbox.maxLng },
      },
      { 'location.latitude': null },
    ];
  }

  return queryFilter;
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
  const queryFilter = buildCandidateQueryFilter({
    excludeIncidentId: sourceIncident._id,
    dismissedIds,
    excludeCitizenId: sourceIncident.citizenId || null,
    latitude: sourceIncident.location?.latitude ?? null,
    longitude: sourceIncident.location?.longitude ?? null,
    category: sourceIncident.category,
  });

  const candidates = await Incident.find(queryFilter).sort({ createdAt: -1 });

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
  { threshold = DUPLICATE_DETECTION_CONFIG.similarityThreshold, citizenId = null } = {}
) {
  const hasDraftLatLng =
    draftPayload.latitude !== undefined &&
    draftPayload.latitude !== null &&
    draftPayload.latitude !== '' &&
    draftPayload.longitude !== undefined &&
    draftPayload.longitude !== null &&
    draftPayload.longitude !== '';

  const draftLat = hasDraftLatLng ? Number(draftPayload.latitude) : null;
  const draftLng = hasDraftLatLng ? Number(draftPayload.longitude) : null;

  const queryFilter = buildCandidateQueryFilter({
    excludeCitizenId: citizenId,
    latitude: draftLat,
    longitude: draftLng,
    category: draftPayload.category,
  });

  const candidates = await Incident.find(queryFilter).sort({ createdAt: -1 });

  const sourceDraft = {
    title: draftPayload.title,
    description: draftPayload.description,
    category: draftPayload.category,
    location: {
      address: draftPayload.address,
      latitude: draftLat,
      longitude: draftLng,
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
    throw new ApiError(400, 'Cannot reject self reference');
  }

  const incident = await Incident.findById(incidentId);
  if (!incident) {
    throw new ApiError(404, 'Incident not found');
  }

  const alreadyDismissed = incident.dismissedDuplicates.some(
    (id) => id.toString() === suggestedIncidentId
  );

  if (!alreadyDismissed) {
    incident.dismissedDuplicates.push(suggestedIncidentId);
    await incident.save();
  }

  const activity = await IncidentActivity.create({
    incidentId: incident._id,
    actorId: adminUser._id,
    actorRole: adminUser.role,
    actionType: 'DUPLICATE_REJECTED',
    fromStatus: incident.status,
    toStatus: incident.status,
    note: `Dismissed duplicate suggestion for incident ${suggestedIncidentId}.`,
  });

  await activity.populate('actorId', 'fullName email role');

  return {
    incidentId: incident._id.toString(),
    dismissedIncidentId: suggestedIncidentId,
    activity,
  };
}
