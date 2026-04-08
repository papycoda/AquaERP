/**
 * API endpoint configuration.
 *
 * Centralized URL configuration to ensure consistency across API calls
 * and make endpoint path management easier.
 */

export const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

/** API endpoint URLs organized by feature */
export const ENDPOINTS = {
  // Auth endpoints
  AUTH: {
    LOGIN: `${API_BASE}/auth/login/`,
    LOGOUT: `${API_BASE}/auth/logout/`,
    ME: `${API_BASE}/auth/me/`,
    SET_PASSWORD: `${API_BASE}/auth/set-password/`,
    REFRESH: `${API_BASE}/auth/refresh/`,
  },

  // Assignment endpoints
  ASSIGNMENTS: {
    ACTIVE: `${API_BASE}/assignments/active/`,
    LIST: `${API_BASE}/assignments/`,
    DETAIL: (id: string) => `${API_BASE}/assignments/${id}/`,
  },

  // Attendance endpoints
  ATTENDANCE: {
    EVENTS: `${API_BASE}/attendance/events/`,
    DAY: `${API_BASE}/attendance/day/`,
    WEEK: `${API_BASE}/attendance/week/`,
  },

  // Timesheet endpoints
  TIMESHEETS: {
    LIST: `${API_BASE}/timesheets/`,
    CURRENT: `${API_BASE}/timesheets/current/`,
    DETAIL: (id: string) => `${API_BASE}/timesheets/${id}/`,
    SUBMITTED: `${API_BASE}/timesheets/submitted/`,
    SUBMIT: (id: string) => `${API_BASE}/timesheets/${id}/submit/`,
    APPROVE: (id: string) => `${API_BASE}/timesheets/${id}/approve/`,
    REJECT: (id: string) => `${API_BASE}/timesheets/${id}/reject/`,
    BULK_APPROVE: `${API_BASE}/timesheets/bulk-approve/`,
  },

  // Leave endpoints
  LEAVE: {
    TYPES: `${API_BASE}/leave/types/`,
    BALANCES: `${API_BASE}/leave/balances/`,
    REQUESTS: `${API_BASE}/leave/requests/`,
    REQUEST_DETAIL: (id: string) => `${API_BASE}/leave/requests/${id}/`,
    CREATE_REQUEST: `${API_BASE}/leave/requests/create/`,
    APPROVE: (id: string) => `${API_BASE}/leave/requests/${id}/approve/`,
    REJECT: (id: string) => `${API_BASE}/leave/requests/${id}/reject/`,
    MANAGER_REQUESTS: `${API_BASE}/leave/manager/requests/`,
  },

  // Exception endpoints
  EXCEPTIONS: {
    LIST: `${API_BASE}/exceptions/`,
    DETAIL: (id: string) => `${API_BASE}/exceptions/${id}/`,
    RESOLVE: (id: string) => `${API_BASE}/exceptions/${id}/resolve/`,
  },

  // Performance endpoints
  PERFORMANCE: {
    RATING_SCALES: `${API_BASE}/performance/rating-scales/`,
    TEMPLATES: {
      LIST: `${API_BASE}/performance/templates/`,
      DETAIL: (id: string) => `${API_BASE}/performance/templates/${id}/`,
      CLONE: (id: string) => `${API_BASE}/performance/templates/${id}/clone/`,
      ACTIVATE: (id: string) => `${API_BASE}/performance/templates/${id}/activate/`,
    },
    CYCLES: {
      LIST: `${API_BASE}/performance/cycles/`,
      DETAIL: (id: string) => `${API_BASE}/performance/cycles/${id}/`,
    },
    APPRAISALS: {
      LIST: `${API_BASE}/performance/appraisals/`,
      DETAIL: (id: string) => `${API_BASE}/performance/appraisals/${id}/`,
      SAVE_DRAFT: (id: string) => `${API_BASE}/performance/appraisals/${id}/save-draft/`,
      SUBMIT_SELF: (id: string) => `${API_BASE}/performance/appraisals/${id}/submit-self/`,
      SUBMIT_PRIMARY: (id: string) => `${API_BASE}/performance/appraisals/${id}/submit-primary/`,
      PUBLISH: (id: string) => `${API_BASE}/performance/appraisals/${id}/publish/`,
      ACKNOWLEDGE: (id: string) => `${API_BASE}/performance/appraisals/${id}/acknowledge/`,
      DEVELOPMENT_PLANS: (id: string) => `${API_BASE}/performance/appraisals/${id}/development-plans/`,
      DEVELOPMENT_PLAN_DETAIL: (id: string) => `${API_BASE}/performance/development-plans/${id}/`,
    },
    DASHBOARD: {
      HR: `${API_BASE}/performance/dashboard/hr/`,
      MANAGERS: `${API_BASE}/performance/dashboard/managers/`,
    },
  },

  // HR endpoints
  HR: {
    PEOPLE: `${API_BASE}/hr/people/`,
    LEGAL_ENTITIES: `${API_BASE}/hr/legal-entities/`,
    CLIENTS: `${API_BASE}/hr/clients/`,
    PROJECTS: `${API_BASE}/hr/projects/`,
    SITES: `${API_BASE}/hr/sites/`,
    HOLIDAYS: `${API_BASE}/hr/holidays/`,
    HOLIDAY_IMPORT: `${API_BASE}/hr/holidays/import/`,
    STAFF_DIRECTORY: `${API_BASE}/hr/staff-directory/`,
    ASSIGNMENTS: `${API_BASE}/hr/assignments/`,
    WEEKLY_FLIGHTS: `${API_BASE}/hr/weekly-flights/`,
    EXCEPTIONS: `${API_BASE}/hr/exceptions/`,
    PROVISIONING: `${API_BASE}/hr/provisioning/`,
    NOTIFICATIONS: `${API_BASE}/notifications/`,
  },
} as const;
