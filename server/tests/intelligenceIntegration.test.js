import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Incident } from '../src/models/Incident.model.js';
import { IncidentActivity } from '../src/models/IncidentActivity.model.js';
import { Report } from '../src/models/Report.model.js';
import { seedInitialAdmin } from '../src/scripts/seedAdmin.js';
import {
  clearDatabase,
  ensureTestJwtSecret,
  startInMemoryMongo,
  stopInMemoryMongo,
} from './helpers/mongoMemory.js';

ensureTestJwtSecret();
const { default: app } = await import('../src/app.js');

async function setupDatabaseActors() {
  await seedInitialAdmin({
    fullName: 'Chief Admin',
    email: 'admin@resolvex.test',
    password: 'AdminPassword1',
  });

  const adminLogin = await request(app).post('/api/auth/login').send({
    email: 'admin@resolvex.test',
    password: 'AdminPassword1',
  });
  const adminToken = adminLogin.body.data.token;

  const citizenA = await request(app).post('/api/auth/register').send({
    fullName: 'Citizen A',
    email: 'citizena@example.com',
    password: 'Password123',
  });
  const citizenB = await request(app).post('/api/auth/register').send({
    fullName: 'Citizen B',
    email: 'citizenb@example.com',
    password: 'Password123',
  });

  const workerElectric = await request(app)
    .post('/api/admin/field-workers')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      fullName: 'Elena Electrical',
      email: 'elena@resolvex.test',
      password: 'WorkerPassword1',
      skills: ['electrical', 'lighting'],
      isAvailable: true,
      baseLocation: { address: 'North Depot', latitude: 28.614, longitude: 77.209 },
    });

  const workerGeneral = await request(app)
    .post('/api/admin/field-workers')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      fullName: 'Greg General',
      email: 'greg@resolvex.test',
      password: 'WorkerPassword1',
      skills: ['waste'],
      isAvailable: true,
    });

  // Unavailable worker should be excluded from recommendations
  await request(app)
    .post('/api/admin/field-workers')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      fullName: 'Offduty Worker',
      email: 'offduty@resolvex.test',
      password: 'WorkerPassword1',
      skills: ['electrical', 'lighting'],
      isAvailable: false,
    });

  return {
    adminToken,
    citizenAToken: citizenA.body.data.token,
    citizenBToken: citizenB.body.data.token,
    workerElectricId: workerElectric.body.data.user._id,
    workerGeneralId: workerGeneral.body.data.user._id,
  };
}

