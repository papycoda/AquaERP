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
  Holiday,
  HolidayImpact,
  HolidayImportPayload,
  LegalEntity,
  LeaveBalance,
  LeaveRequest,
  LeaveType,
  ManagerTeamStatus,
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
    listRequests: async (scope: 'team' | 'own' = 'team') => {
      const query = scope ? `?scope=${encodeURIComponent(scope)}` : '';
      const response = await api.get<LeaveRequest[] | PaginatedResponse<LeaveRequest>>(`/leave/requests/${query}`);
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

  managerTeam: {
    getStatus: async (date?: string) => {
      const query = date ? `?date=${encodeURIComponent(date)}` : '';
      const response = await api.get<ManagerTeamStatus>(`/manager/team/status/${query}`);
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
    listLegalEntities: async () =>
      fetchIfAvailable(() =>
        api
          .get<LegalEntity[] | PaginatedResponse<LegalEntity>>('/hr/legal-entities/')
          .then((r) => unwrapList(r.data))
      ),

    listPeople: async () =>
      fetchIfAvailable(() =>
        api.get<EmployeeProfile[] | PaginatedResponse<EmployeeProfile>>('/hr/people/').then((r) => unwrapList(r.data))
      ),

    updatePerson: async (profileId: string, patch: Partial<EmployeeProfile>) =>
      fetchIfAvailable(() => api.patch<EmployeeProfile>(`/hr/people/${profileId}/`, patch).then((r) => r.data)),

    // Leave (view + future actions)
    listLeaveRequests: async () =>
      fetchIfAvailable(() =>
        api.get<LeaveRequest[] | PaginatedResponse<LeaveRequest>>('/hr/leave/requests/').then((r) => unwrapList(r.data))
      ),

    listLeaveBalances: async () =>
      fetchIfAvailable(() =>
        api.get<LeaveBalance[] | PaginatedResponse<LeaveBalance>>('/hr/leave/balances/').then((r) => unwrapList(r.data))
      ),

    adjustLeaveBalance: async (balanceId: string, delta_days: number, reason: string) =>
      fetchIfAvailable(() =>
        api
          .post<LeaveBalance>(`/hr/leave/balances/${balanceId}/adjust/`, { amount: delta_days, reason })
          .then((r) => r.data)
      ),

    listLeaveTypes: async () =>
      fetchIfAvailable(() =>
        api.get<LeaveType[] | PaginatedResponse<LeaveType>>('/hr/leave/types/').then((r) => unwrapList(r.data))
      ),

    createLeaveType: async (payload: Pick<LeaveType, 'name' | 'default_allowance_days'> & Partial<LeaveType>) =>
      fetchIfAvailable(() => api.post<LeaveType>('/hr/leave/types/create/', payload).then((r) => r.data)),

    updateLeaveType: async (leaveTypeId: string, patch: Partial<LeaveType>) =>
      fetchIfAvailable(() => api.patch<LeaveType>(`/hr/leave/types/${leaveTypeId}/`, patch).then((r) => r.data)),

    deleteLeaveType: async (leaveTypeId: string) =>
      fetchIfAvailable(() => api.delete<{ ok?: boolean }>(`/hr/leave/types/${leaveTypeId}/`).then((r) => r.data)),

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
    listHolidays: async (year?: number, legal_entity?: string) => {
      const params = new URLSearchParams();
      if (typeof year === 'number') params.set('year', String(year));
      if (legal_entity) params.set('legal_entity', legal_entity);
      const query = params.toString() ? `?${params.toString()}` : '';
      return fetchIfAvailable(() =>
        api.get<Holiday[] | PaginatedResponse<Holiday>>(`/holidays/${query}`).then((r) => unwrapList(r.data))
      );
    },

    createHoliday: async (payload: Omit<Holiday, 'id' | 'org' | 'source' | 'is_override' | 'legal_entity_name'>) =>
      fetchIfAvailable(() => api.post<Holiday>('/holidays/override/', payload).then((r) => r.data)),

    updateHoliday: async (
      holidayId: string,
      patch: Partial<Omit<Holiday, 'id' | 'org' | 'source' | 'is_override' | 'legal_entity_name'>>
    ) => fetchIfAvailable(() => api.patch<Holiday>(`/holidays/${holidayId}/`, patch).then((r) => r.data)),

    deleteHoliday: async (holidayId: string) =>
      fetchIfAvailable(() => api.delete<{ ok?: boolean }>(`/holidays/${holidayId}/`).then((r) => r.data)),

    importHolidays: async (payload: HolidayImportPayload) =>
      fetchIfAvailable(() => api.post('/holidays/import/', payload).then((r) => r.data)),

    holidayImpact: async (start_date: string, end_date: string, legal_entity?: string) => {
      const params = new URLSearchParams({ start_date, end_date });
      if (legal_entity) params.set('legal_entity', legal_entity);
      return fetchIfAvailable(() =>
        api.get<HolidayImpact>(`/holidays/impact/?${params.toString()}`).then((r) => r.data)
      );
    },

    // Exceptions (view-only for HR dashboard/reports)
    listOpenExceptions: async () =>
      fetchIfAvailable(() =>
        api.get<ExceptionFlag[] | PaginatedResponse<ExceptionFlag>>('/exceptions/?status=OPEN').then((r) => unwrapList(r.data))
      )
  }
};
