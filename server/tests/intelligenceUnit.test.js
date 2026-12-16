import { describe, expect, it } from 'vitest';
import { PRIORITY_LEVELS } from '../src/config/incidentConstants.js';
import {
  calculateDistanceMeters,
  hasValidCoordinates,
} from '../src/utils/geo.util.js';
import {
  calculateCategorySimilarity,
  calculateGeographicSimilarity,
  calculateJaccardSimilarity,
  calculateTimeProximity,
  resolveCategoryThresholds,
  scoreDuplicateCandidate,
  tokenizeText,
  tokenizeWithBigrams,
} from '../src/services/intelligence/duplicateDetection.service.js';
import {
  computeAffectedPopulationFactor,
  computeAgeFactor,
  computeCommunitySupportFactor,
  computeSeverityFactor,
  computeUrgencyFactor,
  evaluateIncidentPriority,
  mapPriorityScoreToLevel,
} from '../src/services/intelligence/priorityScoring.service.js';
import {
  computeWorkerDistanceFactor,
  computeWorkloadSuitabilityFactor,
  rankWorkersForIncident,
} from '../src/services/intelligence/assignmentRecommendation.service.js';

describe('Rule-Based Intelligence Engine — Deterministic Unit Tests', () => {
  describe('1. Jaccard Text Similarity, Domain Stop Words & Bigrams', () => {
    it('tokenizes text by removing punctuation, generic stop words, and domain stop words', () => {
      const tokens = tokenizeText('The broken streetlight at Main Street near the park road!');
      expect(Array.from(tokens)).toEqual(['broken', 'streetlight', 'park']);

      const { unigrams, bigrams } = tokenizeWithBigrams('Water pipe burst near corner');
      expect(Array.from(unigrams)).toEqual(['water', 'pipe', 'burst']);
      expect(Array.from(bigrams)).toEqual(['water pipe', 'pipe burst']);
    });

    it('computes exact unigram + bigram Jaccard similarity on deterministic token sets', () => {
      expect(calculateJaccardSimilarity('Broken streetlight Main Road', 'Broken streetlight Main Road')).toBe(1);
      expect(calculateJaccardSimilarity('Water pipe burst', 'Garbage collection delay')).toBe(0);

      // Filtered unigrams+bigrams:
      // A: {broken, streetlight, pine, "broken streetlight", "streetlight pine"} (5)
      // B: {broken, streetlight, oak, "broken streetlight", "streetlight oak"} (5)
      // Intersection: {broken, streetlight, "broken streetlight"} (3), Union: 7 => 3/7 = 0.4286
      expect(
        calculateJaccardSimilarity('Broken streetlight Pine Road', 'Broken streetlight Oak Ave')
      ).toBeCloseTo(0.4286, 4);

      expect(calculateJaccardSimilarity('', 'Water leak')).toBe(0);
    });
  });

  describe('2. Haversine Distance & Missing Coordinate Edge Cases', () => {
    it('returns 0 meters for identical coordinates and accurate distance for known points', () => {
      expect(calculateDistanceMeters(28.6139, 77.209, 28.6139, 77.209)).toBe(0);

      // ~111.195 km per 1 degree latitude
      const dist = calculateDistanceMeters(0, 0, 1, 0);
      expect(dist).toBeGreaterThan(111000);
      expect(dist).toBeLessThan(111400);
    });

    it('returns null and invalid status when coordinates are missing or non-finite', () => {
      expect(calculateDistanceMeters(null, 77.2, 28.6, 77.2)).toBeNull();
      expect(calculateDistanceMeters(28.6, undefined, 28.6, 77.2)).toBeNull();
      expect(calculateDistanceMeters(NaN, 77.2, 28.6, 77.2)).toBeNull();
      expect(hasValidCoordinates({ latitude: null, longitude: null })).toBe(false);
      expect(hasValidCoordinates({ latitude: 28.6, longitude: 77.2 })).toBe(true);
    });
  });

  describe('3. Duplicate Score Calculation', () => {
    it('calculates weighted score D = 0.40*text + 0.30*geo + 0.20*category + 0.10*time', () => {
      const now = new Date('2026-12-16T10:00:00.000Z');
      const source = {
        _id: 'inc-1',
        title: 'Broken water pipe',
        description: 'Main street flooding',
        category: 'Water Leakage',
        location: { latitude: 28.6139, longitude: 77.209 },
        createdAt: now,
      };
      const candidate = {
        _id: 'inc-2',
        title: 'Broken water pipe',
        description: 'Main street flooding',
        category: 'Water Leakage',
        location: { latitude: 28.6139, longitude: 77.209 },
        createdAt: now,
      };

      const result = scoreDuplicateCandidate(source, candidate);
      expect(result.similarityScore).toBe(1);
      expect(result.distanceMeters).toBe(0);
      expect(result.factors).toEqual({
        textSimilarity: 1,
        geoSimilarity: 1,
        categoryMatch: 1,
        timeProximity: 1,
      });
      expect(result.explanation).toContain('100.0%');
    });

    it('avoids comparing an incident with itself and handles missing coordinates gracefully', () => {
      const incident = {
        _id: 'same-id',
        title: 'Pothole',
        description: 'Road damage',
        category: 'Road Damage',
        location: { latitude: 28.6, longitude: 77.2 },
        createdAt: new Date(),
      };
      expect(scoreDuplicateCandidate(incident, incident)).toBeNull();

      const noCoordCandidate = {
        _id: 'other-id',
        title: 'Pothole',
        description: 'Road damage',
        category: 'Road Damage',
        location: { latitude: null, longitude: null },
        createdAt: incident.createdAt,
      };

      const res = scoreDuplicateCandidate(incident, noCoordCandidate);
      expect(res.distanceMeters).toBeNull();
      expect(res.factors.geoSimilarity).toBe(0.5);
      // 0.40*1 + 0.30*0.5 + 0.20*1 + 0.10*1 = 0.85
      expect(res.similarityScore).toBe(0.85);
      expect(calculateGeographicSimilarity(1200, 1000)).toBe(0);
      expect(calculateTimeProximity(new Date('2026-12-01'), new Date('2026-12-16'), 168)).toBe(0);
    });

    it('uses graded category similarity matrix and per-category distance/time thresholds', () => {
      expect(calculateCategorySimilarity('Water Leakage', 'Drainage Problem')).toBe(0.7);
      expect(calculateCategorySimilarity('Streetlight Failure', 'Public Safety')).toBe(0.4);
      expect(calculateCategorySimilarity('Water Leakage', 'Public Safety')).toBe(0);

      expect(resolveCategoryThresholds('Public Safety')).toEqual({
        maxDistanceMeters: 300,
        maxTimeHours: 24,
      });
      expect(resolveCategoryThresholds('Streetlight Failure')).toEqual({
        maxDistanceMeters: 200,
        maxTimeHours: 168,
      });

      const now = new Date('2026-12-16T10:00:00.000Z');
      const source = {
        _id: 'wl-1',
        title: 'Flooded junction valve',
        description: 'Storm water backing up on pavement.',
        category: 'Water Leakage',
        location: { latitude: 28.6139, longitude: 77.209 },
        createdAt: now,
      };
      const related = {
        _id: 'dp-1',
        title: 'Flooded junction valve',
        description: 'Storm water backing up on pavement.',
        category: 'Drainage Problem',
        location: { latitude: 28.6139, longitude: 77.209 },
        createdAt: now,
      };
      const scored = scoreDuplicateCandidate(source, related);
      expect(scored.factors.categoryMatch).toBe(0.7);
      // 0.40*1 + 0.30*1 + 0.20*0.7 + 0.10*1 = 0.94
      expect(scored.similarityScore).toBe(0.94);
    });
  });

  describe('4. Explainable Priority Scoring & Thresholds', () => {
    it('maps priority scores accurately to configurable thresholds', () => {
      expect(mapPriorityScoreToLevel(100)).toBe(PRIORITY_LEVELS.CRITICAL);
      expect(mapPriorityScoreToLevel(80)).toBe(PRIORITY_LEVELS.CRITICAL);
      expect(mapPriorityScoreToLevel(79)).toBe(PRIORITY_LEVELS.HIGH);
      expect(mapPriorityScoreToLevel(60)).toBe(PRIORITY_LEVELS.HIGH);
      expect(mapPriorityScoreToLevel(59)).toBe(PRIORITY_LEVELS.MEDIUM);
      expect(mapPriorityScoreToLevel(35)).toBe(PRIORITY_LEVELS.MEDIUM);
      expect(mapPriorityScoreToLevel(34)).toBe(PRIORITY_LEVELS.LOW);
      expect(mapPriorityScoreToLevel(0)).toBe(PRIORITY_LEVELS.LOW);
    });

    it('calculates exact weighted priority score P across all 5 normalized factors', () => {
      const now = new Date('2026-12-16T12:00:00.000Z');
      const created36hAgo = new Date(now.getTime() - 36 * 3600 * 1000);

      // Severity: Water Leakage (72) + HIGH (+12) = 84
      // Affected Pop: 150 -> 70
      // Urgency: HIGH -> 75
      // Age: 36h / 72h -> 50
      // Community support: 3 reports -> 60
      // P = 0.35*84 + 0.25*70 + 0.20*75 + 0.10*50 + 0.10*60
      //   = 29.4 + 17.5 + 15.0 + 5.0 + 6.0 = 72.9 => 73 (HIGH)
      const result = evaluateIncidentPriority(
        {
          category: 'Water Leakage',
          impactLevel: 'HIGH',
          affectedPopulation: 150,
          reportedRisk: 'HIGH',
          createdAt: created36hAgo,
          status: 'SUBMITTED',
          reportCount: 3,
        },
        { now }
      );

      expect(computeSeverityFactor('Water Leakage', 'HIGH')).toBe(84);
      expect(computeAffectedPopulationFactor(150)).toBe(70);
      expect(computeUrgencyFactor('HIGH')).toBe(75);
      expect(computeAgeFactor(created36hAgo, 'SUBMITTED', now)).toBe(50);
      expect(computeCommunitySupportFactor(3)).toBe(60);

      expect(result.priorityScore).toBe(73);
      expect(result.priorityLevel).toBe(PRIORITY_LEVELS.HIGH);
      expect(result.priorityBreakdown.explanation).toContain('73/100 (HIGH)');
    });

    it('sets age factor to 0 for resolved or closed incidents', () => {
      const now = new Date('2026-12-16T12:00:00.000Z');
      const oldDate = new Date('2026-12-01T12:00:00.000Z');
      expect(computeAgeFactor(oldDate, 'RESOLVED', now)).toBe(0);
      expect(computeAgeFactor(oldDate, 'CLOSED', now)).toBe(0);
    });
  });

  describe('5. Worker Recommendation Ranking & Edge Cases', () => {
    it('ranks eligible workers by 40% skills, 30% workload, 20% distance, 10% availability and excludes inactive/unavailable', () => {
      const incident = {
        category: 'Streetlight Failure',
        title: 'Dark streetlight pole',
        description: 'Wiring outage on pole 9',
        location: { latitude: 28.6139, longitude: 77.209 },
      };

      const workers = [
        {
          worker: {
            _id: 'w-inactive',
            fullName: 'Inactive Worker',
            email: 'inactive@test.local',
            skills: ['electrical', 'lighting'],
            isActive: false,
            isAvailable: true,
            baseLocation: { latitude: 28.6139, longitude: 77.209 },
          },
          activeWorkload: 0,
        },
        {
          worker: {
            _id: 'w-unavail',
            fullName: 'Unavailable Worker',
            email: 'unavail@test.local',
            skills: ['electrical', 'lighting'],
            isActive: true,
            isAvailable: false,
            baseLocation: { latitude: 28.6139, longitude: 77.209 },
          },
          activeWorkload: 0,
        },
        {
          worker: {
            _id: 'w-best',
            fullName: 'Alice Spark',
            email: 'alice@test.local',
            skills: ['electrical', 'lighting'],
            isActive: true,
            isAvailable: true,
            baseLocation: { latitude: 28.6139, longitude: 77.209 }, // 0m away => 100
          },
          activeWorkload: 0, // zero workload => 100
        },
        {
          worker: {
            _id: 'w-busy',
            fullName: 'Bob Busy',
            email: 'bob@test.local',
            skills: ['plumbing'], // no match => 0
            isActive: true,
            isAvailable: true,
            baseLocation: { latitude: null, longitude: null }, // missing coords => neutral 50
          },
          activeWorkload: 4, // 1/5 => 20
        },
      ];

      const ranked = rankWorkersForIncident(incident, workers);
      expect(ranked).toHaveLength(2);

      // Alice: 0.4*100 + 0.3*100 + 0.2*100 + 0.1*100 = 100
      expect(ranked[0].worker._id).toBe('w-best');
      expect(ranked[0].totalScore).toBe(100);
      expect(ranked[0].factors.workloadSuitability).toBe(100);

      // Bob: 0.4*0 + 0.3*20 + 0.2*50 + 0.1*100 = 0 + 6 + 10 + 10 = 26
      expect(ranked[1].worker._id).toBe('w-busy');
      expect(ranked[1].totalScore).toBe(26);
      expect(ranked[1].distanceMeters).toBeNull();
      expect(ranked[1].factors.distanceScore).toBe(50);

      expect(computeWorkloadSuitabilityFactor(0)).toBe(100);
      expect(computeWorkloadSuitabilityFactor(5)).toBe(0);
      expect(computeWorkerDistanceFactor(incident.location, null).score).toBe(50);
    });
  });
});
