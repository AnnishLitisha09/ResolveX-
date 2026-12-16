import { OPEN_INCIDENT_STATUSES } from '../../config/incidentConstants.js';
import { WORKER_ASSIGNMENT_CONFIG } from '../../config/intelligenceConfig.js';
import { ROLES } from '../../config/roles.js';
import { Incident } from '../../models/Incident.model.js';
import { User } from '../../models/User.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { calculateDistanceMeters, hasValidCoordinates } from '../../utils/geo.util.js';

export function computeSkillsMatchFactor(
  workerSkills = [],
  category,
  incidentText = '',
  config = WORKER_ASSIGNMENT_CONFIG
) {
  const normalizedWorkerSkills = (workerSkills || [])
    .map((s) => String(s).trim().toLowerCase())
    .filter(Boolean);

  if (normalizedWorkerSkills.length === 0) {
    return { score: 0, matchedSkills: [] };
  }

  const categoryKeywords = config.categorySkillKeywords[category] || [];
  const textTokens = incidentText
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2);

  const targetKeywords = Array.from(new Set([...categoryKeywords, ...textTokens]));
  const matchedSkills = [];

  for (const skill of normalizedWorkerSkills) {
    const isMatch = targetKeywords.some(
      (keyword) => skill.includes(keyword) || keyword.includes(skill)
    );
    if (isMatch) {
      matchedSkills.push(skill);
    }
  }

  if (matchedSkills.length === 0) {
    return { score: 0, matchedSkills: [] };
  }

  // At least 1 relevant skill starts at 75 and scales up to 100 with multiple matches
  const score = Math.min(100, 60 + matchedSkills.length * 20);
  return { score, matchedSkills };
}

export function computeWorkloadSuitabilityFactor(
  activeWorkload = 0,
  maxOpenWorkload = WORKER_ASSIGNMENT_CONFIG.maxOpenWorkload
) {
  const count = Math.max(0, Number(activeWorkload) || 0);
  if (count === 0) return 100;
  if (count >= maxOpenWorkload) return 0;
  return Math.round(100 * (1 - count / maxOpenWorkload));
}

export function computeWorkerDistanceFactor(
  incidentLocation,
  workerLocation,
  config = WORKER_ASSIGNMENT_CONFIG
) {
  if (!hasValidCoordinates(incidentLocation) || !hasValidCoordinates(workerLocation)) {
    return {
      distanceMeters: null,
      score: config.neutralDistanceScore,
      hasCoordinates: false,
    };
  }

  const rawDistance = calculateDistanceMeters(
    incidentLocation.latitude,
    incidentLocation.longitude,
    workerLocation.latitude,
    workerLocation.longitude
  );

  if (rawDistance === null) {
    return {
      distanceMeters: null,
      score: config.neutralDistanceScore,
      hasCoordinates: false,
    };
  }

  const distanceMeters = Math.round(rawDistance);
  const score = Math.max(0, Math.round(100 * (1 - distanceMeters / config.maxDistanceMeters)));

  return {
    distanceMeters,
    score,
    hasCoordinates: true,
  };
}

/**
 * Rule-based explainable worker recommendation scoring:
 * Score = (0.40 * skillsMatch) + (0.30 * workloadSuitability) + (0.20 * distanceScore) + (0.10 * availability)
 */
