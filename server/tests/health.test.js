import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../src/app.js';

describe('Health Check & Core API Foundation', () => {
  it('GET /api/health returns consistent ApiResponse structure', async () => {
    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.headers['x-request-id']).toBeTruthy();
    expect(response.body).toMatchObject({
      success: true,
      statusCode: 200,
      message: 'Service health status retrieved',
      data: {
        status: 'ok',
        service: 'resolvex-api',
        environment: 'test',
        database: {
          configured: false,
          connected: false,
          state: 'unconfigured',
        },
      },
    });
    expect(typeof response.body.data.timestamp).toBe('string');
    expect(typeof response.body.data.uptimeSeconds).toBe('number');
  });

  it('GET /api/non-existent returns structured 404 error', async () => {
    const response = await request(app).get('/api/non-existent-route');

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({
      success: false,
      statusCode: 404,
      errors: [],
    });
    expect(response.body.message).toContain('Route not found');
    expect(response.body.requestId).toBeTruthy();
  });

  it('returns 400 when receiving malformed JSON body', async () => {
    const response = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"invalidJson": ');

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      success: false,
      statusCode: 400,
      message: 'Malformed JSON request body',
    });
  });
});
