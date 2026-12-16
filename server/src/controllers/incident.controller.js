import {
  addAdministrativeNote,
  assignWorkerToIncident,
  createIncidentWithReport,
  getIncidentAnalytics,
  getIncidentDetails,
  getMapIncidents,
  listAllIncidentsForAdmin,
  listCitizenIncidents,
  listWorkerIncidents,
  updateIncidentStatus,
  updateWorkerIncidentStatus,
} from '../services/incident.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const createIncident = asyncHandler(async (req, res) => {
  const result = await createIncidentWithReport({
    citizenId: req.user._id,
    payload: req.body,
    files: req.files || [],
  });

  res
    .status(201)
    .json(new ApiResponse(201, result, 'Incident report submitted successfully'));
});

export const getMyIncidents = asyncHandler(async (req, res) => {
  const result = await listCitizenIncidents({
    citizenId: req.user._id,
    query: req.query,
  });

  res
    .status(200)
    .json(new ApiResponse(200, result, 'Citizen incidents retrieved successfully'));
});

export const getAssignedIncidents = asyncHandler(async (req, res) => {
  const result = await listWorkerIncidents({
    workerId: req.user._id,
    query: req.query,
  });

  res
    .status(200)
    .json(new ApiResponse(200, result, 'Assigned incidents retrieved successfully'));
});

export const getAllIncidents = asyncHandler(async (req, res) => {
  const result = await listAllIncidentsForAdmin({
    query: req.query,
  });

  res.status(200).json(new ApiResponse(200, result, 'Incidents retrieved successfully'));
});

export const getAnalytics = asyncHandler(async (_req, res) => {
  const result = await getIncidentAnalytics();

  res.status(200).json(new ApiResponse(200, result, 'Incident analytics retrieved successfully'));
});

export const getMap = asyncHandler(async (req, res) => {
  const result = await getMapIncidents({
    requester: req.user,
    query: req.query,
  });

  res.status(200).json(new ApiResponse(200, result, 'Map incidents retrieved successfully'));
});

export const getIncidentById = asyncHandler(async (req, res) => {
  const result = await getIncidentDetails({
    incidentId: req.params.id,
    requester: req.user,
  });

  res.status(200).json(new ApiResponse(200, result, 'Incident details retrieved successfully'));
});

export const changeIncidentStatus = asyncHandler(async (req, res) => {
  const result = await updateIncidentStatus({
    incidentId: req.params.id,
    status: req.body.status,
    note: req.body.note,
    adminUser: req.user,
  });

  res.status(200).json(new ApiResponse(200, result, 'Incident status updated successfully'));
});

export const assignWorker = asyncHandler(async (req, res) => {
  const result = await assignWorkerToIncident({
    incidentId: req.params.id,
    workerId: req.body.workerId,
    note: req.body.note,
    adminUser: req.user,
  });

  res.status(200).json(new ApiResponse(200, result, 'Field worker assigned successfully'));
});

export const workerUpdateStatus = asyncHandler(async (req, res) => {
  const result = await updateWorkerIncidentStatus({
    incidentId: req.params.id,
    status: req.body.status,
    note: req.body.note,
    files: req.files || [],
    workerUser: req.user,
  });

  res.status(200).json(new ApiResponse(200, result, 'Work order status updated successfully'));
});

export const postAdminNote = asyncHandler(async (req, res) => {
  const result = await addAdministrativeNote({
    incidentId: req.params.id,
    note: req.body.note,
    adminUser: req.user,
  });

  res.status(201).json(new ApiResponse(201, result, 'Administrative note added successfully'));
});