describe('Intelligence & Assignment APIs — MongoDB Integration Tests', () => {
  beforeAll(async () => {
    await startInMemoryMongo();
  });

  beforeEach(async () => {
    await clearDatabase();
  });

  afterAll(async () => {
    await stopInMemoryMongo();
  });

  it('detects duplicates without auto-merging, supports confirmation linking, and supports rejecting', async () => {
    const { adminToken, citizenAToken, citizenBToken } = await setupDatabaseActors();

    const firstRes = await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${citizenAToken}`)
      .send({
        title: 'Broken streetlight at Pine Street intersection',
        description: 'Streetlight pole 12 has been dark all week creating pedestrian risk.',
        category: 'Streetlight Failure',
        address: '12 Pine Street',
        latitude: 28.6139,
        longitude: 77.209,
      });

    expect(firstRes.status).toBe(201);
    const firstId = firstRes.body.data.incident._id;

    // Second citizen submits very similar report nearby -> NOT auto-merged!
    const secondRes = await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${citizenBToken}`)
      .send({
        title: 'Broken streetlight at Pine Street intersection',
        description: 'Streetlight pole 12 is dark all week creating pedestrian risk.',
        category: 'Streetlight Failure',
        address: '14 Pine Street',
        latitude: 28.614,
        longitude: 77.2091,
      });

    expect(secondRes.status).toBe(201);
    const secondId = secondRes.body.data.incident._id;
    expect(secondId).not.toBe(firstId);
    expect(secondRes.body.data.duplicateSuggestions.length).toBeGreaterThanOrEqual(1);

    // Citizen B cannot check Citizen A's duplicates
    const forbiddenDupCheck = await request(app)
      .get(`/api/intelligence/duplicates/${firstId}`)
      .set('Authorization', `Bearer ${citizenBToken}`);
    expect(forbiddenDupCheck.status).toBe(403);

    // Admin fetches duplicates for secondId -> includes firstId, never itself
    const dupRes = await request(app)
      .get(`/api/intelligence/duplicates/${secondId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(dupRes.status).toBe(200);
    const suggestionIds = dupRes.body.data.suggestions.map((s) => s.incidentId);
    expect(suggestionIds).toContain(firstId);
    expect(suggestionIds).not.toContain(secondId);

    // Admin confirms linking second report onto firstId
    const linkRes = await request(app)
      .post(`/api/intelligence/duplicates/${secondId}/confirm-link`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ targetIncidentId: firstId });

    expect(linkRes.status).toBe(200);
    expect(linkRes.body.data.targetIncident.reportCount).toBe(2);
    expect(linkRes.body.data.sourceIncident.status).toBe('CLOSED');

    const reportsOnFirst = await Report.find({ incidentId: firstId });
    expect(reportsOnFirst).toHaveLength(2);

    // Create a third similar incident and test Reject Suggestion
    const thirdRes = await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${citizenBToken}`)
      .send({
        title: 'Broken streetlight at Pine Street intersection',
        description: 'Streetlight pole 12 has been dark all week creating pedestrian risk.',
        category: 'Streetlight Failure',
        address: '15 Pine Street',
        latitude: 28.614,
        longitude: 77.2091,
      });
    const thirdId = thirdRes.body.data.incident._id;

    const rejectRes = await request(app)
      .post(`/api/intelligence/duplicates/${thirdId}/reject`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ suggestedIncidentId: firstId });
    expect(rejectRes.status).toBe(200);

    const dupAfterReject = await request(app)
      .get(`/api/intelligence/duplicates/${thirdId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(dupAfterReject.body.data.suggestions.map((s) => s.incidentId)).not.toContain(firstId);

    // Same-citizen exclusion: Citizen A submitting another identical nearby report should NOT flag their own firstId
    const selfDupRes = await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${citizenAToken}`)
      .send({
        title: 'Broken streetlight at Pine Street intersection',
        description: 'Streetlight pole 12 has been dark all week creating pedestrian risk.',
        category: 'Streetlight Failure',
        address: '13 Pine Street',
        latitude: 28.61395,
        longitude: 77.20905,
      });
    expect(selfDupRes.status).toBe(201);
    const selfSuggestionIds = selfDupRes.body.data.duplicateSuggestions.map((s) => s.incidentId);
    expect(selfSuggestionIds).not.toContain(firstId);
    // It may still detect Citizen B's thirdId (different citizen), confirming cross-citizen works while own citizen is excluded
    expect(selfSuggestionIds).toContain(thirdId);
  });

  it('recalculates priority score, thresholds, factor breakdown, and logs activity', async () => {
    const { adminToken, citizenAToken } = await setupDatabaseActors();

    const createRes = await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${citizenAToken}`)
      .send({
        title: 'Minor sidewalk debris',
        description: 'Some leaves and debris piled near park bench.',
        category: 'Other',
        address: '8 Park Lane',
        latitude: 28.61,
        longitude: 77.21,
      });
    const incidentId = createRes.body.data.incident._id;

    // Citizen cannot trigger priority recalculation
    const citizenAttempt = await request(app)
      .post(`/api/intelligence/priority/${incidentId}/recalculate`)
      .set('Authorization', `Bearer ${citizenAToken}`)
      .send({ impactLevel: 'SEVERE', affectedPopulation: 600, reportedRisk: 'IMMEDIATE' });
    expect(citizenAttempt.status).toBe(403);

    // Admin recalculates with higher assessed impact & population
    const recalcRes = await request(app)
      .post(`/api/intelligence/priority/${incidentId}/recalculate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        impactLevel: 'SEVERE',
        affectedPopulation: 600,
        reportedRisk: 'IMMEDIATE',
      });

    expect(recalcRes.status).toBe(200);
    const updated = recalcRes.body.data.incident;
    // Other (35) + SEVERE (+20) = 55 => 0.35*55 + 0.25*100 + 0.20*95 + 0.10*0 + 0.10*20
    // = 19.25 + 25 + 19 + 0 + 2 = 65.25 => 65 (HIGH)
    expect(updated.priorityScore).toBe(65);
    expect(updated.priorityLevel).toBe('HIGH');
    expect(updated.priorityBreakdown.factors.affectedPopulation).toBe(100);
    expect(updated.priorityBreakdown.explanation).toContain('65/100 (HIGH)');

    const activities = await IncidentActivity.find({
      incidentId,
      actionType: 'PRIORITY_UPDATED',
    });
    expect(activities).toHaveLength(1);
  });

  it('ranks eligible field workers using DB workload without auto-assigning', async () => {
    const { adminToken, citizenAToken, workerElectricId, workerGeneralId } =
      await setupDatabaseActors();

    const createRes = await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${citizenAToken}`)
      .send({
        title: 'Flickering street lighting near North Depot',
        description: 'Multiple streetlights flickering along the main road.',
        category: 'Streetlight Failure',
        address: '100 North Rd',
        latitude: 28.6139,
        longitude: 77.209,
      });
    const incidentId = createRes.body.data.incident._id;

    // Citizen cannot request worker recommendations
    expect(
      (
        await request(app)
          .get(`/api/assignments/recommend/${incidentId}`)
          .set('Authorization', `Bearer ${citizenAToken}`)
      ).status
    ).toBe(403);

    const recRes = await request(app)
      .get(`/api/assignments/recommend/${incidentId}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(recRes.status).toBe(200);
    const { recommendations, totalEligibleWorkers } = recRes.body.data;
    // Offduty worker excluded => only 2 eligible
    expect(totalEligibleWorkers).toBe(2);
    expect(recommendations[0].worker._id).toBe(workerElectricId);
    expect(recommendations[1].worker._id).toBe(workerGeneralId);
    expect(recommendations[0].totalScore).toBeGreaterThan(recommendations[1].totalScore);
    expect(recommendations[0].explanation).toContain('Skills');

    // Confirm incident was NOT auto-assigned
    const stored = await Incident.findById(incidentId);
    expect(stored.assignedWorkerId).toBeNull();
    expect(stored.status).toBe('SUBMITTED');
  });
});
