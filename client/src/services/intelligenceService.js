import { api } from './api.js';

export async function fetchDuplicateSuggestions(incidentId, threshold) {
  const params = typeof threshold === 'number' ? { threshold } : undefined;
  const response = await api.get(`/intelligence/duplicates/${incidentId}`, { params });
  return response.data;
}

export async function previewDuplicates(draftPayload) {
  const response = await api.post('/intelligence/duplicates/preview', draftPayload);
  return response.data;
}

export async function confirmLinkDuplicate(incidentId, targetIncidentId) {
  const response = await api.post(`/intelligence/duplicates/${incidentId}/confirm-link`, {
    targetIncidentId,
  });
  return response.data;
}

export async function rejectDuplicateSuggestion(incidentId, suggestedIncidentId) {
  const response = await api.post(`/intelligence/duplicates/${incidentId}/reject`, {
    suggestedIncidentId,
  });
  return response.data;
}

export async function recalculateIncidentPriority(incidentId, payload = {}) {
  const response = await api.post(`/intelligence/priority/${incidentId}/recalculate`, payload);
  return response.data;
}

export async function fetchWorkerRecommendations(incidentId) {
  const response = await api.get(`/assignments/recommend/${incidentId}`);
  return response.data;
}
