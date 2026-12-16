import { api } from './api.js';

export async function fetchUsers(role) {
  const params = role ? { role } : undefined;
  const response = await api.get('/admin/users', { params });
  return response.data;
}

export async function createFieldWorker(payload) {
  const response = await api.post('/admin/field-workers', payload);
  return response.data;
}
