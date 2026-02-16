/**
 * Ops Console APIs (Manager + HR)
 *
 * - Manager endpoints are expected to exist.
 * - HR endpoints may not exist yet; callers can use `fetchIfAvailable` to fail gracefully.
 */

import type { AxiosError } from 'axios';
import api from './client';
import type {
  ApiError,
  Client,
  EmployeeProfile,
  ExceptionFlag,
  LeaveBalance,
  LeaveRequest,
  LeaveType,
  Project,
  Timesheet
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

export function isEndpointNotAvailable(error: unknown): boolean {
  const err = error as AxiosError<ApiError>;
  const status = err.response?.status;
  return status === 404 || status === 501;
}

export type EndpointResult<T> =
  | { available: true; data: T }
  | { available: false; data: null };

async function fetchIfAvailable<T>(request: () => Promise<T>): Promise<EndpointResult<T>> {
  try {
    const data = await request();
    return { available: true, data };
  } catch (error) {
    if (isEndpointNotAvailable(error)) {
      return { available: false, data: null };
    }
    throw error;
  }
}

export interface OpsMessageCreate {
  employee_id: string;
  subject: string;
  body: string;
  related_entity_type?: string;
  related_entity_id?: string;
}

export const opsApi = {
  managerTimesheets: {
    listSubmitted: async (week_start?: string) => {
      const query = week_start ? `?week_start=${encodeURIComponent(week_start)}` : '';
      const response = await api.get<Timesheet[] | PaginatedResponse<Timesheet>>(`/timesheets/submitted/${query}`);
      return unwrapList(response.data);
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
  },

  managerLeave: {
    listRequests: async () => {
      const response = await api.get<LeaveRequest[] | PaginatedResponse<LeaveRequest>>('/leave/requests/');
      return unwrapList(response.data);
    },
    approve: async (id: string) => {
      const response = await api.post<LeaveRequest>(`/leave/requests/${id}/approve/`);
      return response.data;
    },
    reject: async (id: string, rejection_reason: string) => {
      const response = await api.post<LeaveRequest>(`/leave/requests/${id}/reject/`, { rejection_reason });
      return response.data;
    }
  },

  managerExceptions: {
    list: async (status?: string) => {
      const url = status ? `/exceptions/?status=${encodeURIComponent(status)}` : '/exceptions/';
      const response = await api.get<ExceptionFlag[] | PaginatedResponse<ExceptionFlag>>(url);
      return unwrapList(response.data);
    },
    getById: async (id: string) => {
      const response = await api.get<ExceptionFlag>(`/exceptions/${id}/`);
      return response.data;
    },
    resolve: async (id: string, note: string) => {
      const response = await api.post<ExceptionFlag>(`/exceptions/${id}/resolve/`, { note });
      return response.data;
    }
  },

  messaging: {
    sendMessage: async (payload: OpsMessageCreate) => {
      const response = await api.post<{ id?: string; message?: string }>('/messages/', payload);
      return response.data;
    }
  },

  hr: {
    // Directory & staffing
    listPeople: async () =>
      fetchIfAvailable(() =>
        api.get<EmployeeProfile[] | PaginatedResponse<EmployeeProfile>>('/hr/people/').then((r) => unwrapList(r.data))
      ),

    updatePerson: async (profileId: string, patch: Partial<EmployeeProfile>) =>
      fetchIfAvailable(() => api.patch<EmployeeProfile>(`/hr/people/${profileId}/`, patch).then((r) => r.data)),

    // Leave (view + future actions)
    listLeaveRequests: async () =>
      fetchIfAvailable(() =>
        api.get<LeaveRequest[] | PaginatedResponse<LeaveRequest>>('/leave/requests/').then((r) => unwrapList(r.data))
      ),

    listLeaveBalances: async () =>
      fetchIfAvailable(() =>
        api.get<LeaveBalance[] | PaginatedResponse<LeaveBalance>>('/leave/balances/').then((r) => unwrapList(r.data))
      ),

    adjustLeaveBalance: async (balanceId: string, delta_days: number, reason: string) =>
      fetchIfAvailable(() =>
        api
          .post<LeaveBalance>(`/leave/balances/${balanceId}/adjust/`, { delta_days, reason })
          .then((r) => r.data)
      ),

    listLeaveTypes: async () =>
      fetchIfAvailable(() =>
        api.get<LeaveType[] | PaginatedResponse<LeaveType>>('/leave/types/').then((r) => unwrapList(r.data))
      ),

    createLeaveType: async (payload: Pick<LeaveType, 'name' | 'default_allowance_days'> & Partial<LeaveType>) =>
      fetchIfAvailable(() => api.post<LeaveType>('/leave/types/', payload).then((r) => r.data)),

    updateLeaveType: async (leaveTypeId: string, patch: Partial<LeaveType>) =>
      fetchIfAvailable(() => api.patch<LeaveType>(`/leave/types/${leaveTypeId}/`, patch).then((r) => r.data)),

    deleteLeaveType: async (leaveTypeId: string) =>
      fetchIfAvailable(() => api.delete<{ ok?: boolean }>(`/leave/types/${leaveTypeId}/`).then((r) => r.data)),

    // Work (list-first CRUD; actions may not exist yet)
    listClients: async () =>
      fetchIfAvailable(() =>
        api.get<Client[] | PaginatedResponse<Client>>('/clients/').then((r) => unwrapList(r.data))
      ),

    listProjects: async () =>
      fetchIfAvailable(() =>
        api.get<Project[] | PaginatedResponse<Project>>('/projects/').then((r) => unwrapList(r.data))
      ),

    // Holidays
    listHolidays: async (year?: number) => {
      const query = year ? `?year=${encodeURIComponent(String(year))}` : '';
      return fetchIfAvailable(() => api.get(`/holidays/${query}`).then((r) => r.data));
    },

    // Exceptions (view-only for HR dashboard/reports)
    listOpenExceptions: async () =>
      fetchIfAvailable(() =>
        api.get<ExceptionFlag[] | PaginatedResponse<ExceptionFlag>>('/exceptions/?status=OPEN').then((r) => unwrapList(r.data))
      )
  }
};
