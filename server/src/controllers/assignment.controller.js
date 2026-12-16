import { recommendWorkersForIncident } from '../services/intelligence/assignmentRecommendation.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getRecommendedWorkers = asyncHandler(async (req, res) => {
  const result = await recommendWorkersForIncident(req.params.incidentId);

  res
    .status(200)
    .json(new ApiResponse(200, result, 'Worker assignment recommendations retrieved successfully'));
});
