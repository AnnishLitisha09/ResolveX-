import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ROLES } from '../src/config/roles.js';
import { User } from '../src/models/User.model.js';
import { seedInitialAdmin } from '../src/scripts/seedAdmin.js';
import {
  clearDatabase,
  ensureTestJwtSecret,
  startInMemoryMongo,
  stopInMemoryMongo,
} from './helpers/mongoMemory.js';

ensureTestJwtSecret();
const { default: app } = await import('../src/app.js');

describe('Authentication & Role-Based Access Control', () => {
  beforeAll(async () => {
    await startInMemoryMongo();
  });

  beforeEach(async () => {
    await clearDatabase();
  });

  afterAll(async () => {
    await stopInMemoryMongo();
  });

  const validCitizen = {
    fullName: 'Alice Citizen',
    email: 'Alice.Citizen@Example.COM',
    password: 'StrongPassword1',
    phone: '+1 555 010 1234',
  };

  it('registers a new citizen, hashes password, omits passwordHash, and issues JWT', async () => {
    const response = await request(app).post('/api/auth/register').send(validCitizen);

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
    expect(response.body.data.token).toEqual(expect.any(String));
    expect(response.body.data.user).toMatchObject({
      fullName: 'Alice Citizen',
      email: 'alice.citizen@example.com',
      role: ROLES.CITIZEN,
      phone: '+1 555 010 1234',
      isActive: true,
    });
    expect(response.body.data.user.passwordHash).toBeUndefined();

    const storedUser = await User.findOne({ email: 'alice.citizen@example.com' }).select(
      '+passwordHash'
    );
    expect(storedUser).not.toBeNull();
    expect(storedUser.passwordHash).not.toBe(validCitizen.password);
    expect(storedUser.passwordHash.startsWith('$2')).toBe(true);
  });

  it('prevents public registration as DEPARTMENT_ADMIN or FIELD_WORKER', async () => {
    const adminAttempt = await request(app)
      .post('/api/auth/register')
      .send({ ...validCitizen, role: ROLES.DEPARTMENT_ADMIN });

    expect(adminAttempt.status).toBe(403);
    expect(adminAttempt.body.success).toBe(false);

    const workerAttempt = await request(app)
      .post('/api/auth/register')
      .send({ ...validCitizen, email: 'worker@example.com', role: ROLES.FIELD_WORKER });

    expect(workerAttempt.status).toBe(403);
    expect(workerAttempt.body.success).toBe(false);
  });

  it('rejects duplicate email registration (case-insensitive)', async () => {
    await request(app).post('/api/auth/register').send(validCitizen);

    const duplicate = await request(app)
      .post('/api/auth/register')
      .send({
        ...validCitizen,
        email: '  alice.citizen@example.com ',
      });

    expect(duplicate.status).toBe(409);
    expect(duplicate.body).toMatchObject({
      success: false,
      statusCode: 409,
      message: 'An account with this email already exists',
    });
  });

  it('rejects invalid email during registration', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        ...validCitizen,
        email: 'not-an-email',
      });

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
    expect(response.body.errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'email' })])
    );
  });

  it('rejects weak password during registration', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        ...validCitizen,
        password: 'weak',
      });

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
    expect(response.body.errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'password' })])
    );
  });

  it('logs in a registered user with normalized email and valid password', async () => {
    await request(app).post('/api/auth/register').send(validCitizen);

    const response = await request(app).post('/api/auth/login').send({
      email: 'ALICE.CITIZEN@example.com',
      password: validCitizen.password,
    });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.token).toEqual(expect.any(String));
    expect(response.body.data.user.email).toBe('alice.citizen@example.com');
    expect(response.body.data.user.passwordHash).toBeUndefined();
  });

  it('rejects login with incorrect password', async () => {
    await request(app).post('/api/auth/register').send(validCitizen);

    const response = await request(app).post('/api/auth/login').send({
      email: validCitizen.email,
      password: 'WrongPassword123',
    });

    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({
      success: false,
      statusCode: 401,
      message: 'Invalid email or password',
    });
  });

  it('rejects expired and invalid JWT tokens on protected routes', async () => {
    const registerRes = await request(app).post('/api/auth/register').send(validCitizen);
    const userId = registerRes.body.data.user._id;

    const expiredToken = jwt.sign(
      { sub: userId, role: ROLES.CITIZEN, jti: 'expired-jti' },
      process.env.JWT_SECRET,
      { expiresIn: -10 }
    );

    const expiredRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`);

    expect(expiredRes.status).toBe(401);
    expect(expiredRes.body.message).toContain('expired');

    const invalidRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer not.a.valid.jwt');

    expect(invalidRes.status).toBe(401);
    expect(invalidRes.body.message).toContain('Invalid');
  });

  it('revokes token on logout so subsequent /api/auth/me fails with 401', async () => {
    const registerRes = await request(app).post('/api/auth/register').send(validCitizen);
    const { token } = registerRes.body.data;

    const meBefore = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meBefore.status).toBe(200);

    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${token}`);
    expect(logoutRes.status).toBe(200);

    const meAfter = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meAfter.status).toBe(401);
    expect(meAfter.body.message).toContain('revoked');
  });

  it('rejects unauthenticated access to protected routes', async () => {
    const meRes = await request(app).get('/api/auth/me');
    expect(meRes.status).toBe(401);

    const adminRes = await request(app).get('/api/admin/users');
    expect(adminRes.status).toBe(401);
  });

  it('enforces RBAC: blocks CITIZEN and FIELD_WORKER from admin routes, allows DEPARTMENT_ADMIN', async () => {
    // 1. Seed initial DEPARTMENT_ADMIN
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
    expect(adminLogin.status).toBe(200);
    const adminToken = adminLogin.body.data.token;

    // 2. Register a Citizen and verify Citizen cannot access admin routes
    const citizenReg = await request(app).post('/api/auth/register').send(validCitizen);
    const citizenToken = citizenReg.body.data.token;

    const citizenAdminAccess = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${citizenToken}`);
    expect(citizenAdminAccess.status).toBe(403);

    // 3. Admin provisions a Field Worker
    const createWorkerRes = await request(app)
      .post('/api/admin/field-workers')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fullName: 'Bob Technician',
        email: 'bob.worker@resolvex.test',
        password: 'WorkerPassword1',
        skills: ['electrical', 'streetlights'],
      });
    expect(createWorkerRes.status).toBe(201);
    expect(createWorkerRes.body.data.user.role).toBe(ROLES.FIELD_WORKER);

    // 4. Field Worker logs in and cannot access admin routes
    const workerLogin = await request(app).post('/api/auth/login').send({
      email: 'bob.worker@resolvex.test',
      password: 'WorkerPassword1',
    });
    expect(workerLogin.status).toBe(200);
    const workerToken = workerLogin.body.data.token;

    const workerAdminAccess = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${workerToken}`);
    expect(workerAdminAccess.status).toBe(403);

    // 5. Admin CAN access admin routes
    const adminAccess = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminAccess.status).toBe(200);
    expect(adminAccess.body.data.total).toBe(3);
  });
});
