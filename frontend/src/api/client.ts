/**
 * Axios API Client with interceptors
 */

import axios, { type AxiosError } from 'axios';
import { clearAuth, getToken } from '../utils/auth';
import type { ApiError } from '../types';

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api';

export const api = axios.create({
  baseURL,
  headers: {
    'Content-Type': 'application/json'
  }
});

// Request interceptor - add auth token
api.interceptors.request.use(
  (config) => {
    const token = getToken();
    if (token) {
      config.headers.Authorization = `Token ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor - handle common errors
api.interceptors.response.use(
  (response) => response,
  (error: AxiosError<ApiError>) => {
    // Handle 401 Unauthorized - clear auth and redirect to login
    if (error.response?.status === 401) {
      clearAuth();
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

/**
 * Get error message from API error response
 */
export function getApiError(error: unknown): string {
  const axiosError = error as AxiosError<ApiError>;
  if (axiosError.response?.data) {
    const data = axiosError.response.data;
    if (data.error) return data.error;
    if (data.detail) return data.detail;
    if (data.non_field_errors) return data.non_field_errors.join(', ');
  }
  if (axiosError.message) return axiosError.message;
  return 'An unexpected error occurred';
}

/**
 * Check if error is a specific error code
 */
export function hasErrorCode(error: unknown, code: string): boolean {
  const axiosError = error as AxiosError<ApiError>;
  return axiosError.response?.data?.code === code;
}

export default api;
