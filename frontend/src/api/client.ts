/**
 * Axios API Client with interceptors
 */

import axios, { type AxiosError } from 'axios';
import { clearAuth, getToken } from '../utils/auth';
import type { ApiError } from '../types';

const envBaseURL = import.meta.env.VITE_API_BASE_URL?.trim();
const isLocalhostHost =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
const baseURL = envBaseURL
  ? envBaseURL.replace(/\/+$/, '')
  : isLocalhostHost
    ? 'http://127.0.0.1:8000/api'
    : '/api';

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
      return Promise.reject(error);
    }

    // Handle 403 Forbidden due to missing employee profile - stale token
    // This happens when token exists but user has no EmployeeProfile (deleted user, etc.)
    if (error.response?.status === 403) {
      const data = error.response?.data as Record<string, unknown> | undefined;
      const errorMsg = typeof data === 'object' ? data?.error as string | undefined : undefined;
      if (errorMsg?.includes('Employee profile') || errorMsg?.includes('employee profile')) {
        clearAuth();
        window.location.href = '/login';
        return Promise.reject(error);
      }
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
    const data = axiosError.response.data as ApiError & Record<string, unknown>;
    if (data.error) return data.error;
    if (data.detail) return data.detail;
    if (data.non_field_errors) return data.non_field_errors.join(', ');

    // Fallback for DRF field-level validation errors
    const entries = Object.entries(data).filter(([key]) =>
      !['error', 'detail', 'code', 'non_field_errors'].includes(key)
    );
    for (const [field, value] of entries) {
      if (Array.isArray(value) && value.length > 0) {
        return `${field}: ${value.join(', ')}`;
      }
      if (typeof value === 'string') {
        return `${field}: ${value}`;
      }
    }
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
