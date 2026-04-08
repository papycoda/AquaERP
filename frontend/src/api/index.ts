/**
 * API endpoints
 */

import api, { getApiError } from './client';
import type {
  LoginResponse,
  CurrentUser,
  Assignment,
  AttendanceEventResponse,
  AttendanceDay,
  AttendanceWeek,
  Timesheet,
  LeaveType,
  LeaveBalance,
  LeaveRequest,
  ExceptionFlag,
  AttendanceEventCreate,
  LeaveRequestCreate,
  ExceptionResolve
} from '../types';

type PaginatedResponse<T> = {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
};

function unwrapList<T>(payload: T[] | PaginatedResponse<T>): T[] {
  return Array.isArray(payload) ? payload : payload.results;
}

// Auth APIs
export const authApi = {
  login: async (email: string, password: string) => {
    const response = await api.post<LoginResponse>('/auth/login/', { email, password });
    return response.data;
  },

  logout: async () => {
    const response = await api.post<{ message: string }>('/auth/logout/');
    return response.data;
  },

  getCurrentUser: async () => {
    const response = await api.get<CurrentUser>('/auth/me/');
    return response.data;
  },

  setPassword: async (token: string, password: string, password2: string) => {
    const response = await api.post<{ message: string }>('/auth/set-password/', { token, password, password2 });
    return response.data;
  }
};

// Assignment APIs
export const assignmentApi = {
  getActive: async () => {
    const response = await api.get<Assignment[] | PaginatedResponse<Assignment>>('/assignments/active/');
    return unwrapList(response.data);
  }
};

// Attendance APIs
export const attendanceApi = {
  createEvent: async (data: AttendanceEventCreate) => {
    const response = await api.post<AttendanceEventResponse>('/attendance/events/', data);
    return response.data;
  },

  getDay: async (date: string) => {
    const response = await api.get<AttendanceDay>(`/attendance/day/?date=${date}`);
    return response.data;
  },

  getWeek: async (weekStart: string) => {
    const response = await api.get<AttendanceWeek>(`/attendance/week/?week_start=${weekStart}`);
    return response.data;
  }
};

// Timesheet APIs
export const timesheetApi = {
  getCurrent: async () => {
    const response = await api.get<Timesheet>('/timesheets/current/');
    return response.data;
  },

  getById: async (id: string) => {
    const response = await api.get<Timesheet>(`/timesheets/${id}/`);
    return response.data;
  },

  getSubmitted: async (week_start?: string) => {
    const query = week_start ? `?week_start=${encodeURIComponent(week_start)}` : '';
    const response = await api.get<Timesheet[] | PaginatedResponse<Timesheet>>(`/timesheets/submitted/${query}`);
    return unwrapList(response.data);
  },

  submit: async (id: string) => {
    const response = await api.post<Timesheet>(`/timesheets/${id}/submit/`);
    return response.data;
  },

  approve: async (id: string) => {
    const response = await api.post<Timesheet>(`/timesheets/${id}/approve/`);
    return response.data;
  },

  reject: async (id: string, rejection_reason: string) => {
    const response = await api.post<Timesheet>(`/timesheets/${id}/reject/`, { rejection_reason });
    return response.data;
  },

  bulkApprove: async (week_start?: string) => {
    const response = await api.post<{ approved_count: number; approved_ids: string[] }>(
      '/timesheets/bulk-approve/',
      week_start ? { week_start } : {}
    );
    return response.data;
  }
};

// Leave APIs
export const leaveApi = {
  getTypes: async () => {
    const response = await api.get<LeaveType[] | PaginatedResponse<LeaveType>>('/leave/types/');
    return unwrapList(response.data);
  },

  getBalances: async () => {
    const response = await api.get<LeaveBalance[] | PaginatedResponse<LeaveBalance>>('/leave/balances/');
    return unwrapList(response.data);
  },

  getRequests: async () => {
    const response = await api.get<LeaveRequest[] | PaginatedResponse<LeaveRequest>>('/leave/requests/');
    return unwrapList(response.data);
  },

  getRequest: async (id: string) => {
    const response = await api.get<LeaveRequest>(`/leave/requests/${id}/`);
    return response.data;
  },

  createRequest: async (data: LeaveRequestCreate) => {
    const response = await api.post<LeaveRequest>('/leave/requests/create/', data);
    return response.data;
  },

  approveRequest: async (id: string) => {
    const response = await api.post<LeaveRequest>(`/leave/requests/${id}/approve/`);
    return response.data;
  },

  rejectRequest: async (id: string, rejection_reason: string) => {
    const response = await api.post<LeaveRequest>(`/leave/requests/${id}/reject/`, { rejection_reason });
    return response.data;
  }
};

// Exception APIs
export const exceptionApi = {
  list: async (status?: string) => {
    const url = status ? `/exceptions/?status=${status}` : '/exceptions/';
    const response = await api.get<ExceptionFlag[] | PaginatedResponse<ExceptionFlag>>(url);
    return unwrapList(response.data);
  },

  getById: async (id: string) => {
    const response = await api.get<ExceptionFlag>(`/exceptions/${id}/`);
    return response.data;
  },

  resolve: async (id: string, data: ExceptionResolve) => {
    const response = await api.post<ExceptionFlag>(`/exceptions/${id}/resolve/`, data);
    return response.data;
  }
};

export { getApiError, api };
export { default as performanceApi } from './performance';