export function scoreWorkerCandidate({
  incident,
  worker,
  activeWorkload = 0,
  config = WORKER_ASSIGNMENT_CONFIG,
}) {
  if (!worker.isActive || !worker.isAvailable) {
    return null;
  }

  const skillsEval = computeSkillsMatchFactor(
    worker.skills,
    incident.category,
    `${incident.title || ''} ${incident.description || ''}`,
    config
  );
  const workloadScore = computeWorkloadSuitabilityFactor(activeWorkload, config.maxOpenWorkload);
  const distanceEval = computeWorkerDistanceFactor(
    incident.location,
    worker.baseLocation,
    config
  );
  const availabilityScore = worker.isAvailable ? 100 : 0;

  const { weights } = config;
  const totalScore = Number(
    (
      weights.skills * skillsEval.score +
      weights.workload * workloadScore +
      weights.distance * distanceEval.score +
      weights.availability * availabilityScore
    ).toFixed(2)
  );

  const skillNote =
    skillsEval.matchedSkills.length > 0
      ? `Skills ${skillsEval.score}/100 (matched: ${skillsEval.matchedSkills.join(', ')})`
      : `Skills 0/100 (no listed skills match "${incident.category}")`;

  const workloadNote = `Workload ${workloadScore}/100 (${activeWorkload} active assignment${
    activeWorkload === 1 ? '' : 's'
  })`;

  const distanceNote = distanceEval.hasCoordinates
    ? `Distance ${distanceEval.score}/100 (${(distanceEval.distanceMeters / 1000).toFixed(2)} km away)`
    : `Distance ${distanceEval.score}/100 (worker base coordinates not set)`;

  const availabilityNote = `Availability ${availabilityScore}/100 (active & available)`;

  return {
    worker: {
      _id: worker._id?.toString(),
      fullName: worker.fullName,
      email: worker.email,
      phone: worker.phone || '',
      skills: worker.skills || [],
      isAvailable: worker.isAvailable,
    },
    totalScore,
    activeWorkload,
    distanceMeters: distanceEval.distanceMeters,
    factors: {
      skillsMatch: skillsEval.score,
      workloadSuitability: workloadScore,
      distanceScore: distanceEval.score,
      availability: availabilityScore,
    },
    matchedSkills: skillsEval.matchedSkills,
    explanation: `Score ${totalScore}/100: ${skillNote}; ${workloadNote}; ${distanceNote}; ${availabilityNote}.`,
  };
}

export function rankWorkersForIncident(incident, workersWithWorkload, config = WORKER_ASSIGNMENT_CONFIG) {
  return workersWithWorkload
    .map(({ worker, activeWorkload }) =>
      scoreWorkerCandidate({ incident, worker, activeWorkload, config })
    )
    .filter(Boolean)
    .sort((a, b) => {
      if (b.totalScore !== a.totalScore) {
        return b.totalScore - a.totalScore;
      }
      if (a.activeWorkload !== b.activeWorkload) {
        return a.activeWorkload - b.activeWorkload;
      }
      return a.worker.fullName.localeCompare(b.worker.fullName);
    });
}

export async function recommendWorkersForIncident(incidentId) {
  const incident = await Incident.findById(incidentId);
  if (!incident) {
    throw new ApiError(404, 'Incident not found');
  }

  const eligibleWorkers = await User.find({
    role: ROLES.FIELD_WORKER,
    isActive: true,
    isAvailable: true,
  });

  if (eligibleWorkers.length === 0) {
    return {
      incidentId: incident._id.toString(),
      weights: WORKER_ASSIGNMENT_CONFIG.weights,
      totalEligibleWorkers: 0,
      recommendations: [],
    };
  }

  const workerIds = eligibleWorkers.map((w) => w._id);
  const workloadAgg = await Incident.aggregate([
    {
      $match: {
        assignedWorkerId: { $in: workerIds },
        status: { $in: OPEN_INCIDENT_STATUSES },
      },
    },
    {
      $group: {
        _id: '$assignedWorkerId',
        activeCount: { $sum: 1 },
      },
    },
  ]);

  const workloadMap = new Map(workloadAgg.map((item) => [item._id.toString(), item.activeCount]));

  const recommendations = rankWorkersForIncident(
    incident,
    eligibleWorkers.map((worker) => ({
      worker,
      activeWorkload: workloadMap.get(worker._id.toString()) || 0,
    }))
  );

  return {
    incidentId: incident._id.toString(),
    weights: WORKER_ASSIGNMENT_CONFIG.weights,
    totalEligibleWorkers: eligibleWorkers.length,
    recommendations,
  };
}
