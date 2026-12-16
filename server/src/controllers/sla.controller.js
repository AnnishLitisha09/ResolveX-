import {
  getEscalationHistory,
  getOverdueIncidents,
  getSlaOverview,
  runSlaEscalationCheck,
  updateSlaPolicy,
} from '../services/sla.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const fetchSlaOverview = asyncHandler(async (req, res) => {
  const data = await getSlaOverview(req.query);
  res.status(200).json(new ApiResponse(200, data, 'SLA overview retrieved successfully'));
});

export const fetchOverdueIncidents = asyncHandler(async (req, res) => {
  const data = await getOverdueIncidents(req.query);
  res.status(200).json(new ApiResponse(200, data, 'Overdue incidents retrieved successfully'));
});

export const fetchEscalationHistory = asyncHandler(async (req, res) => {
  const data = await getEscalationHistory(req.query);
  res.status(200).json(new ApiResponse(200, data, 'Escalation history retrieved successfully'));
});

export const triggerManualSlaCheck = asyncHandler(async (req, res) => {
  const evaluationTime = req.body?.evaluationTime
    ? new Date(req.body.evaluationTime)
    : new Date();

  const result = await runSlaEscalationCheck({
    now: evaluationTime,
    triggeredBy: 'manual_admin',
    triggeredByUser: req.user,
  });

  res.status(200).json(new ApiResponse(200, result, 'SLA escalation check executed'));
});

export const patchSlaPolicy = asyncHandler(async (req, res) => {
  const policy = await updateSlaPolicy(req.params.priorityLevel, req.body);
  res.status(200).json(new ApiResponse(200, { policy }, 'SLA policy updated successfully'));
});
