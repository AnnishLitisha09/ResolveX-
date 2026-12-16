import {
  getAnalyticsOverview,
  getAnalyticsTrends,
} from '../services/analytics.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const fetchAnalyticsOverview = asyncHandler(async (req, res) => {
  const data = await getAnalyticsOverview(req.query);
  res
    .status(200)
    .json(new ApiResponse(200, data, 'Analytics overview aggregated successfully'));
});

export const fetchAnalyticsTrends = asyncHandler(async (req, res) => {
  const data = await getAnalyticsTrends(req.query);
  res
    .status(200)
    .json(new ApiResponse(200, data, 'Analytics trends aggregated successfully'));
});
