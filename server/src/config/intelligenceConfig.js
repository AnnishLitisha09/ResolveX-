import { PRIORITY_LEVELS } from './incidentConstants.js';

/**
 * Configurable rule-based parameters for the ResolveX explainable intelligence engine.
 * These are deterministic weighted formulas — not machine learning or external AI APIs.
 */
export const DUPLICATE_DETECTION_CONFIG = Object.freeze({
  similarityThreshold: 0.65,
  weights: Object.freeze({
    text: 0.4,
    geo: 0.3,
    category: 0.2,
    time: 0.1,
  }),
  maxDistanceMeters: 1000,
  maxTimeHours: 168, // 7 days fallback
  neutralGeoScore: 0.5, // Neutral score when coordinates are missing
  categoryThresholds: Object.freeze({
    'Public Safety': Object.freeze({ maxDistanceMeters: 300, maxTimeHours: 24 }),
    'Water Leakage': Object.freeze({ maxDistanceMeters: 500, maxTimeHours: 72 }),
    'Streetlight Failure': Object.freeze({ maxDistanceMeters: 200, maxTimeHours: 168 }),
    'Road Damage': Object.freeze({ maxDistanceMeters: 500, maxTimeHours: 168 }),
    'Drainage Problem': Object.freeze({ maxDistanceMeters: 500, maxTimeHours: 96 }),
    'Garbage / Waste': Object.freeze({ maxDistanceMeters: 400, maxTimeHours: 72 }),
    Other: Object.freeze({ maxDistanceMeters: 1000, maxTimeHours: 168 }),
  }),
  categorySimilarityMatrix: Object.freeze({
    'Water Leakage': Object.freeze({ 'Drainage Problem': 0.7, Other: 0.1 }),
    'Drainage Problem': Object.freeze({
      'Water Leakage': 0.7,
      'Road Damage': 0.3,
      'Garbage / Waste': 0.2,
    }),
    'Road Damage': Object.freeze({
      'Drainage Problem': 0.3,
      'Streetlight Failure': 0.1,
    }),
    'Streetlight Failure': Object.freeze({
      'Public Safety': 0.4,
      'Road Damage': 0.1,
    }),
    'Public Safety': Object.freeze({ 'Streetlight Failure': 0.4 }),
    'Garbage / Waste': Object.freeze({ 'Drainage Problem': 0.2, Other: 0.15 }),
    Other: Object.freeze({ 'Water Leakage': 0.1, 'Garbage / Waste': 0.15 }),
  }),
});

export const PRIORITY_SCORING_CONFIG = Object.freeze({
  weights: Object.freeze({
    severity: 0.35,
    affectedPopulation: 0.25,
    urgency: 0.2,
    age: 0.1,
    communitySupport: 0.1,
  }),
  thresholds: Object.freeze({
    [PRIORITY_LEVELS.CRITICAL]: 80, // 80 - 100
    [PRIORITY_LEVELS.HIGH]: 60, // 60 - 79
    [PRIORITY_LEVELS.MEDIUM]: 35, // 35 - 59
    [PRIORITY_LEVELS.LOW]: 0, // 0 - 34
  }),
  categorySeverityScores: Object.freeze({
    'Public Safety': 88,
    'Water Leakage': 72,
    'Drainage Problem': 68,
    'Road Damage': 62,
    'Streetlight Failure': 50,
    'Garbage / Waste': 45,
    Other: 35,
  }),
  impactModifiers: Object.freeze({
    LOW: -15,
    MODERATE: 0,
    HIGH: 12,
    SEVERE: 20,
  }),
  riskUrgencyScores: Object.freeze({
    LOW: 25,
    MODERATE: 50,
    HIGH: 75,
    IMMEDIATE: 95,
  }),
  maxAgeHours: 72,
});

export const WORKER_ASSIGNMENT_CONFIG = Object.freeze({
  weights: Object.freeze({
    skills: 0.4,
    workload: 0.3,
    distance: 0.2,
    availability: 0.1,
  }),
  maxOpenWorkload: 5,
  maxDistanceMeters: 20000, // 20 km
  neutralDistanceScore: 50,
  categorySkillKeywords: Object.freeze({
    'Road Damage': ['road', 'asphalt', 'paving', 'civil', 'pothole'],
    'Garbage / Waste': ['waste', 'sanitation', 'garbage', 'cleaning'],
    'Water Leakage': ['plumbing', 'water', 'pipe', 'hydraulics'],
    'Streetlight Failure': ['electrical', 'lighting', 'streetlight', 'wiring'],
    'Drainage Problem': ['drainage', 'sewer', 'plumbing', 'stormwater'],
    'Public Safety': ['safety', 'electrical', 'emergency', 'hazard'],
    Other: ['general', 'maintenance', 'inspection'],
  }),
});
