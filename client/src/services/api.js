import axios from 'axios';
import { AUTH_TOKEN_STORAGE_KEY } from '../utils/constants.js';

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api';

let inMemoryToken = null;

export function setAuthToken(token) {
  inMemoryToken = token || null;
  if (typeof window !== 'undefined' && window.localStorage) {
    if (token) {
      window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    }
  }
}

export function getStoredAuthToken() {
  if (inMemoryToken) {
    return inMemoryToken;
  }
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
  }
  return null;
}

export const api = axios.create({
  baseURL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = getStoredAuthToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  if (config.data instanceof FormData) {
    delete config.headers['Content-Type'];
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const serverMessage = error.response?.data?.message;
    const normalizedError = new Error(
      serverMessage || error.message || 'An unexpected network error occurred'
    );
    normalizedError.statusCode = error.response?.status ?? 0;
    normalizedError.errors = error.response?.data?.errors ?? [];
    return Promise.reject(normalizedError);
  }
);
