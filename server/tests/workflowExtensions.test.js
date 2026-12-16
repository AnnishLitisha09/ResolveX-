import http from 'node:http';
import { PassThrough } from 'node:stream';
import request from 'supertest';
import { io as ioClient } from 'socket.io-client';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cloudinary } from '../src/config/cloudinary.js';
import { seedInitialAdmin } from '../src/scripts/seedAdmin.js';
import { initSocketServer } from '../src/sockets/index.js';
import { Report } from '../src/models/Report.model.js';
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

async function setupActors() {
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

  const workerARes = await request(app)
    .post('/api/admin/field-workers')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      fullName: 'Worker Alpha',
      email: 'workera@resolvex.test',
      password: 'WorkerPassword1',
      skills: ['road repair'],
    });

  const workerBRes = await request(app)
    .post('/api/admin/field-workers')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      fullName: 'Worker Beta',
      email: 'workerb@resolvex.test',
      password: 'WorkerPassword1',
      skills: ['electrical'],
    });

  const workerALogin = await request(app).post('/api/auth/login').send({
    email: 'workera@resolvex.test',
    password: 'WorkerPassword1',
  });
  const workerBLogin = await request(app).post('/api/auth/login').send({
    email: 'workerb@resolvex.test',
    password: 'WorkerPassword1',
  });

  return {
    adminToken,
    citizenAToken: citizenA.body.data.token,
    citizenBToken: citizenB.body.data.token,
    workerAId: workerARes.body.data.user._id,
    workerAToken: workerALogin.body.data.token,
    workerBToken: workerBLogin.body.data.token,
  };
}

