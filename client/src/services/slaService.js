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

export async function fetchSlaOverview(params = {}) {
  const response = await api.get('/sla/overview', { params: cleanParams(params) });
  return response.data;
}

export async function fetchOverdueIncidents(params = {}) {
  const response = await api.get('/sla/overdue', { params: cleanParams(params) });
  return response.data;
}

export async function fetchEscalationHistory(params = {}) {
  const response = await api.get('/sla/escalations', { params: cleanParams(params) });
  return response.data;
}

export async function triggerManualSlaCheck(payload = {}) {
  const response = await api.post('/sla/check', payload);
  return response.data;
}

export async function updateSlaPolicy(priorityLevel, payload) {
  const response = await api.patch(`/sla/policies/${priorityLevel}`, payload);
  return response.data;
}
