import { PassThrough } from 'node:stream';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cloudinary } from '../src/config/cloudinary.js';
import { INCIDENT_STATUSES } from '../src/config/incidentConstants.js';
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

const VALID_PNG_HEADER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

async function createUsersAndTokens() {
  await seedInitialAdmin({
    fullName: 'Chief Admin',
    email: 'admin@resolvex.test',
    password: 'AdminPassword1',
    phone: '+15550000001',
  });

  const adminLogin = await request(app).post('/api/auth/login').send({
    email: 'admin@resolvex.test',
    password: 'AdminPassword1',
  });

  const citizenARes = await request(app).post('/api/auth/register').send({
    fullName: 'Citizen One',
    email: 'citizen1@example.com',
    password: 'Password123',
    phone: '+15550000002',
  });

  const citizenBRes = await request(app).post('/api/auth/register').send({
    fullName: 'Citizen Two',
    email: 'citizen2@example.com',
    password: 'Password123',
    phone: '+15550000003',
  });

  await request(app)
    .post('/api/admin/field-workers')
    .set('Authorization', `Bearer ${adminLogin.body.data.token}`)
    .send({
      fullName: 'Field Worker',
      email: 'worker@resolvex.test',
      password: 'WorkerPassword1',
    });

  const workerLogin = await request(app).post('/api/auth/login').send({
    email: 'worker@resolvex.test',
    password: 'WorkerPassword1',
  });

  return {
    adminToken: adminLogin.body.data.token,
    citizenAToken: citizenARes.body.data.token,
    citizenBToken: citizenBRes.body.data.token,
    workerToken: workerLogin.body.data.token,
  };
}

