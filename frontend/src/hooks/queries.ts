/**
 * React Query Hooks
 */

import type { AxiosError } from 'axios';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../api/query-keys';
import { authApi, assignmentApi, attendanceApi, worklogApi, timesheetApi, leaveApi } from '../api';
import { opsApi } from '../api/ops';
import type { OpsMessageCreate } from '../api/ops';
import type {
  AttendanceEventCreate,
  WorkLogEntryCreate,
  LeaveRequestCreate,
  UserRole
} from '../types';
import { setToken, setUser, clearAuth } from '../utils/auth';
import { queueEvent } from '../utils/offlineQueue';

// Auth Queries
export function useCurrentUser() {
  return useQuery({
    queryKey: queryKeys.currentUser,
    queryFn: () => authApi.getCurrentUser(),
    retry: false,
    staleTime: 5 * 60 * 1000 // 5 minutes
  });
}

export function useLogin() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ email, password }: { email: string; password: string }) =>
      authApi.login(email, password),
    onSuccess: (data) => {
      setToken(data.token);
      setUser(data.user);
      queryClient.setQueryData(queryKeys.currentUser, data.user);
    }
  });
}

export function useLogout() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => authApi.logout(),
    onSuccess: () => {
      clearAuth();
      queryClient.clear();
    },
    onError: () => {
      clearAuth();
      queryClient.clear();
    }
  });
}

// Assignment Queries
export function useActiveAssignments() {
  return useQuery({
    queryKey: queryKeys.activeAssignments,
    queryFn: () => assignmentApi.getActive(),
    staleTime: 10 * 60 * 1000 // 10 minutes
  });
}

// Attendance Queries
export function useAttendanceDay(date: string) {
  return useQuery({
    queryKey: queryKeys.attendanceDay(date),
    queryFn: () => attendanceApi.getDay(date),
    enabled: !!date,
    staleTime: 2 * 60 * 1000 // 2 minutes
  });
}

export function useAttendanceWeek(weekStart: string) {
  return useQuery({
    queryKey: queryKeys.attendanceWeek(weekStart),
    queryFn: () => attendanceApi.getWeek(weekStart),
    enabled: !!weekStart,
    staleTime: 5 * 60 * 1000 // 5 minutes
  });
}

export function useCreateAttendanceEvent() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: AttendanceEventCreate) => attendanceApi.createEvent(data),
    onSuccess: (_, variables) => {
      // Invalidate attendance queries
      queryClient.invalidateQueries({ queryKey: ['attendance'] });
      // Store last used assignment
      localStorage.setItem('last_used_assignment_id', variables.assignment_id);
    }
  });
}

export function useCreateAttendanceEventOffline() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: AttendanceEventCreate) => {
      try {
        const result = await attendanceApi.createEvent(data);
        return { success: true, data: result };
      } catch (error) {
        const axiosError = error as AxiosError;
        const status = axiosError.response?.status;
        const shouldQueue = typeof status !== 'number' || status >= 500 || status === 429;

        // Queue only retriable failures (offline/network/5xx/429).
        if (shouldQueue) {
          const queued = queueEvent(data);
          return { success: false, queued, error };
        }

        throw error;
      }
    },
    onSuccess: (result, variables) => {
      // Invalidate attendance queries
      queryClient.invalidateQueries({ queryKey: ['attendance'] });
      // Store last used assignment
      if (result.success) {
        localStorage.setItem('last_used_assignment_id', variables.assignment_id);
      }
    }
  });
}

// Worklog Queries
export function useWorklogWeek(weekStart: string) {
  return useQuery({
    queryKey: queryKeys.worklogWeek(weekStart),
    queryFn: () => worklogApi.getWeek(weekStart),
    enabled: !!weekStart,
    staleTime: 5 * 60 * 1000
  });
}

export function useCreateWorklogEntry() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: WorkLogEntryCreate) => worklogApi.createEntry(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['worklogs'] });
      queryClient.invalidateQueries({ queryKey: ['timesheets'] });
    }
  });
}

// Timesheet Queries
export function useCurrentTimesheet() {
  return useQuery({
    queryKey: queryKeys.currentTimesheet,
    queryFn: () => timesheetApi.getCurrent(),
    staleTime: 5 * 60 * 1000
  });
}

