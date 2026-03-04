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
  Assignment,
  Client,
  ClientCreateResult,
  ClientCreateInput,
  ClientSite,
  ClientSiteCreateInput,
  ClientSiteUpdateInput,
  ClientUpdateInput,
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
  NotificationListResponse,
  NotificationPreference,
  Project,
  Timesheet,
  WeeklyFlight
} from '../types';

type PaginatedResponse<T> = {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
};

type WeeklyFlightApiItem = {
  id?: string;
  week_start: string;
  employee?: string;
  employee_id?: string;
  employee_name?: string;
  destination: string;
  cost: number | string;
  created_at?: string;
  updated_at?: string;
};

type ProvisioningListItem = {
  id: string;
  status: 'PENDING_HR' | 'ACTIVE' | 'REJECTED';
  requested_by_name: string;
  employee_name: string;
  employee_email: string;
  notes?: string;
  created_at: string;
};

function unwrapList<T>(payload: T[] | PaginatedResponse<T>): T[] {
  return Array.isArray(payload) ? payload : payload.results;
}

function normalizeWeeklyFlight(item: WeeklyFlightApiItem): WeeklyFlight {
  return {
    id: item.id,
    week_start: item.week_start,
    employee_id: item.employee_id ?? item.employee ?? '',
    employee_name: item.employee_name ?? '',
    destination: item.destination,
    cost: typeof item.cost === 'number' ? item.cost : Number(item.cost || 0)
  };
}

