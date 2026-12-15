import axios from 'axios';

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api';

export const api = axios.create({
  baseURL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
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