export function useSubmittedTimesheets(weekStart?: string) {
  return useQuery({
    queryKey: queryKeys.submittedTimesheets(weekStart),
    queryFn: () => opsApi.managerTimesheets.listSubmitted(weekStart),
    staleTime: 2 * 60 * 1000
  });
}

export function useTimesheet(id: string) {
  return useQuery({
    queryKey: queryKeys.timesheet(id),
    queryFn: () => timesheetApi.getById(id),
    enabled: !!id,
    staleTime: 5 * 60 * 1000
  });
}

export function useSubmitTimesheet() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => timesheetApi.submit(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['timesheets'] });
    }
  });
}

export function useApproveTimesheet() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => opsApi.managerTimesheets.approve(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['timesheets'] });
    }
  });
}

export function useRejectTimesheet() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      opsApi.managerTimesheets.reject(id, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['timesheets'] });
    }
  });
}

export function useBulkApproveTimesheets() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (weekStart?: string) => opsApi.managerTimesheets.bulkApprove(weekStart),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['timesheets'] });
    }
  });
}

// Leave Queries
export function useLeaveTypes() {
  return useQuery({
    queryKey: queryKeys.leaveTypes,
    queryFn: () => leaveApi.getTypes(),
    staleTime: 60 * 60 * 1000 // 1 hour
  });
}

export function useLeaveBalances() {
  return useQuery({
    queryKey: queryKeys.leaveBalances,
    queryFn: () => leaveApi.getBalances(),
    staleTime: 5 * 60 * 1000
  });
}

export function useLeaveRequests() {
  return useQuery({
    queryKey: queryKeys.leaveRequests,
    queryFn: () => leaveApi.getRequests(),
    staleTime: 2 * 60 * 1000
  });
}

export function useManagerLeaveRequests() {
  return useQuery({
    queryKey: queryKeys.managerLeaveRequests,
    queryFn: () => opsApi.managerLeave.listRequests('team'),
    staleTime: 2 * 60 * 1000
  });
}

export function useManagerTeamStatus(date: string) {
  return useQuery({
    queryKey: queryKeys.managerTeamStatus(date),
    queryFn: () => opsApi.managerTeam.getStatus(date),
    enabled: !!date,
    staleTime: 60 * 1000,
    refetchInterval: 60 * 1000
  });
}

export function useLeaveRequest(id: string) {
  return useQuery({
    queryKey: queryKeys.leaveRequest(id),
    queryFn: () => leaveApi.getRequest(id),
    enabled: !!id
  });
}

export function useCreateLeaveRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: LeaveRequestCreate) => leaveApi.createRequest(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leave'] });
    }
  });
}

export function useApproveLeaveRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => opsApi.managerLeave.approve(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leave'] });
    }
  });
}

export function useRejectLeaveRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      opsApi.managerLeave.reject(id, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leave'] });
    }
  });
}

// Exception Queries
export function useExceptions(status?: string) {
  return useQuery({
    queryKey: queryKeys.exceptions(status),
    queryFn: () => opsApi.managerExceptions.list(status),
    staleTime: 2 * 60 * 1000
  });
}

export function useException(id: string) {
  return useQuery({
    queryKey: queryKeys.exception(id),
    queryFn: () => opsApi.managerExceptions.getById(id),
    enabled: !!id
  });
}

export function useResolveException() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, note }: { id: string; note: string }) => opsApi.managerExceptions.resolve(id, note),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['exceptions'] });
    }
  });
}

// Messaging (best-effort; endpoint may not exist yet)
export function useSendMessage() {
  return useMutation({
    mutationFn: (payload: OpsMessageCreate) => opsApi.messaging.sendMessage(payload)
  });
}

// HR (ADMIN-only; endpoints may not exist yet)
export function useHrPeople() {
  return useQuery({
    queryKey: queryKeys.hrPeople,
    queryFn: () => opsApi.hr.listPeople(),
    staleTime: 2 * 60 * 1000
  });
}

