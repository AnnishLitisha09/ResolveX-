import { api } from './api.js';

export async function fetchUsers(role) {
  const params = role ? { role } : undefined;
  const response = await api.get('/admin/users', { params });
  return response.data;
}