describe('Incident Reporting & Management Workflow', () => {
  beforeAll(async () => {
    await startInMemoryMongo();
  });

  beforeEach(async () => {
    await clearDatabase();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await stopInMemoryMongo();
  });

  it('creates an Incident, separate Report, and Activity with Cloudinary evidence and ignores client image URLs', async () => {
    const { citizenAToken } = await createUsersAndTokens();

    const uploadSpy = vi
      .spyOn(cloudinary.uploader, 'upload_stream')
      .mockImplementation((_options, callback) => {
        const stream = new PassThrough();
        stream.on('finish', () => {
          callback(null, {
            secure_url: 'https://res.cloudinary.com/demo/image/upload/v1/resolvex/evidence.png',
            public_id: 'resolvex/incidents/evidence-1',
          });
        });
        return stream;
      });

    const response = await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${citizenAToken}`)
      .field('title', 'Broken streetlight on Pine Street')
      .field('description', 'The streetlight near block 4 has been completely dark for three nights.')
      .field('category', 'Streetlight Failure')
      .field('address', '45 Pine Street')
      .field('latitude', '28.6139')
      .field('longitude', '77.2090')
      .field('images', 'https://evil.example.com/spoofed.png')
      .attach('images', VALID_PNG_HEADER, {
        filename: 'lamp.png',
        contentType: 'image/png',
      });

    expect(response.status).toBe(201);
    expect(uploadSpy).toHaveBeenCalledTimes(1);

    const { incident, report, activity } = response.body.data;
    expect(incident.title).toBe('Broken streetlight on Pine Street');
    expect(incident.status).toBe(INCIDENT_STATUSES.SUBMITTED);
    expect(incident.reportCount).toBe(1);
    expect(incident.images).toHaveLength(1);
    expect(incident.images[0].url).toBe(
      'https://res.cloudinary.com/demo/image/upload/v1/resolvex/evidence.png'
    );
    expect(incident.images[0].url).not.toContain('evil.example.com');

    // Verify separate Report and Activity documents in MongoDB
    const storedReports = await Report.find({ incidentId: incident._id });
    expect(storedReports).toHaveLength(1);
    expect(storedReports[0]._id.toString()).toBe(report._id);

    const storedActivities = await IncidentActivity.find({ incidentId: incident._id });
    expect(storedActivities).toHaveLength(1);
    expect(storedActivities[0]._id.toString()).toBe(activity._id);
    expect(storedActivities[0].actionType).toBe('REPORT_SUBMITTED');
  });

  it('validates uploaded image MIME type, magic bytes, and file size', async () => {
    const { citizenAToken } = await createUsersAndTokens();

    // 1. Disallowed MIME type
    const badMimeRes = await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${citizenAToken}`)
      .field('title', 'Water pipe burst near plaza')
      .field('description', 'Major water leakage flooding the main pedestrian walkway.')
      .field('category', 'Water Leakage')
      .field('address', '10 Market Plaza')
      .field('latitude', '28.61')
      .field('longitude', '77.21')
      .attach('images', Buffer.from('%PDF-1.4 fake pdf'), {
        filename: 'doc.pdf',
        contentType: 'application/pdf',
      });

    expect(badMimeRes.status).toBe(400);
    expect(badMimeRes.body.message).toContain('Unsupported file type');

    // 2. Spoofed PNG MIME type with non-PNG bytes
    const spoofedRes = await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${citizenAToken}`)
      .field('title', 'Water pipe burst near plaza')
      .field('description', 'Major water leakage flooding the main pedestrian walkway.')
      .field('category', 'Water Leakage')
      .field('address', '10 Market Plaza')
      .field('latitude', '28.61')
      .field('longitude', '77.21')
      .attach('images', Buffer.from('NOT_A_REAL_PNG_FILE_CONTENT'), {
        filename: 'fake.png',
        contentType: 'image/png',
      });

    expect(spoofedRes.status).toBe(400);
    expect(spoofedRes.body.message).toContain('Invalid image file');

    // 3. Oversized file (> 5 MB)
    const oversizedBuffer = Buffer.concat([VALID_PNG_HEADER, Buffer.alloc(5 * 1024 * 1024 + 100)]);
    const oversizedRes = await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${citizenAToken}`)
      .field('title', 'Water pipe burst near plaza')
      .field('description', 'Major water leakage flooding the main pedestrian walkway.')
      .field('category', 'Water Leakage')
      .field('address', '10 Market Plaza')
      .field('latitude', '28.61')
      .field('longitude', '77.21')
      .attach('images', oversizedBuffer, {
        filename: 'huge.png',
        contentType: 'image/png',
      });

    expect(oversizedRes.status).toBe(400);
    expect(oversizedRes.body.message).toContain('5 MB');
  });

  it('enforces authorization across citizens, workers, and admins', async () => {
    const { adminToken, citizenAToken, citizenBToken, workerToken } = await createUsersAndTokens();

    const createRes = await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${citizenAToken}`)
      .field('title', 'Overflowing garbage bins at Park')
      .field('description', 'Waste has not been collected for five days near the park gate.')
      .field('category', 'Garbage / Waste')
      .field('address', 'East Park Gate')
      .field('latitude', '28.62')
      .field('longitude', '77.22');

    expect(createRes.status).toBe(201);
    const incidentId = createRes.body.data.incident._id;

    // Unauthenticated blocked
    expect((await request(app).get('/api/incidents/my')).status).toBe(401);

    // Citizen B cannot view Citizen A's incident
    const citizenBView = await request(app)
      .get(`/api/incidents/${incidentId}`)
      .set('Authorization', `Bearer ${citizenBToken}`);
    expect(citizenBView.status).toBe(403);

    // Citizen cannot list all admin incidents or update status
    expect(
      (
        await request(app)
          .get('/api/incidents')
          .set('Authorization', `Bearer ${citizenAToken}`)
      ).status
    ).toBe(403);

    expect(
      (
        await request(app)
          .patch(`/api/incidents/${incidentId}/status`)
          .set('Authorization', `Bearer ${citizenAToken}`)
          .send({ status: 'UNDER_REVIEW' })
      ).status
    ).toBe(403);

    // Worker cannot access admin listing
    expect(
      (
        await request(app)
          .get('/api/incidents')
          .set('Authorization', `Bearer ${workerToken}`)
      ).status
    ).toBe(403);

    // Citizen A and Admin CAN view detail
    expect(
      (
        await request(app)
          .get(`/api/incidents/${incidentId}`)
          .set('Authorization', `Bearer ${citizenAToken}`)
      ).status
    ).toBe(200);

    expect(
      (
        await request(app)
          .get(`/api/incidents/${incidentId}`)
          .set('Authorization', `Bearer ${adminToken}`)
      ).status
    ).toBe(200);
  });

  it('supports search, filters, pagination, allowed status transitions, and admin notes', async () => {
    const { adminToken, citizenAToken } = await createUsersAndTokens();

    const payloads = [
      {
        title: 'Severe pothole on Highway 9',
        description: 'Deep asphalt damage causing vehicles to swerve dangerously.',
        category: 'Road Damage',
        address: 'Highway 9 Mile 4',
        latitude: '28.60',
        longitude: '77.20',
      },
      {
        title: 'Blocked storm drain near school',
        description: 'Standing rainwater overflowing onto the crosswalk.',
        category: 'Drainage Problem',
        address: '12 School Road',
        latitude: '28.61',
        longitude: '77.21',
      },
      {
        title: 'Exposed electrical wire on pole',
        description: 'Live cables hanging low near pedestrian sidewalk.',
        category: 'Public Safety',
        address: '88 Main Avenue',
        latitude: '28.63',
        longitude: '77.23',
        impactLevel: 'SEVERE',
        affectedPopulation: 600,
        reportedRisk: 'IMMEDIATE',
      },
    ];

    const createdIds = [];
    for (const item of payloads) {
      const res = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${citizenAToken}`)
        .send(item);
      expect(res.status).toBe(201);
      createdIds.push(res.body.data.incident._id);
    }

    // Citizen filter by category
    const citizenFiltered = await request(app)
      .get('/api/incidents/my?category=Road%20Damage')
      .set('Authorization', `Bearer ${citizenAToken}`);
    expect(citizenFiltered.status).toBe(200);
    expect(citizenFiltered.body.data.incidents).toHaveLength(1);
    expect(citizenFiltered.body.data.incidents[0].category).toBe('Road Damage');

    // Admin search + priority filter + pagination
    const adminSearch = await request(app)
      .get('/api/incidents?search=electrical&priority=CRITICAL')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminSearch.status).toBe(200);
    expect(adminSearch.body.data.incidents).toHaveLength(1);
    expect(adminSearch.body.data.incidents[0].title).toContain('Exposed electrical wire');

    const adminPaged = await request(app)
      .get('/api/incidents?page=1&limit=2')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminPaged.status).toBe(200);
    expect(adminPaged.body.data.incidents).toHaveLength(2);
    expect(adminPaged.body.data.pagination).toMatchObject({
      page: 1,
      limit: 2,
      total: 3,
      totalPages: 2,
    });
    expect(adminPaged.body.data.counts.total).toBe(3);

    // Date filter (today should include all 3; future date should return 0)
    const todayIso = new Date().toISOString().slice(0, 10);
    const dateMatch = await request(app)
      .get(`/api/incidents?startDate=${todayIso}&endDate=${todayIso}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(dateMatch.status).toBe(200);
    expect(dateMatch.body.data.incidents).toHaveLength(3);

    // Invalid status transition rejected (SUBMITTED -> CLOSED)
    const targetId = createdIds[0];
    const badTransition = await request(app)
      .patch(`/api/incidents/${targetId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'CLOSED' });
    expect(badTransition.status).toBe(400);

    // Valid transition SUBMITTED -> UNDER_REVIEW
    const validTransition = await request(app)
      .patch(`/api/incidents/${targetId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'UNDER_REVIEW', note: 'Verified severity and queued for dispatch.' });
    expect(validTransition.status).toBe(200);
    expect(validTransition.body.data.incident.status).toBe('UNDER_REVIEW');

    // Add administrative note
    const noteRes = await request(app)
      .post(`/api/incidents/${targetId}/notes`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ note: 'Requested road crew inspection tomorrow morning.' });
    expect(noteRes.status).toBe(201);

    // Confirm activity history reflects submission + status change + admin note
    const detailRes = await request(app)
      .get(`/api/incidents/${targetId}`)
      .set('Authorization', `Bearer ${citizenAToken}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.activities).toHaveLength(3);
    expect(detailRes.body.data.activities.map((a) => a.actionType)).toEqual([
      'REPORT_SUBMITTED',
      'STATUS_CHANGED',
      'ADMIN_NOTE',
    ]);

    const refreshed = await Incident.findById(targetId);
    expect(refreshed.status).toBe('UNDER_REVIEW');
  });
});
