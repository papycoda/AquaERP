/**
 * React Query Hooks
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../api/query-keys';
import { authApi, assignmentApi, attendanceApi, worklogApi, timesheetApi, leaveApi, exceptionApi } from '../api';
import type {
  AttendanceEventCreate,
  WorkLogEntryCreate,
  LeaveRequestCreate,
  ExceptionResolve
} from '../types';
import { setToken, setUser, clearAuth, getUser } from '../utils/auth';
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
        // Queue the event for later
        const queued = queueEvent(data);
        return { success: false, queued, error };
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
    mutationFn: (id: string) => timesheetApi.approve(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['timesheets'] });
    }
  });
}

export function useRejectTimesheet() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      timesheetApi.reject(id, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['timesheets'] });
    }
  });
}

export function useBulkApproveTimesheets() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (weekStart?: string) => timesheetApi.bulkApprove(weekStart),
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
  const user = getUser();
  const isManager = user?.employee_profile?.role === 'MANAGER' || user?.employee_profile?.role === 'ADMIN';

  return useQuery({
    queryKey: queryKeys.leaveRequests,
    queryFn: () => leaveApi.getRequests(),
    staleTime: 2 * 60 * 1000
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
    mutationFn: (id: string) => leaveApi.approveRequest(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leave'] });
    }
  });
}

export function useRejectLeaveRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      leaveApi.rejectRequest(id, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leave'] });
    }
  });
}

// Exception Queries
export function useExceptions(status?: string) {
  return useQuery({
    queryKey: queryKeys.exceptions(status),
    queryFn: () => exceptionApi.list(status),
    staleTime: 2 * 60 * 1000
  });
}

export function useException(id: string) {
  return useQuery({
    queryKey: queryKeys.exception(id),
    queryFn: () => exceptionApi.getById(id),
    enabled: !!id
  });
}

export function useResolveException() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: ExceptionResolve }) =>
      exceptionApi.resolve(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['exceptions'] });
    }
  });
}