export function useHrLegalEntities() {
  return useQuery({
    queryKey: queryKeys.hrLegalEntities,
    queryFn: () => opsApi.hr.listLegalEntities(),
    staleTime: 10 * 60 * 1000
  });
}

export function useHrUpdatePerson() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ profileId, patch }: { profileId: string; patch: { role?: UserRole; is_active?: boolean; manager?: string | null; primary_legal_entity?: string } }) =>
      opsApi.hr.updatePerson(profileId, patch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.hrPeople });
    }
  });
}

export function useHrLeaveRequests() {
  return useQuery({
    queryKey: queryKeys.hrLeaveRequests,
    queryFn: () => opsApi.hr.listLeaveRequests(),
    staleTime: 2 * 60 * 1000
  });
}

export function useHrLeaveBalances() {
  return useQuery({
    queryKey: queryKeys.hrLeaveBalances,
    queryFn: () => opsApi.hr.listLeaveBalances(),
    staleTime: 5 * 60 * 1000
  });
}

export function useHrAdjustLeaveBalance() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ balanceId, deltaDays, reason }: { balanceId: string; deltaDays: number; reason: string }) =>
      opsApi.hr.adjustLeaveBalance(balanceId, deltaDays, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.hrLeaveBalances });
    }
  });
}

export function useHrLeaveTypes() {
  return useQuery({
    queryKey: queryKeys.hrLeaveTypes,
    queryFn: () => opsApi.hr.listLeaveTypes(),
    staleTime: 60 * 60 * 1000
  });
}

export function useHrCreateLeaveType() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: { name: string; default_allowance_days: number }) => opsApi.hr.createLeaveType(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.hrLeaveTypes });
    }
  });
}

export function useHrUpdateLeaveType() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: { name?: string; default_allowance_days?: number; is_active?: boolean } }) =>
      opsApi.hr.updateLeaveType(id, patch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.hrLeaveTypes });
    }
  });
}

export function useHrDeleteLeaveType() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => opsApi.hr.deleteLeaveType(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.hrLeaveTypes });
    }
  });
}

export function useHrClients() {
  return useQuery({
    queryKey: queryKeys.hrClients,
    queryFn: () => opsApi.hr.listClients(),
    staleTime: 10 * 60 * 1000
  });
}

export function useHrProjects() {
  return useQuery({
    queryKey: queryKeys.hrProjects,
    queryFn: () => opsApi.hr.listProjects(),
    staleTime: 10 * 60 * 1000
  });
}

export function useHrHolidays(year?: number, legalEntity?: string) {
  return useQuery({
    queryKey: queryKeys.hrHolidays(year, legalEntity),
    queryFn: () => opsApi.hr.listHolidays(year, legalEntity),
    staleTime: 10 * 60 * 1000
  });
}

export function useHrCreateHoliday() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: { date: string; name: string; country_code: string; is_public: boolean; legal_entity?: string | null }) =>
      opsApi.hr.createHoliday(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr', 'holidays'] });
    }
  });
}

export function useHrUpdateHoliday() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Partial<{ date: string; name: string; country_code: string; is_public: boolean; legal_entity?: string | null }> }) =>
      opsApi.hr.updateHoliday(id, patch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr', 'holidays'] });
    }
  });
}

export function useHrDeleteHoliday() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => opsApi.hr.deleteHoliday(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr', 'holidays'] });
    }
  });
}

export function useHrImportHolidays() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: { year: number; country_code: string; legal_entity?: string | null }) =>
      opsApi.hr.importHolidays(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr', 'holidays'] });
    }
  });
}

export function useHrHolidayImpact(startDate?: string, endDate?: string, legalEntity?: string) {
  return useQuery({
    queryKey: queryKeys.hrHolidayImpact(startDate, endDate, legalEntity),
    queryFn: () => opsApi.hr.holidayImpact(startDate as string, endDate as string, legalEntity),
    enabled: !!startDate && !!endDate,
    staleTime: 2 * 60 * 1000
  });
}

export function useHrOpenExceptions() {
  return useQuery({
    queryKey: queryKeys.hrOpenExceptions,
    queryFn: () => opsApi.hr.listOpenExceptions(),
    staleTime: 2 * 60 * 1000
  });
}
