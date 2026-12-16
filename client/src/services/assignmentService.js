import { api } from './api.js';

function cleanParams(params = {}) {
  const cleaned = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      cleaned[key] = value;
    }
  }
  return cleaned;
}

export async function createAssignment(payload) {
  const response = await api.post('/assignments', payload);
  return response.data;
}

export async function fetchMyAssignments(params = {}) {
  const response = await api.get('/assignments/my', { params: cleanParams(params) });
  return response.data;
}

export async function fetchAllAssignments(params = {}) {
  const response = await api.get('/assignments', { params: cleanParams(params) });
  return response.data;
}

export async function fetchAssignmentById(assignmentId) {
  const response = await api.get(`/assignments/${assignmentId}`);
  return response.data;
}

export async function acceptAssignment(assignmentId) {
  const response = await api.patch(`/assignments/${assignmentId}/accept`);
  return response.data;
}

export async function rejectAssignment(assignmentId, rejectionReason) {
  const response = await api.patch(`/assignments/${assignmentId}/reject`, { rejectionReason });
  return response.data;
}

export async function updateAssignmentProgress(assignmentId, formData) {
  const response = await api.patch(`/assignments/${assignmentId}/status`, formData);
  return response.data;
}
