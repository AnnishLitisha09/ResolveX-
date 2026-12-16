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

export async function fetchAnalyticsOverview(params = {}) {
  const response = await api.get('/analytics/overview', {
    params: cleanParams(params),
  });
  return response.data;
}

export async function fetchAnalyticsTrends(params = {}) {
  const response = await api.get('/analytics/trends', {
    params: cleanParams(params),
  });
  return response.data;
}
