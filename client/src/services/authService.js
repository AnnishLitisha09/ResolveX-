import { api } from './api.js';

export async function registerCitizen(payload) {
  const response = await api.post('/auth/register', payload);
  return response.data;
}

export async function loginUser(payload) {
  const response = await api.post('/auth/login', payload);
  return response.data;
}

export async function fetchCurrentUser() {
  const response = await api.get('/auth/me');
  return response.data;
}

export async function logoutUser() {
  const response = await api.post('/auth/logout');
  return response.data;
}

export async function updateMyAvailability(isAvailable) {
  const response = await api.patch('/auth/me/availability', { isAvailable });
  return response.data;
}