describe('Consolidation, Worker Dispatch, Analytics & Socket.IO', () => {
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

  it('keeps duplicate reports separate by default and links them only upon explicit confirmation', async () => {
    const { adminToken, citizenAToken, citizenBToken } = await setupActors();

    const first = await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${citizenAToken}`)
      .send({
        title: 'Deep pothole outside Library',
        description: 'Large pothole damaging tires near the main entrance.',
        category: 'Road Damage',
        address: '10 Library Rd',
        latitude: 28.6139,
        longitude: 77.209,
      });

    expect(first.status).toBe(201);
    const incidentId = first.body.data.incident._id;

    // Second citizen submits same category nearby -> NOT auto-merged, returns duplicateSuggestions
    const second = await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${citizenBToken}`)
      .send({
        title: 'Deep pothole outside Library',
        description: 'Large pothole damaging tires near the main entrance.',
        category: 'Road Damage',
        address: '12 Library Rd',
        latitude: 28.6141,
        longitude: 77.2092,
      });

    expect(second.status).toBe(201);
    const secondId = second.body.data.incident._id;
    expect(secondId).not.toBe(incidentId);
    expect(second.body.data.duplicateSuggestions.map((s) => s.incidentId)).toContain(incidentId);

    // Explicit confirmation links the Report onto the existing Incident
    const confirm = await request(app)
      .post(`/api/intelligence/duplicates/${secondId}/confirm-link`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ targetIncidentId: incidentId });

    expect(confirm.status).toBe(200);
    expect(confirm.body.data.targetIncident.reportCount).toBe(2);

    const reports = await Report.find({ incidentId });
    expect(reports).toHaveLength(2);
  });

  it('executes full admin dispatch and field worker resolution with proof images', async () => {
    const { adminToken, citizenAToken, workerAId, workerAToken, workerBToken } =
      await setupActors();

    vi.spyOn(cloudinary.uploader, 'upload_stream').mockImplementation((_opts, cb) => {
      const stream = new PassThrough();
      stream.on('finish', () => {
        cb(null, {
          secure_url: 'https://res.cloudinary.com/demo/image/upload/v1/resolvex/proof.png',
          public_id: 'resolvex/incidents/proof-1',
        });
      });
      return stream;
    });

    const createRes = await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${citizenAToken}`)
      .send({
        title: 'Burst water main on Elm Street',
        description: 'Water pooling across two lanes of Elm Street.',
        category: 'Water Leakage',
        address: '200 Elm Street',
        latitude: 28.62,
        longitude: 77.21,
      });
    const incidentId = createRes.body.data.incident._id;

    // Assign Worker A
    const assignRes = await request(app)
      .patch(`/api/incidents/${incidentId}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ workerId: workerAId, note: 'Shut off valve and patch main.' });

    expect(assignRes.status).toBe(200);
    expect(assignRes.body.data.incident.status).toBe('ASSIGNED');
    expect(assignRes.body.data.incident.assignedWorkerId._id).toBe(workerAId);

    // Unassigned Worker B cannot view or update
    expect(
      (
        await request(app)
          .get(`/api/incidents/${incidentId}`)
          .set('Authorization', `Bearer ${workerBToken}`)
      ).status
    ).toBe(403);

    expect(
      (
        await request(app)
          .patch(`/api/incidents/${incidentId}/worker-status`)
          .set('Authorization', `Bearer ${workerBToken}`)
          .send({ status: 'IN_PROGRESS' })
      ).status
    ).toBe(403);

    // Worker A lists assigned queue
    const assignedList = await request(app)
      .get('/api/incidents/assigned')
      .set('Authorization', `Bearer ${workerAToken}`);
    expect(assignedList.status).toBe(200);
    expect(assignedList.body.data.incidents).toHaveLength(1);

    // Worker A starts work -> IN_PROGRESS
    const startRes = await request(app)
      .patch(`/api/incidents/${incidentId}/worker-status`)
      .set('Authorization', `Bearer ${workerAToken}`)
      .send({ status: 'IN_PROGRESS', note: 'Arrived on site.' });
    expect(startRes.status).toBe(200);
    expect(startRes.body.data.incident.status).toBe('IN_PROGRESS');

    // Worker A marks RESOLVED with proof image
    const resolveRes = await request(app)
      .patch(`/api/incidents/${incidentId}/worker-status`)
      .set('Authorization', `Bearer ${workerAToken}`)
      .field('status', 'RESOLVED')
      .field('note', 'Replaced ruptured pipe section.')
      .attach('images', VALID_PNG_HEADER, {
        filename: 'repaired.png',
        contentType: 'image/png',
      });
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.data.incident.status).toBe('RESOLVED');
    expect(resolveRes.body.data.incident.resolutionNote).toBe('Replaced ruptured pipe section.');
    expect(resolveRes.body.data.incident.resolutionImages).toHaveLength(1);

    // Worker availability toggle
    const availRes = await request(app)
      .patch('/api/auth/me/availability')
      .set('Authorization', `Bearer ${workerAToken}`)
      .send({ isAvailable: false });
    expect(availRes.status).toBe(200);
    expect(availRes.body.data.user.isAvailable).toBe(false);
  });

  it('returns MongoDB aggregated analytics only for DEPARTMENT_ADMIN', async () => {
    const { adminToken, citizenAToken, workerAToken } = await setupActors();

    await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${citizenAToken}`)
      .send({
        title: 'Dark intersection light',
        description: 'Intersection streetlight completely out since yesterday.',
        category: 'Streetlight Failure',
        address: '5th Ave & Pine',
        latitude: 28.65,
        longitude: 77.25,
      });

    expect(
      (
        await request(app)
          .get('/api/incidents/analytics')
          .set('Authorization', `Bearer ${citizenAToken}`)
      ).status
    ).toBe(403);

    expect(
      (
        await request(app)
          .get('/api/incidents/analytics')
          .set('Authorization', `Bearer ${workerAToken}`)
      ).status
    ).toBe(403);

    const analyticsRes = await request(app)
      .get('/api/incidents/analytics')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.data.summary.total).toBe(1);
    expect(analyticsRes.body.data.byCategory).toEqual([
      { category: 'Streetlight Failure', count: 1 },
    ]);
    expect(analyticsRes.body.data.byStatus).toEqual([{ status: 'SUBMITTED', count: 1 }]);
  });

  it('enforces JWT auth on Socket.IO handshake and delivers real-time incident:created', async () => {
    const { adminToken, citizenAToken } = await setupActors();

    const httpServer = http.createServer(app);
    const io = initSocketServer(httpServer);

    await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    const port = httpServer.address().port;
    const url = `http://127.0.0.1:${port}`;

    // 1. Unauthenticated connection rejected
    const unauthSocket = ioClient(url, { transports: ['websocket'], reconnection: false });
    const unauthErr = await new Promise((resolve) => {
      unauthSocket.on('connect_error', (err) => resolve(err.message));
    });
    expect(unauthErr).toBe('Authentication required');
    unauthSocket.close();

    // 2. Authenticated Admin receives incident:created when Citizen submits report
    const adminSocket = ioClient(url, {
      transports: ['websocket'],
      auth: { token: adminToken },
      reconnection: false,
    });

    await new Promise((resolve) => adminSocket.on('connect', resolve));

    const eventPromise = new Promise((resolve) => {
      adminSocket.on('incident:created', (payload) => resolve(payload));
    });

    await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${citizenAToken}`)
      .send({
        title: 'Live Socket Test Incident',
        description: 'Testing real-time event emission to admin room.',
        category: 'Public Safety',
        address: '1 Live Plaza',
        latitude: 28.68,
        longitude: 77.28,
      });

    const received = await eventPromise;
    expect(received.incident.title).toBe('Live Socket Test Incident');

    adminSocket.close();
    io.close();
    await new Promise((resolve) => httpServer.close(resolve));
  });
});
