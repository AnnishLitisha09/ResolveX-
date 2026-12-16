import {
  acceptAssignment,
  createAssignment,
  getAssignmentDetails,
  listAllAssignmentsForAdmin,
  listWorkerAssignments,
  rejectAssignment,
  updateAssignmentProgress,
} from '../services/assignment.service.js';
import { recommendWorkersForIncident } from '../services/intelligence/assignmentRecommendation.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getRecommendedWorkers = asyncHandler(async (req, res) => {
  const result = await recommendWorkersForIncident(req.params.incidentId);

  res
    .status(200)
    .json(new ApiResponse(200, result, 'Worker assignment recommendations retrieved successfully'));
});

export const assignWorker = asyncHandler(async (req, res) => {
  const result = await createAssignment({
    incidentId: req.body.incidentId,
    workerId: req.body.workerId,
    notes: req.body.notes,
    adminUser: req.user,
  });

  res.status(201).json(new ApiResponse(201, result, 'Worker assigned successfully'));
});

export const getMyAssignments = asyncHandler(async (req, res) => {
  const result = await listWorkerAssignments({
    workerId: req.user._id,
    query: req.query,
  });

  res.status(200).json(new ApiResponse(200, result, 'Worker assignments retrieved successfully'));
});

export const getAllAssignments = asyncHandler(async (req, res) => {
  const result = await listAllAssignmentsForAdmin({ query: req.query });

  res.status(200).json(new ApiResponse(200, result, 'Assignments retrieved successfully'));
});

export const getAssignmentById = asyncHandler(async (req, res) => {
  const result = await getAssignmentDetails({
    assignmentId: req.params.id,
    requester: req.user,
  });

  res.status(200).json(new ApiResponse(200, result, 'Assignment details retrieved successfully'));
});

export const acceptWorkerAssignment = asyncHandler(async (req, res) => {
  const result = await acceptAssignment({
    assignmentId: req.params.id,
    workerUser: req.user,
  });

  res.status(200).json(new ApiResponse(200, result, 'Assignment accepted successfully'));
});

export const rejectWorkerAssignment = asyncHandler(async (req, res) => {
  const result = await rejectAssignment({
    assignmentId: req.params.id,
    rejectionReason: req.body.rejectionReason,
    workerUser: req.user,
  });

  res.status(200).json(new ApiResponse(200, result, 'Assignment rejected successfully'));
});

export const updateWorkerAssignmentStatus = asyncHandler(async (req, res) => {
  const result = await updateAssignmentProgress({
    assignmentId: req.params.id,
    status: req.body.status,
    notes: req.body.notes,
    evidencePhase: req.body.evidencePhase,
    files: req.files || [],
    workerUser: req.user,
  });

  res.status(200).json(new ApiResponse(200, result, 'Assignment progress updated successfully'));
});
