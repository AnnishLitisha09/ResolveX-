import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import {
  Assignment,
  Department,
  EscalationRecord,
  Incident,
  IncidentSla,
  Notification,
  SlaPolicy,
  User,
} from '../src/models/index.js';
import { seedInitialAdmin } from '../src/scripts/seedAdmin.js';
import {
  calculateSlaDeadlines,
  runSlaEscalationCheck,
  syncIncidentSla,
} from '../src/services/sla.service.js';
import {
  clearDatabase,
  startInMemoryMongo,
  stopInMemoryMongo,
} from './helpers/mongoMemory.js';

async function registerCitizenAndGetToken(email = 'citizen.sla@example.com') {
  const res = await request(app).post('/api/auth/register').send({
    fullName: 'SLA Citizen',
    email,
    password: 'Password123',
    phone: '+15550001111',
  });
  return { token: res.body.data.token, user: res.body.data.user };
}

async function createAndLoginAdmin() {
  await seedInitialAdmin({
    fullName: 'SLA Admin',
    email: 'admin.sla@resolvex.local',
    password: 'AdminPassword123!',
    phone: '+15550002222',
  });
  const loginRes = await request(app).post('/api/auth/login').send({
    email: 'admin.sla@resolvex.local',
    password: 'AdminPassword123!',
  });
  return { token: loginRes.body.data.token, user: loginRes.body.data.user };
}

async function createWorkerViaAdmin(adminToken, email = 'worker.sla@resolvex.local') {
  const res = await request(app)
    .post('/api/admin/field-workers')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      fullName: 'SLA Worker',
      email,
      password: 'WorkerPassword123!',
      phone: '+15550003333',
      skills: ['Water Leakage', 'Road Damage'],
    });
  const loginRes = await request(app).post('/api/auth/login').send({
    email,
    password: 'WorkerPassword123!',
  });
  return { token: loginRes.body.data.token, user: res.body.data.user };
}

