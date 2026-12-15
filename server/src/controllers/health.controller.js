import { getHealthStatus } from '../services/health.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const checkHealth = asyncHandler(async (_req, res) => {
  const health = await getHealthStatus();
  const statusCode = health.status === 'ok' ? 200 : 503;

  res
    .status(statusCode)
    .json(new ApiResponse(statusCode, health, 'Service health status retrieved'));
});
