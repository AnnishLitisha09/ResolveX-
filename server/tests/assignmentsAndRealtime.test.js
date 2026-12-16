import http from 'node:http';
import { PassThrough } from 'node:stream';
import { io as ioClient } from 'socket.io-client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cloudinary } from '../src/config/cloudinary.js';
import { Assignment } from '../src/models/Assignment.model.js';
import { Incident } from '../src/models/Incident.model.js';
import { Notification } from '../src/models/Notification.model.js';
import { seedInitialAdmin } from '../src/scripts/seedAdmin.js';
import { initSocketServer } from '../src/sockets/index.js';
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
    phone: '+15550001111',
  });
  const citizenB = await request(app).post('/api/auth/register').send({
    fullName: 'Citizen B',
    email: 'citizenb@example.com',
    password: 'Password123',
    phone: '+15550002222',
  });

  const workerA = await request(app)
    .post('/api/admin/field-workers')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      fullName: 'Worker Alpha',
      email: 'workera@resolvex.test',
      password: 'WorkerPassword1',
      skills: ['electrical'],
    });
  const workerB = await request(app)
    .post('/api/admin/field-workers')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      fullName: 'Worker Beta',
      email: 'workerb@resolvex.test',
      password: 'WorkerPassword1',
      skills: ['plumbing'],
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
    adminId: adminLogin.body.data.user._id,
    adminToken,
    citizenAId: citizenA.body.data.user._id,
    citizenAToken: citizenA.body.data.token,
    citizenBToken: citizenB.body.data.token,
    workerAId: workerA.body.data.user._id,
    workerAToken: workerALogin.body.data.token,
    workerBId: workerB.body.data.user._id,
    workerBToken: workerBLogin.body.data.token,
  };
}