function normalizeWeeklyFlightsPayload(
  payload:
    | WeeklyFlightApiItem[]
    | PaginatedResponse<WeeklyFlightApiItem>
    | { week_start?: string; flights?: WeeklyFlightApiItem[] },
  fallbackWeekStart: string
): { week_start: string; flights: WeeklyFlight[] } {
  if (Array.isArray(payload)) {
    return {
      week_start: payload[0]?.week_start || fallbackWeekStart,
      flights: payload.map(normalizeWeeklyFlight)
    };
  }

  if ('results' in payload && Array.isArray(payload.results)) {
    return {
      week_start: payload.results[0]?.week_start || fallbackWeekStart,
      flights: payload.results.map(normalizeWeeklyFlight)
    };
  }

  const responseRecord = payload as { week_start?: string; flights?: WeeklyFlightApiItem[] };
  const flights = Array.isArray(responseRecord.flights) ? responseRecord.flights : [];
  return {
    week_start: responseRecord.week_start || fallbackWeekStart,
    flights: flights.map(normalizeWeeklyFlight)
  };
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

  notifications: {
    list: async () => {
      const response = await api.get<NotificationListResponse>('/notifications/');
      return response.data;
    },
    getUnreadCount: async () => {
      const response = await api.get<{ unread_count: number }>('/notifications/unread-count/');
      return response.data;
    },
    markAsRead: async (notificationId: string) => {
      const response = await api.post<{ status: string }>('/notifications/mark-read/', { notification_id: notificationId });
      return response.data;
    },
    markAllAsRead: async () => {
      const response = await api.post<{ marked_count: number }>('/notifications/mark-all-read/');
      return response.data;
    },
    getPreferences: async () => {
      const response = await api.get<NotificationPreference>('/notifications/preferences/');
      return response.data;
    },
    updatePreferences: async (prefs: Partial<{
      enable_in_app: boolean;
      enable_missed_clock_in: boolean;
      enable_forgot_clock_out: boolean;
      enable_still_clocked_in: boolean;
      enable_email: boolean;
      email_missed_clock_in: boolean;
      email_forgot_clock_out: boolean;
      email_still_clocked_in: boolean;
      email_daily_summary: boolean;
    }>) => {
      const response = await api.put<NotificationPreference>('/notifications/preferences/', prefs);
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

    createClient: async (payload: ClientCreateInput) =>
      fetchIfAvailable(() => api.post<ClientCreateResult>('/clients/', payload).then((r) => r.data)),

    updateClient: async (id: string, patch: ClientUpdateInput) =>
      fetchIfAvailable(() => api.patch<Client>(`/clients/${id}/`, patch).then((r) => r.data)),

    listProjects: async (client_id?: string) => {
      const query = client_id ? `?client_id=${encodeURIComponent(client_id)}` : '';
      return fetchIfAvailable(() =>
        api.get<Project[] | PaginatedResponse<Project>>(`/projects/${query}`).then((r) => unwrapList(r.data))
      );
    },

    listSites: async (client_id?: string) => {
      const query = client_id ? `?client_id=${encodeURIComponent(client_id)}` : '';
      return fetchIfAvailable(() =>
        api.get<ClientSite[] | PaginatedResponse<ClientSite>>(`/sites/${query}`).then((r) => unwrapList(r.data))
      );
    },

    createSite: async (payload: ClientSiteCreateInput) =>
      fetchIfAvailable(() => api.post<ClientSite>('/sites/', payload).then((r) => r.data)),

    updateSite: async (id: string, patch: ClientSiteUpdateInput) =>
      fetchIfAvailable(() => api.patch<ClientSite>(`/sites/${id}/`, patch).then((r) => r.data)),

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
      ),

    // Assignments (enhanced with bulk and GPS)
    listAssignments: async (filters?: {
      employee_id?: string;
      client_id?: string;
      project_id?: string;
      is_active?: boolean;
      search?: string;
    }) => {
      const params = new URLSearchParams();
      if (filters?.employee_id) params.set('employee_id', filters.employee_id);
      if (filters?.client_id) params.set('client_id', filters.client_id);
      if (filters?.project_id) params.set('project_id', filters.project_id);
      if (filters?.is_active !== undefined) params.set('is_active', String(filters.is_active));
      if (filters?.search) params.set('search', filters.search);
      const query = params.toString() ? `?${params.toString()}` : '';
      return fetchIfAvailable(() =>
        api.get('/hr/assignments/' + query).then((r) => unwrapList(r.data))
      );
    },

    createBulkAssignments: async (payload: {
      employee_ids: string[];
      client_id: string;
      project_id: string;
      site_id?: string;
      work_area?: string;
      start_date?: string;
      end_date?: string;
      policy?: 'CAPTURE_ONLY' | 'STRICT_SITE' | 'ADHOC';
    }) =>
      fetchIfAvailable(() =>
        api.post<{ created: string[]; failed?: Array<{ id: string; error: string }> }>('/hr/assignments/bulk/', payload).then((r) => r.data)
      ),

    createAssignment: async (data: {
      employee: string;
      legal_entity: string;
      client: string;
      project: string;
      site?: string;
      work_area?: string;
      start_date?: string;
      end_date?: string;
      policy?: 'CAPTURE_ONLY' | 'STRICT_SITE' | 'ADHOC';
    }) =>
      fetchIfAvailable(() =>
        api.post<Assignment>('/hr/assignments/', data).then((r) => r.data)
      ),

    updateAssignment: async (id: string, data: {
      policy?: 'CAPTURE_ONLY' | 'STRICT_SITE' | 'ADHOC';
      start_date?: string;
      end_date?: string;
      is_active?: boolean;
      site?: string;
      work_area?: string;
    }) =>
      fetchIfAvailable(() =>
        api.patch<Assignment>(`/hr/assignments/${id}/`, data).then((r) => r.data)
      ),

    endAssignment: async (id: string, end_date?: string, reason?: string) =>
      fetchIfAvailable(() => {
        const payload: { end_date?: string; reason?: string } = {};
        if (end_date !== undefined) payload.end_date = end_date;
        if (reason !== undefined) payload.reason = reason;
        return api.post<Assignment>(`/hr/assignments/${id}/end/`, payload).then((r) => r.data);
      }),

    deleteAssignment: async (id: string) =>
      fetchIfAvailable(() =>
        api.delete<{ ok?: boolean }>(`/hr/assignments/${id}/`).then((r) => r.data)
      ),

    // Staff Directory (HR Admin only, cross-org)
    listStaffDirectory: async (filters?: {
      search?: string;
      legal_entity?: string;
      department?: string;
      role?: 'EMPLOYEE' | 'MANAGER' | 'ADMIN';
      is_active?: boolean;
    }) => {
      const params = new URLSearchParams();
      if (filters?.search) params.set('search', filters.search);
      if (filters?.legal_entity) params.set('legal_entity', filters.legal_entity);
      if (filters?.department) params.set('department', filters.department);
      if (filters?.role) params.set('role', filters.role);
      if (filters?.is_active !== undefined) params.set('is_active', String(filters.is_active));
      const query = params.toString() ? `?${params.toString()}` : '';
      return fetchIfAvailable(() =>
        api.get<EmployeeProfile[]>('/hr/staff-directory/' + query).then((r) => r.data)
      );
    },

    getStaffDirectoryMember: async (id: string) =>
      fetchIfAvailable(() =>
        api.get<EmployeeProfile>(`/hr/staff-directory/${id}/`).then((r) => r.data)
      ),

    updateStaffDirectoryMember: async (id: string, patch: {
      first_name?: string;
      last_name?: string;
      email?: string;
      department?: string;
      manager?: string;
      role?: 'EMPLOYEE' | 'MANAGER' | 'ADMIN';
      is_active?: boolean;
    }) =>
      fetchIfAvailable(() =>
        api.patch<EmployeeProfile>(`/hr/staff-directory/${id}/`, patch).then((r) => r.data)
      ),

    // User Provisioning (HR + IT collaborative workflow)
    createUserProvisioning: async (payload: {
      email: string;
      first_name: string;
      last_name: string;
      birth_date?: string | null;
      legal_entity_id: string;
      department_id?: string;
      role?: 'EMPLOYEE' | 'MANAGER' | 'ADMIN';
      is_it_staff?: boolean;
      notes?: string;
    }) =>
      fetchIfAvailable(() =>
        api.post<{
          id: string;
          status: 'PENDING_HR' | 'ACTIVE';
          employee_name: string;
          employee_email: string;
          notes?: string;
        }>('/hr/provisioning/create/', payload).then((r) => r.data)
      ),

    listPendingProvisioning: async (status?: 'ALL' | 'PENDING_HR' | 'ACTIVE' | 'REJECTED') => {
      const query = status ? `?status=${encodeURIComponent(status)}` : '';
      return fetchIfAvailable(() =>
        api
          .get<ProvisioningListItem[] | PaginatedResponse<ProvisioningListItem>>(`/hr/provisioning/pending/${query}`)
          .then((r) => unwrapList(r.data))
      );
    },

    listMyProvisioning: async (status?: 'ALL' | 'PENDING_HR' | 'ACTIVE' | 'REJECTED') => {
      const query = status ? `?status=${encodeURIComponent(status)}` : '';
      return fetchIfAvailable(() =>
        api
          .get<ProvisioningListItem[] | PaginatedResponse<ProvisioningListItem>>(`/hr/provisioning/my-requests/${query}`)
          .then((r) => unwrapList(r.data))
      );
    },

    approveProvisioning: async (id: string, notes?: string) =>
      fetchIfAvailable(() =>
        api.post(`/hr/provisioning/${id}/approve/`, notes ? { notes } : {}).then((r) => r.data)
      ),

    rejectProvisioning: async (id: string, reason: string) =>
      fetchIfAvailable(() =>
        api.post(`/hr/provisioning/${id}/reject/`, { notes: reason }).then((r) => r.data)
      ),

    resendProvisioningInvite: async (id: string) =>
      fetchIfAvailable(() =>
        api.post<{ message: string }>(`/hr/provisioning/${id}/resend-invite/`, {}).then((r) => r.data)
      ),

    // Weekly Flights
    flights: {
      getForWeek: async (weekStart: string) =>
        fetchIfAvailable(() =>
          api.get<
            | WeeklyFlightApiItem[]
            | PaginatedResponse<WeeklyFlightApiItem>
            | { week_start?: string; flights?: WeeklyFlightApiItem[] }
          >(
            `/hr/flights/?week_start=${encodeURIComponent(weekStart)}`
          ).then((r) => normalizeWeeklyFlightsPayload(r.data, weekStart))
        ),

      saveForWeek: async (weekStart: string, flights: Omit<WeeklyFlight, 'id'>[]) =>
        fetchIfAvailable(() =>
          api.post<{ week_start?: string; flights?: WeeklyFlightApiItem[] }>(
            '/hr/flights/bulk/',
            {
              week_start: weekStart,
              flights: flights.map((flight) => ({
                employee: flight.employee_id,
                destination: flight.destination,
                cost: flight.cost
              }))
            }
          ).then((r) => normalizeWeeklyFlightsPayload(r.data, weekStart))
        ),

      delete: async (flightId: string) =>
        fetchIfAvailable(() =>
          api.delete<{ ok?: boolean }>(`/hr/flights/${flightId}/`).then((r) => r.data)
        )
    },

    offboardEmployee: async (
      employeeId: string,
      payload: {
        exit_date: string;
        exit_reason: string;
        exit_reason_other?: string;
        property_retrieved: boolean;
        property_notes?: string;
      }
    ) =>
      fetchIfAvailable(() =>
        api.post<EmployeeProfile>(
          `/hr/people/${employeeId}/offboard/`,
          payload
        ).then((r) => r.data)
      ),

    updateOnboardingStatus: async (employeeId: string, status: string) =>
      fetchIfAvailable(() =>
        api.patch<EmployeeProfile>(
          `/hr/people/${employeeId}/`,
          { onboarding_status: status }
        ).then((r) => r.data)
      )
  }
};
