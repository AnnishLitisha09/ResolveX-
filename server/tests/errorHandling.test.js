import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { attachRequestId } from '../src/middleware/requestLogger.middleware.js';
import { validate } from '../src/middleware/validate.middleware.js';
import { errorHandler } from '../src/middleware/error.middleware.js';
import { asyncHandler } from '../src/utils/asyncHandler.js';
import { ApiError } from '../src/utils/ApiError.js';
import { ApiResponse } from '../src/utils/ApiResponse.js';

function createTestRouterApp() {
  const testApp = express();
  testApp.use(attachRequestId);
  testApp.use(express.json());

  testApp.post(
    '/test-validate',
    validate({
      body: z.object({
        title: z.string().min(3, 'Title must be at least 3 characters'),
      }),
    }),
    asyncHandler(async (req, res) => {
      res.status(201).json(new ApiResponse(201, req.body, 'Created'));
    })
  );

  testApp.get(
    '/test-error',
    asyncHandler(async () => {
      throw new ApiError(422, 'Unprocessable action', [{ field: 'role', message: 'Invalid' }]);
    })
  );

  testApp.use(errorHandler);
  return testApp;
}

describe('Validation & Centralized Error Middleware', () => {
  const testApp = createTestRouterApp();

  it('returns 400 with field-level details on Zod validation failure', async () => {
    const response = await request(testApp)
      .post('/test-validate')
      .send({ title: 'ab' });

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      success: false,
      statusCode: 400,
      message: 'Validation failed',
      errors: [
        {
          field: 'title',
          message: 'Title must be at least 3 characters',
        },
      ],
    });
  });

  it('handles thrown ApiError inside asyncHandler', async () => {
    const response = await request(testApp).get('/test-error');

    expect(response.status).toBe(422);
    expect(response.body).toMatchObject({
      success: false,
      statusCode: 422,
      message: 'Unprocessable action',
      errors: [{ field: 'role', message: 'Invalid' }],
    });
  });
});
