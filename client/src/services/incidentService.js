import { api } from './api.js';

function cleanQueryParams(params = {}) {
  const cleaned = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      cleaned[key] = value;
    }
  }
  return cleaned;
}

export async function createIncident(formData) {
  const response = await api.post('/incidents', formData);
  return response.data;
}

export async function fetchMyIncidents(params = {}) {
  const response = await api.get('/incidents/my', {
    params: cleanQueryParams(params),
  });
  return response.data;
}

export async function fetchAssignedIncidents(params = {}) {
  const response = await api.get('/incidents/assigned', {
    params: cleanQueryParams(params),
  });
  return response.data;
}

export async function fetchAllIncidents(params = {}) {
  const response = await api.get('/incidents', {
    params: cleanQueryParams(params),
  });
  return response.data;
}

export async function fetchIncidentAnalytics() {
  const response = await api.get('/incidents/analytics');
  return response.data;
}

export async function fetchMapIncidents(params = {}) {
  const response = await api.get('/incidents/map', {
    params: cleanQueryParams(params),
  });
  return response.data;
}

export async function fetchIncidentById(incidentId) {
  const response = await api.get(`/incidents/${incidentId}`);
  return response.data;
}

export async function updateIncidentStatus(incidentId, payload) {
  const response = await api.patch(`/incidents/${incidentId}/status`, payload);
  return response.data;
}

export async function assignWorkerToIncident(incidentId, payload) {
  const response = await api.patch(`/incidents/${incidentId}/assign`, payload);
  return response.data;
}

export async function updateWorkerIncidentStatus(incidentId, formData) {
  const response = await api.patch(`/incidents/${incidentId}/worker-status`, formData);
  return response.data;
}

export async function addAdminNote(incidentId, payload) {
  const response = await api.post(`/incidents/${incidentId}/notes`, payload);
  return response.data;
}