describe('Assignment Workflow, Notifications & Real-Time Socket.IO', () => {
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

  it('enforces assignment authorization, worker acceptance/rejection, invalid transitions, and evidence uploads', async () => {
    const { adminToken, citizenAToken, workerAId, workerAToken, workerBToken } =
      await setupActors();

    vi.spyOn(cloudinary.uploader, 'upload_stream').mockImplementation((_opts, cb) => {
      const stream = new PassThrough();
      stream.on('finish', () => {
        cb(null, {
          secure_url: 'https://res.cloudinary.com/demo/image/upload/v1/resolvex/evidence.png',
          public_id: `resolvex/incidents/ev-${Date.now()}-${Math.random()}`,
        });
      });
      return stream;
    });

    const incRes = await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${citizenAToken}`)
      .send({
        title: 'Streetlight outage near Station',
        description: 'Three poles out along the pedestrian approach.',
        category: 'Streetlight Failure',
        address: '10 Station Rd',
        latitude: 28.6139,
        longitude: 77.209,
      });
    const incidentId = incRes.body.data.incident._id;

    // 1. Only admins can create assignments
    const citizenAssignAttempt = await request(app)
      .post('/api/assignments')
      .set('Authorization', `Bearer ${citizenAToken}`)
      .send({ incidentId, workerId: workerAId });
    expect(citizenAssignAttempt.status).toBe(403);

    const workerAssignAttempt = await request(app)
      .post('/api/assignments')
      .set('Authorization', `Bearer ${workerAToken}`)
      .send({ incidentId, workerId: workerAId });
    expect(workerAssignAttempt.status).toBe(403);

    // 2. Admin assigns Worker A
    const assignRes = await request(app)
      .post('/api/assignments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ incidentId, workerId: workerAId, notes: 'Inspect transformer box.' });
    expect(assignRes.status).toBe(201);
    const assignmentId = assignRes.body.data.assignment._id;
    expect(assignRes.body.data.assignment.status).toBe('ASSIGNED');

    // 3. Worker B cannot view, accept, reject, or update Worker A's assignment
    expect(
      (
        await request(app)
          .get(`/api/assignments/${assignmentId}`)
          .set('Authorization', `Bearer ${workerBToken}`)
      ).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .patch(`/api/assignments/${assignmentId}/accept`)
          .set('Authorization', `Bearer ${workerBToken}`)
      ).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .patch(`/api/assignments/${assignmentId}/reject`)
          .set('Authorization', `Bearer ${workerBToken}`)
          .send({ rejectionReason: 'Not my zone' })
      ).status
    ).toBe(403);

    // 4. Worker A rejects assignment with reason -> incident returns to UNDER_REVIEW
    const rejectRes = await request(app)
      .patch(`/api/assignments/${assignmentId}/reject`)
      .set('Authorization', `Bearer ${workerAToken}`)
      .send({ rejectionReason: 'Missing aerial lift equipment' });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data.assignment.status).toBe('REJECTED');
    expect(rejectRes.body.data.assignment.rejectionReason).toBe('Missing aerial lift equipment');

    const incidentAfterReject = await Incident.findById(incidentId);
    expect(incidentAfterReject.status).toBe('UNDER_REVIEW');
    expect(incidentAfterReject.assignedWorkerId).toBeNull();

    // 5. Admin re-assigns Worker A -> Worker A accepts -> invalid jump straight to COMPLETED blocked
    const reassignRes = await request(app)
      .post('/api/assignments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ incidentId, workerId: workerAId, notes: 'Lift equipment arranged.' });
    const assignment2Id = reassignRes.body.data.assignment._id;

    // Cannot jump from ASSIGNED -> IN_PROGRESS or COMPLETED before accepting
    const skipAcceptRes = await request(app)
      .patch(`/api/assignments/${assignment2Id}/status`)
      .set('Authorization', `Bearer ${workerAToken}`)
      .send({ status: 'IN_PROGRESS' });
    expect(skipAcceptRes.status).toBe(400);

    // Accept assignment
    const acceptRes = await request(app)
      .patch(`/api/assignments/${assignment2Id}/accept`)
      .set('Authorization', `Bearer ${workerAToken}`);
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.data.assignment.status).toBe('ACCEPTED');
    expect(acceptRes.body.data.assignment.acceptedAt).toBeTruthy();

    // Rejecting AFTER acceptance is blocked
    const lateReject = await request(app)
      .patch(`/api/assignments/${assignment2Id}/reject`)
      .set('Authorization', `Bearer ${workerAToken}`)
      .send({ rejectionReason: 'Changed mind' });
    expect(lateReject.status).toBe(400);

    // Cannot jump ACCEPTED -> COMPLETED
    const skipInProgress = await request(app)
      .patch(`/api/assignments/${assignment2Id}/status`)
      .set('Authorization', `Bearer ${workerAToken}`)
      .send({ status: 'COMPLETED' });
    expect(skipInProgress.status).toBe(400);

    // 6. ACCEPTED -> IN_PROGRESS with before evidence
    const startRes = await request(app)
      .patch(`/api/assignments/${assignment2Id}/status`)
      .set('Authorization', `Bearer ${workerAToken}`)
      .field('status', 'IN_PROGRESS')
      .field('notes', 'Opened pole inspection hatch.')
      .field('evidencePhase', 'before')
      .attach('images', VALID_PNG_HEADER, { filename: 'before.png', contentType: 'image/png' });
    expect(startRes.status).toBe(200);
    expect(startRes.body.data.assignment.status).toBe('IN_PROGRESS');
    expect(startRes.body.data.assignment.beforeImages).toHaveLength(1);

    // 7. IN_PROGRESS -> COMPLETED with after evidence
    const completeRes = await request(app)
      .patch(`/api/assignments/${assignment2Id}/status`)
      .set('Authorization', `Bearer ${workerAToken}`)
      .field('status', 'COMPLETED')
      .field('notes', 'Replaced fuse and verified lamps.')
      .field('evidencePhase', 'after')
      .attach('images', VALID_PNG_HEADER, { filename: 'after.png', contentType: 'image/png' });
    expect(completeRes.status).toBe(200);
    expect(completeRes.body.data.assignment.status).toBe('COMPLETED');
    expect(completeRes.body.data.assignment.afterImages).toHaveLength(1);
    expect(completeRes.body.data.assignment.completedAt).toBeTruthy();

    const resolvedIncident = await Incident.findById(incidentId);
    expect(resolvedIncident.status).toBe('RESOLVED');
    expect(resolvedIncident.resolutionImages).toHaveLength(1);

    // Verify assignment listing & counts
    const listRes = await request(app)
      .get('/api/assignments/my')
      .set('Authorization', `Bearer ${workerAToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.counts.byStatus.COMPLETED).toBe(1);
    expect(listRes.body.data.counts.byStatus.REJECTED).toBe(1);
  });

  it('persists notifications and supports unread count, mark read, and mark all read', async () => {
    const { adminToken, citizenAToken, citizenBToken, workerAId, workerAToken } =
      await setupActors();

    const incRes = await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${citizenAToken}`)
      .send({
        title: 'Water pipe leak on Oak',
        description: 'Water spraying onto sidewalk.',
        category: 'Water Leakage',
        address: '45 Oak St',
        latitude: 28.62,
        longitude: 77.21,
      });
    const incidentId = incRes.body.data.incident._id;

    // Admin received INCIDENT_SUBMITTED notification
    const adminNotifs = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminNotifs.status).toBe(200);
    expect(adminNotifs.body.data.unreadCount).toBe(1);
    const notifId = adminNotifs.body.data.notifications[0]._id;

    // Citizen B cannot mark Admin's notification read
    expect(
      (
        await request(app)
          .patch(`/api/notifications/${notifId}/read`)
          .set('Authorization', `Bearer ${citizenBToken}`)
      ).status
    ).toBe(403);

    // Admin assigns worker -> Worker receives ASSIGNMENT_CREATED notification
    await request(app)
      .post('/api/assignments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ incidentId, workerId: workerAId });

    const workerUnread = await request(app)
      .get('/api/notifications/unread-count')
      .set('Authorization', `Bearer ${workerAToken}`);
    expect(workerUnread.body.data.unreadCount).toBe(1);

    // Admin marks single notification as read
    const markOne = await request(app)
      .patch(`/api/notifications/${notifId}/read`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(markOne.status).toBe(200);
    expect(markOne.body.data.notification.isRead).toBe(true);

    // Worker marks all read
    const markAll = await request(app)
      .patch('/api/notifications/read-all')
      .set('Authorization', `Bearer ${workerAToken}`);
    expect(markAll.status).toBe(200);
    expect(markAll.body.data.unreadCount).toBe(0);

    const persisted = await Notification.findById(notifId);
    expect(persisted.isRead).toBe(true);
  });

  it('enforces socket auth, blocks unauthorized room joins, omits PII, and delivers real-time updates across sessions', async () => {
    const {
      adminToken,
      citizenAToken,
      citizenBToken,
      workerAId,
      workerAToken,
      workerBToken,
    } = await setupActors();

    const httpServer = http.createServer(app);
    const io = initSocketServer(httpServer);
    await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    const url = `http://127.0.0.1:${httpServer.address().port}`;

    // 1. Unauthenticated socket rejected
    const unauthSocket = ioClient(url, { transports: ['websocket'], reconnection: false });
    const unauthErr = await new Promise((resolve) => {
      unauthSocket.on('connect_error', (err) => resolve(err.message));
    });
    expect(unauthErr).toBe('Authentication required');
    unauthSocket.close();

    // Connect separate sessions for Admin, Citizen A, Citizen B, Worker A, Worker B
    const connectClient = async (token) => {
      const sock = ioClient(url, {
        transports: ['websocket'],
        auth: { token },
        reconnection: false,
      });
      await new Promise((resolve) => sock.on('connect', resolve));
      return sock;
    };

    const [adminSock, citizenASock, citizenBSock, workerASock, workerBSock] = await Promise.all([
      connectClient(adminToken),
      connectClient(citizenAToken),
      connectClient(citizenBToken),
      connectClient(workerAToken),
      connectClient(workerBToken),
    ]);

    try {
      // 2. Citizen A submits incident -> Admin session receives incident:created, dashboard:refresh, notification:new (no citizen email/phone!)
      const adminCreatedPromise = new Promise((resolve) => adminSock.once('incident:created', resolve));
      const adminRefreshPromise = new Promise((resolve) => adminSock.once('dashboard:refresh', resolve));
      const adminNotifPromise = new Promise((resolve) => adminSock.once('notification:new', resolve));

      const incRes = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${citizenAToken}`)
        .send({
          title: 'Live Multi-Session Incident',
          description: 'Testing real-time socket propagation across sessions.',
          category: 'Public Safety',
          address: '500 Live Plaza',
          latitude: 28.6139,
          longitude: 77.209,
        });
      const incidentId = incRes.body.data.incident._id;

      const [createdPayload, refreshPayload, notifPayload] = await Promise.all([
        adminCreatedPromise,
        adminRefreshPromise,
        adminNotifPromise,
      ]);

      expect(createdPayload.incident._id).toBe(incidentId);
      expect(JSON.stringify(createdPayload)).not.toContain('citizena@example.com');
      expect(JSON.stringify(createdPayload)).not.toContain('+15550001111');
      expect(refreshPayload.reason).toBe('incident:created');
      expect(notifPayload.notification.type).toBe('INCIDENT_SUBMITTED');

      // 3. Unauthorized room access blocked for Citizen B and unassigned Worker B
      const citizenBJoinAck = await new Promise((resolve) =>
        citizenBSock.emit('incident:join', incidentId, resolve)
      );
      expect(citizenBJoinAck.ok).toBe(false);

      const workerBJoinAck = await new Promise((resolve) =>
        workerBSock.emit('incident:join', incidentId, resolve)
      );
      expect(workerBJoinAck.ok).toBe(false);

      // Citizen A CAN join their own incident room
      const citizenAJoinAck = await new Promise((resolve) =>
        citizenASock.emit('incident:join', incidentId, resolve)
      );
      expect(citizenAJoinAck.ok).toBe(true);

      // 4. Admin assigns Worker A -> Worker A receives incident:assigned and notification:new
      const workerAssignedPromise = new Promise((resolve) =>
        workerASock.once('incident:assigned', resolve)
      );
      const workerNotifPromise = new Promise((resolve) =>
        workerASock.once('notification:new', resolve)
      );

      const assignRes = await request(app)
        .post('/api/assignments')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ incidentId, workerId: workerAId });
      const assignmentId = assignRes.body.data.assignment._id;

      const [assignedEvent, workerNotif] = await Promise.all([
        workerAssignedPromise,
        workerNotifPromise,
      ]);
      expect(assignedEvent.incident._id).toBe(incidentId);
      expect(workerNotif.notification.type).toBe('ASSIGNMENT_CREATED');

      // 5. Admin escalates priority -> Admin receives incident:escalated
      const escalatedPromise = new Promise((resolve) =>
        adminSock.once('incident:escalated', resolve)
      );
      await request(app)
        .post(`/api/intelligence/priority/${incidentId}/recalculate`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ impactLevel: 'SEVERE', affectedPopulation: 600, reportedRisk: 'IMMEDIATE' });
      const escalatedEvent = await escalatedPromise;
      expect(escalatedEvent.incident.priorityLevel).toBe('CRITICAL');

      // 6. Worker accepts & starts work -> Citizen A and Admin receive incident:updated
      await request(app)
        .patch(`/api/assignments/${assignmentId}/accept`)
        .set('Authorization', `Bearer ${workerAToken}`);

      const citizenUpdatePromise = new Promise((resolve) =>
        citizenASock.once('incident:updated', resolve)
      );
      const adminUpdatePromise = new Promise((resolve) =>
        adminSock.once('incident:updated', resolve)
      );

      await request(app)
        .patch(`/api/assignments/${assignmentId}/status`)
        .set('Authorization', `Bearer ${workerAToken}`)
        .send({ status: 'IN_PROGRESS', notes: 'Working on site now.' });

      const [citizenEvt, adminEvt] = await Promise.all([
        citizenUpdatePromise,
        adminUpdatePromise,
      ]);
      expect(citizenEvt.incident.status).toBe('IN_PROGRESS');
      expect(adminEvt.incident.status).toBe('IN_PROGRESS');
    } finally {
      adminSock.close();
      citizenASock.close();
      citizenBSock.close();
      workerASock.close();
      workerBSock.close();
      io.close();
      await new Promise((resolve) => httpServer.close(resolve));
    }
  });
});