describe('SLA Deadlines, Escalation Engine, Analytics Aggregation & Map API', () => {
  beforeAll(async () => {
    await startInMemoryMongo();
  });

  afterEach(async () => {
    await clearDatabase();
  });

  afterAll(async () => {
    await stopInMemoryMongo();
  });

  it('calculates distinct UTC response and resolution deadlines per priority', () => {
    const base = new Date('2026-12-16T00:00:00.000Z');

    const critical = calculateSlaDeadlines({ priorityLevel: 'CRITICAL', createdAt: base });
    expect(critical.responseDeadline.toISOString()).toBe('2026-12-16T01:00:00.000Z');
    expect(critical.resolutionDeadline.toISOString()).toBe('2026-12-16T04:00:00.000Z');

    const high = calculateSlaDeadlines({ priorityLevel: 'HIGH', createdAt: base });
    expect(high.responseDeadline.toISOString()).toBe('2026-12-16T03:00:00.000Z');
    expect(high.resolutionDeadline.toISOString()).toBe('2026-12-16T12:00:00.000Z');

    const medium = calculateSlaDeadlines({ priorityLevel: 'MEDIUM', createdAt: base });
    expect(medium.responseDeadline.toISOString()).toBe('2026-12-16T06:00:00.000Z');
    expect(medium.resolutionDeadline.toISOString()).toBe('2026-12-17T00:00:00.000Z');

    const low = calculateSlaDeadlines({ priorityLevel: 'LOW', createdAt: base });
    expect(low.responseDeadline.toISOString()).toBe('2026-12-16T12:00:00.000Z');
    expect(low.resolutionDeadline.toISOString()).toBe('2026-12-19T00:00:00.000Z');
  });

  it('triggers 75% warning, 100% overdue, 125% escalation idempotently and excludes completed/cancelled incidents', async () => {
    const admin = await createAndLoginAdmin();
    const citizen = await registerCitizenAndGetToken();

    // Critical Public Safety incident: 4h resolution deadline -> 75%=3h, 100%=4h, 125%=5h
    const createdRes = await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${citizen.token}`)
      .field('title', 'Critical water main explosion downtown')
      .field('description', 'Severe main pipeline rupture flooding main avenue.')
      .field('category', 'Public Safety')
      .field('address', 'Main Ave Sector 1')
      .field('latitude', '28.6139')
      .field('longitude', '77.2090')
      .field('impactLevel', 'SEVERE')
      .field('affectedPopulation', '600')
      .field('reportedRisk', 'IMMEDIATE');

    expect(createdRes.status).toBe(201);
    const incidentId = createdRes.body.data.incident._id;
    const incDoc = await Incident.findById(incidentId);
    expect(incDoc.priorityLevel).toBe('CRITICAL');

    const createdAt = incDoc.createdAt;
    // Also create a RESOLVED and a REJECTED incident with old createdAt to verify exclusion
    const resolvedInc = await Incident.create({
      title: 'Already Resolved Incident',
      description: 'Completed previously and should never escalate.',
      category: 'Road Damage',
      location: { address: 'Oak St', latitude: 28.62, longitude: 77.21 },
      citizenId: citizen.user._id,
      priorityScore: 85,
      priorityLevel: 'CRITICAL',
      status: 'RESOLVED',
      resolvedAt: new Date(createdAt.getTime() + 60 * 60 * 1000),
      slaDeadline: new Date(createdAt.getTime() + 4 * 60 * 60 * 1000),
    });
    await syncIncidentSla(resolvedInc);

    const rejectedInc = await Incident.create({
      title: 'Cancelled Duplicate Incident',
      description: 'Cancelled incident should remain excluded.',
      category: 'Other',
      location: { address: 'Pine St', latitude: 28.63, longitude: 77.22 },
      citizenId: citizen.user._id,
      priorityScore: 82,
      priorityLevel: 'CRITICAL',
      status: 'REJECTED',
      slaDeadline: new Date(createdAt.getTime() + 4 * 60 * 60 * 1000),
    });
    await syncIncidentSla(rejectedInc);

    // Clear submission notification so we only count SLA notifications below
    await Notification.deleteMany({});

    // At +3h10m (79%): triggers 75% warning only
    const at79 = new Date(createdAt.getTime() + (3 * 60 + 10) * 60 * 1000);
    const run1 = await runSlaEscalationCheck({ now: at79, triggeredBy: 'test_79' });
    expect(run1.warningsTriggered).toBe(1);
    expect(run1.overdueMarked).toBe(0);
    expect(run1.escalationsTriggered).toBe(0);

    // Repeat at +3h15m: idempotent -> 0 duplicate warnings/notifications
    const run1Repeat = await runSlaEscalationCheck({
      now: new Date(createdAt.getTime() + (3 * 60 + 15) * 60 * 1000),
      triggeredBy: 'test_repeat',
    });
    expect(run1Repeat.warningsTriggered).toBe(0);
    expect(await Notification.countDocuments({ type: 'SLA_WARNING' })).toBe(1);

    // At +4h15m (106%): triggers 100% overdue only
    const at106 = new Date(createdAt.getTime() + (4 * 60 + 15) * 60 * 1000);
    const run2 = await runSlaEscalationCheck({ now: at106, triggeredBy: 'test_106' });
    expect(run2.warningsTriggered).toBe(0);
    expect(run2.overdueMarked).toBe(1);
    expect(run2.escalationsTriggered).toBe(0);

    const overdueDoc = await Incident.findById(incidentId);
    expect(overdueDoc.isOverdue).toBe(true);

    // At +5h15m (131%): triggers 125% escalation
    const at131 = new Date(createdAt.getTime() + (5 * 60 + 15) * 60 * 1000);
    const run3 = await runSlaEscalationCheck({ now: at131, triggeredBy: 'test_131' });
    expect(run3.escalationsTriggered).toBe(1);

    // Repeat at +6h: duplicate escalation prevention
    const run3Repeat = await runSlaEscalationCheck({
      now: new Date(createdAt.getTime() + 6 * 60 * 60 * 1000),
      triggeredBy: 'test_repeat_150',
    });
    expect(run3Repeat.warningsTriggered).toBe(0);
    expect(run3Repeat.overdueMarked).toBe(0);
    expect(run3Repeat.escalationsTriggered).toBe(0);

    const finalInc = await Incident.findById(incidentId);
    expect(finalInc.escalationLevel).toBe(1);

    const slaRecords = await IncidentSla.find({});
    expect(slaRecords).toHaveLength(3);
    const escalations = await EscalationRecord.find({});
    expect(escalations).toHaveLength(3); // 1 warning, 1 overdue, 1 escalated for the open incident only

    // Verify Admin SLA APIs return real data
    const overviewRes = await request(app)
      .get('/api/sla/overview')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.data.policies).toHaveLength(4);
    expect(overviewRes.body.data.summary.escalated).toBe(1);

    const overdueRes = await request(app)
      .get('/api/sla/overdue')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(overdueRes.status).toBe(200);
    expect(overdueRes.body.data.items).toHaveLength(1);

    const historyRes = await request(app)
      .get('/api/sla/escalations')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.data.items).toHaveLength(3);
  });

  it('aggregates analytics overview & trends and excludes invalid coordinates from /api/incidents/map', async () => {
    const admin = await createAndLoginAdmin();
    const citizen1 = await registerCitizenAndGetToken('c1.map@example.com');
    const citizen2 = await registerCitizenAndGetToken('c2.map@example.com');
    const worker = await createWorkerViaAdmin(admin.token);

    // Valid incident 1 (citizen 1)
    const valid1 = await Incident.create({
      title: 'Valid Road Pin',
      description: 'Valid coordinates on Janpath road.',
      category: 'Road Damage',
      location: { address: 'Janpath', latitude: 28.6219, longitude: 77.2183 },
      citizenId: citizen1.user._id,
      priorityScore: 84,
      priorityLevel: 'CRITICAL',
      status: 'IN_PROGRESS',
      isOverdue: true,
      assignedWorkerId: worker.user._id,
      slaDeadline: new Date(Date.now() - 3600000),
    });

    // Valid resolved incident 2 (citizen 2)
    const createdAt = new Date('2026-12-10T10:00:00.000Z');
    const resolvedAt = new Date('2026-12-10T16:00:00.000Z');
    await Incident.create({
      title: 'Valid Water Resolved Pin',
      description: 'Valid coordinates fixed in 6h.',
      category: 'Water Leakage',
      location: { address: 'Lodhi', latitude: 28.5918, longitude: 77.2239 },
      citizenId: citizen2.user._id,
      priorityScore: 65,
      priorityLevel: 'HIGH',
      status: 'RESOLVED',
      resolvedAt,
      createdAt,
      slaDeadline: new Date('2026-12-10T22:00:00.000Z'),
    });

    // Invalid coordinates incident inserted directly in collection (lat=150) — must be excluded from /map
    await Incident.collection.insertOne({
      title: 'Corrupted Latitude Pin',
      description: 'Should be filtered out of map markers.',
      category: 'Other',
      location: { address: 'Invalid', latitude: 150, longitude: 77.2 },
      citizenId: citizen1.user._id,
      priorityScore: 30,
      priorityLevel: 'LOW',
      status: 'SUBMITTED',
      reportCount: 1,
      slaDeadline: new Date(Date.now() + 72 * 3600000),
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // Admin sees both valid pins on map, excludes invalid 150 lat
    const adminMapRes = await request(app)
      .get('/api/incidents/map')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(adminMapRes.status).toBe(200);
    expect(adminMapRes.body.data.incidents).toHaveLength(2);
    expect(adminMapRes.body.data.incidents.map((i) => i.title)).not.toContain(
      'Corrupted Latitude Pin'
    );

    // Citizen 1 only sees their own valid pin (1 pin, not citizen 2's pin or corrupted pin)
    const citizenMapRes = await request(app)
      .get('/api/incidents/map')
      .set('Authorization', `Bearer ${citizen1.token}`);
    expect(citizenMapRes.status).toBe(200);
    expect(citizenMapRes.body.data.incidents).toHaveLength(1);
    expect(citizenMapRes.body.data.incidents[0]._id).toBe(valid1._id.toString());

    // Analytics overview & weekly trends
    const overviewRes = await request(app)
      .get('/api/analytics/overview')
      .set('Authorization', `Bearer ${admin.token}`);
    if (overviewRes.status !== 200) {
      throw new Error(`Analytics 500 body: ${JSON.stringify(overviewRes.body)}`);
    }
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.data.summary).toMatchObject({
      totalIncidents: 3,
      openIncidents: 2,
      criticalIncidents: 1,
      overdueIncidents: 1,
      resolvedIncidents: 1,
      avgResolutionHours: 6,
    });
    expect(overviewRes.body.data.departmentPerformance.length).toBeGreaterThanOrEqual(2);
    expect(overviewRes.body.data.workerWorkload).toHaveLength(1);

    const trendsRes = await request(app)
      .get('/api/analytics/trends?granularity=weekly&startDate=2026-12-01&endDate=2026-12-31')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(trendsRes.status).toBe(200);
    expect(trendsRes.body.data.granularity).toBe('weekly');
    expect(trendsRes.body.data.series.length).toBeGreaterThanOrEqual(1);
  });

  it('enforces authorization, policy validation, and rejects invalid requests with proper HTTP status codes', async () => {
    const admin = await createAndLoginAdmin();
    const citizen = await registerCitizenAndGetToken('authcheck@example.com');

    // Unauthenticated -> 401
    const unauthRes = await request(app).get('/api/sla/overview');
    expect(unauthRes.status).toBe(401);

    // Citizen accessing admin SLA/analytics -> 403
    const forbiddenSla = await request(app)
      .get('/api/sla/overview')
      .set('Authorization', `Bearer ${citizen.token}`);
    expect(forbiddenSla.status).toBe(403);

    const forbiddenAnalytics = await request(app)
      .get('/api/analytics/overview')
      .set('Authorization', `Bearer ${citizen.token}`);
    expect(forbiddenAnalytics.status).toBe(403);

    // Invalid SLA policy update (responseHours > resolutionHours) -> 400
    await SlaPolicy.findOne(); // seeded if needed
    const badPolicy = await request(app)
      .patch('/api/sla/policies/CRITICAL')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ responseHours: 10, resolutionHours: 4 });
    expect(badPolicy.status).toBe(400);

    // NoSQL operator injection attempt in login -> sanitized & 400 validation error
    const mongoInjectionAttempt = await request(app)
      .post('/api/auth/login')
      .send({ email: { $ne: '' }, password: { $gt: '' } });
    expect(mongoInjectionAttempt.status).toBe(400);
  });

  it('enforces Department reference, deduplicated skills/dismissals, resolvedAt order, and assignment department matching', async () => {
    const [deptWater, deptRoads] = await Promise.all([
      Department.create({ name: 'Water Supply', code: 'WATER', categories: ['Water Leakage'] }),
      Department.create({ name: 'Road Works', code: 'ROADS', categories: ['Road Damage'] }),
    ]);

    const worker = await User.create({
      fullName: 'Schema Worker',
      email: 'schema.worker@example.com',
      passwordHash: 'hashed-password-placeholder',
      role: 'FIELD_WORKER',
      phone: '+15551234567',
      departmentId: deptWater._id,
      skills: ['Water Leakage', 'water leakage', 'Drainage'],
    });
    expect(worker.skills).toEqual(['Water Leakage', 'Drainage']);

    const admin = await User.create({
      fullName: 'Roads Admin',
      email: 'schema.admin@example.com',
      passwordHash: 'hashed-password-placeholder',
      role: 'DEPARTMENT_ADMIN',
      departmentId: deptRoads._id,
    });

    const dupRef = new Incident({
      title: 'Duplicate Ref Target',
      description: 'Valid target incident for dismissal deduplication.',
      category: 'Road Damage',
      location: { address: 'Test Lane', latitude: 28.61, longitude: 77.21 },
      citizenId: worker._id,
      slaDeadline: new Date(Date.now() + 86400000),
    });
    await dupRef.save();

    const createdAt = new Date('2026-12-16T10:00:00.000Z');
    const inc = await Incident.create({
      title: 'Valid Incident Record',
      description: 'Checks resolvedAt >= createdAt and dismissal dedup.',
      category: 'Road Damage',
      location: { address: 'Main St', latitude: 28.62, longitude: 77.22 },
      citizenId: worker._id,
      slaDeadline: new Date('2026-12-17T10:00:00.000Z'),
      dismissedDuplicates: [dupRef._id, dupRef._id],
      createdAt,
    });
    expect(inc.dismissedDuplicates).toHaveLength(1);

    inc.resolvedAt = new Date('2026-12-16T08:00:00.000Z');
    await expect(inc.save()).rejects.toThrow(/resolvedAt cannot be earlier/i);

    await expect(
      Assignment.create({
        incidentId: inc._id,
        workerId: worker._id,
        assignedBy: admin._id,
      })
    ).rejects.toThrow(/same department/i);
  });
});
