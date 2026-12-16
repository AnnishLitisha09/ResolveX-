import { ROLES } from '../config/roles.js';
import { Incident } from '../models/Incident.model.js';
import {
  confirmLinkIncidentReports,
  findDuplicateSuggestionsForIncident,
  previewDuplicatesForDraft,
  rejectDuplicateSuggestion,
} from '../services/intelligence/duplicateDetection.service.js';
import { recalculateIncidentPriority } from '../services/intelligence/priorityScoring.service.js';
import { ApiError } from '../utils/ApiError.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

async function assertCitizenOwnershipIfCitizen(incidentId, user) {
  if (user.role !== ROLES.CITIZEN) {
    return;
  }
  const incident = await Incident.findById(incidentId).select('citizenId');
  if (!incident) {
    throw new ApiError(404, 'Incident not found');
  }
  if (!incident.citizenId.equals(user._id)) {
    throw new ApiError(403, 'You do not have permission to access this incident');
  }
}

export const getDuplicateSuggestions = asyncHandler(async (req, res) => {
  await assertCitizenOwnershipIfCitizen(req.params.incidentId, req.user);

  const result = await findDuplicateSuggestionsForIncident(req.params.incidentId, {
    threshold: req.query.threshold,
  });

  res
    .status(200)
    .json(new ApiResponse(200, result, 'Duplicate incident suggestions retrieved successfully'));
});

export const previewDuplicates = asyncHandler(async (req, res) => {
  const result = await previewDuplicatesForDraft(req.body, {
    threshold: req.body.threshold,
    citizenId: req.user.role === ROLES.CITIZEN ? req.user._id : null,
  });

  res
    .status(200)
    .json(new ApiResponse(200, result, 'Duplicate draft preview retrieved successfully'));
});

export const confirmLinkDuplicate = asyncHandler(async (req, res) => {
  await assertCitizenOwnershipIfCitizen(req.params.incidentId, req.user);

  const result = await confirmLinkIncidentReports({
    sourceIncidentId: req.params.incidentId,
    targetIncidentId: req.body.targetIncidentId,
    actorUser: req.user,
  });

  res
    .status(200)
    .json(new ApiResponse(200, result, 'Report linked to existing incident successfully'));
});

export const rejectDuplicate = asyncHandler(async (req, res) => {
  const result = await rejectDuplicateSuggestion({
    incidentId: req.params.incidentId,
    suggestedIncidentId: req.body.suggestedIncidentId,
    adminUser: req.user,
  });

  res
    .status(200)
    .json(new ApiResponse(200, result, 'Duplicate suggestion dismissed successfully'));
});

export const recalculatePriority = asyncHandler(async (req, res) => {
  const result = await recalculateIncidentPriority(
    req.params.incidentId,
    req.body || {},
    req.user
  );

  res
    .status(200)
    .json(new ApiResponse(200, result, 'Incident priority recalculated successfully'));
});
