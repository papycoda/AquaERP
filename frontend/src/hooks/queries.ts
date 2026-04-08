/**
 * React Query Hooks
 */

import type { AxiosError } from 'axios';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../api/query-keys';
import { QUERY_STALE_TIME, QUERY_REFETCH_INTERVAL } from '../api/query-constants';
import { authApi, assignmentApi, attendanceApi, timesheetApi, leaveApi } from '../api';
import { opsApi } from '../api/ops';
import type { OpsMessageCreate } from '../api/ops';
import type {
  AttendanceEventCreate,
  ClientCreateInput,
  LeaveRequestCreate,
  UserRole,
  WeeklyFlight
} from '../types';
import { setToken, setUser, clearAuth, isAdmin } from '../utils/auth';
import { queueEvent } from '../utils/offlineQueue';

// Auth Queries
export function useCurrentUser() {
  return useQuery({
    queryKey: queryKeys.currentUser,
    queryFn: () => authApi.getCurrentUser(),
    retry: false,
    staleTime: QUERY_STALE_TIME.MEDIUM,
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

export function useSetPassword() {
  return useMutation({
    mutationFn: ({ token, password, password2 }: { token: string; password: string; password2: string }) =>
      authApi.setPassword(token, password, password2)
  });
}

// Assignment Queries
export function useActiveAssignments() {
  return useQuery({
    queryKey: queryKeys.activeAssignments,
    queryFn: () => assignmentApi.getActive(),
    staleTime: QUERY_STALE_TIME.LONG,
  });
}

// Attendance Queries
export function useAttendanceDay(date: string) {
  return useQuery({
    queryKey: queryKeys.attendanceDay(date),
    queryFn: () => attendanceApi.getDay(date),
    enabled: !!date,
    staleTime: QUERY_STALE_TIME.SHORT,
  });
}

export function useAttendanceWeek(weekStart: string) {
  return useQuery({
    queryKey: queryKeys.attendanceWeek(weekStart),
    queryFn: () => attendanceApi.getWeek(weekStart),
    enabled: !!weekStart,
    staleTime: QUERY_STALE_TIME.MEDIUM,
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

// Timesheet Queries
export function useCurrentTimesheet() {
  return useQuery({
    queryKey: queryKeys.currentTimesheet,
    queryFn: () => timesheetApi.getCurrent(),
    staleTime: QUERY_STALE_TIME.MEDIUM,
  });
}

export function useSubmittedTimesheets(weekStart?: string) {
  return useQuery({
    queryKey: queryKeys.submittedTimesheets(weekStart),
    queryFn: () => opsApi.managerTimesheets.listSubmitted(weekStart),
    staleTime: QUERY_STALE_TIME.SHORT,
  });
}

export function useTimesheet(id: string) {
  return useQuery({
    queryKey: queryKeys.timesheet(id),
    queryFn: () => timesheetApi.getById(id),
    enabled: !!id,
    staleTime: QUERY_STALE_TIME.MEDIUM,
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
    staleTime: QUERY_STALE_TIME.HOUR,
  });
}

export function useLeaveBalances() {
  return useQuery({
    queryKey: queryKeys.leaveBalances,
    queryFn: () => leaveApi.getBalances(),
    staleTime: QUERY_STALE_TIME.MEDIUM,
  });
}

export function useLeaveRequests() {
  return useQuery({
    queryKey: queryKeys.leaveRequests,
    queryFn: () => leaveApi.getRequests(),
    staleTime: QUERY_STALE_TIME.SHORT,
  });
}

export function useManagerLeaveRequests() {
  return useQuery({
    queryKey: queryKeys.managerLeaveRequests,
    queryFn: () => opsApi.managerLeave.listRequests('team'),
    staleTime: QUERY_STALE_TIME.SHORT,
  });
}

export function useManagerTeamStatus(date: string) {
  return useQuery({
    queryKey: queryKeys.managerTeamStatus(date),
    queryFn: () => opsApi.managerTeam.getStatus(date),
    enabled: !!date,
    staleTime: QUERY_STALE_TIME.MINUTE,
    refetchInterval: QUERY_REFETCH_INTERVAL.MINUTE,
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
    staleTime: QUERY_STALE_TIME.SHORT,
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
    staleTime: QUERY_STALE_TIME.SHORT,
  });
}

export function useHrLegalEntities() {
  return useQuery({
    queryKey: queryKeys.hrLegalEntities,
    queryFn: () => opsApi.hr.listLegalEntities(),
    staleTime: QUERY_STALE_TIME.LONG,
  });
}

export function useHrUpdatePerson() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ profileId, patch }: { profileId: string; patch: { role?: UserRole; is_active?: boolean; manager?: string | null; primary_legal_entity?: string; is_it_staff?: boolean } }) =>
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
    staleTime: QUERY_STALE_TIME.SHORT,
  });
}

export function useHrLeaveBalances() {
  return useQuery({
    queryKey: queryKeys.hrLeaveBalances,
    queryFn: () => opsApi.hr.listLeaveBalances(),
    staleTime: QUERY_STALE_TIME.MEDIUM,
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
    staleTime: QUERY_STALE_TIME.HOUR,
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
    staleTime: QUERY_STALE_TIME.LONG,
  });
}

export function useHrCreateClient() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: ClientCreateInput) => opsApi.hr.createClient(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.hrClients });
    }
  });
}

export function useHrUpdateClient() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: { name?: string } }) => opsApi.hr.updateClient(id, patch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.hrClients });
      queryClient.invalidateQueries({ queryKey: ['hr', 'work', 'sites'] });
    }
  });
}

export function useHrProjects(clientId?: string) {
  return useQuery({
    queryKey: queryKeys.hrProjects(clientId),
    queryFn: () => opsApi.hr.listProjects(clientId),
    enabled: !!clientId,
    staleTime: QUERY_STALE_TIME.LONG,
  });
}

export function useHrSites(clientId?: string) {
  return useQuery({
    queryKey: queryKeys.hrSites(clientId),
    queryFn: () => opsApi.hr.listSites(clientId),
    enabled: !!clientId,
    staleTime: QUERY_STALE_TIME.LONG,
  });
}

export function useHrCreateSite() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: {
      client_id: string;
      name: string;
      address?: string | null;
      lat?: string | null;
      lng?: string | null;
      radius_m?: number;
    }) => opsApi.hr.createSite(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr', 'work', 'sites'] });
    }
  });
}

export function useHrUpdateSite() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      patch
    }: {
      id: string;
      patch: {
        client_id?: string;
        name?: string;
        address?: string | null;
        lat?: string | null;
        lng?: string | null;
        radius_m?: number;
      };
    }) => opsApi.hr.updateSite(id, patch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr', 'work', 'sites'] });
    }
  });
}

export function useHrHolidays(year?: number, legalEntity?: string) {
  return useQuery({
    queryKey: queryKeys.hrHolidays(year, legalEntity),
    queryFn: () => opsApi.hr.listHolidays(year, legalEntity),
    staleTime: QUERY_STALE_TIME.LONG,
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
    staleTime: QUERY_STALE_TIME.SHORT,
  });
}

export function useHrOpenExceptions() {
  return useQuery({
    queryKey: queryKeys.hrOpenExceptions,
    queryFn: () => opsApi.hr.listOpenExceptions(),
    staleTime: QUERY_STALE_TIME.SHORT,
  });
}

// HR - Staff Directory
export function useStaffDirectory(filters?: Record<string, string | boolean | undefined>) {
  return useQuery({
    queryKey: queryKeys.hrStaffDirectory(filters),
    queryFn: () => opsApi.hr.listStaffDirectory(filters),
    staleTime: QUERY_STALE_TIME.SHORT,
  });
}

export function useStaffDirectoryMember(id: string) {
  return useQuery({
    queryKey: queryKeys.hrStaffDirectoryMember(id),
    queryFn: () => opsApi.hr.getStaffDirectoryMember(id),
    enabled: !!id
  });
}

export function useUpdateStaffDirectoryMember() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: { first_name?: string; last_name?: string; email?: string; department?: string; manager?: string; role?: 'EMPLOYEE' | 'MANAGER' | 'ADMIN'; is_active?: boolean } }) =>
      opsApi.hr.updateStaffDirectoryMember(id, patch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr', 'staff-directory'] });
    }
  });
}

// HR - Assignments
export function useHrAssignmentsList(filters?: Record<string, string | boolean | undefined>) {
  return useQuery({
    queryKey: queryKeys.hrAssignments(filters),
    queryFn: () => opsApi.hr.listAssignments(filters),
    staleTime: QUERY_STALE_TIME.SHORT,
  });
}

// HR - User Approvals (role-aware list: HR pending queue, IT own requests)
export function usePendingProvisioning(statusFilter?: 'ALL' | 'PENDING_HR' | 'ACTIVE' | 'REJECTED') {
  const canReadPendingProvisioning = isAdmin();
  const effectiveStatus = statusFilter || (canReadPendingProvisioning ? 'PENDING_HR' : 'ALL');
  const provisioningScope = canReadPendingProvisioning ? 'pending' : 'mine';

  return useQuery({
    queryKey: ['hr', 'provisioning', provisioningScope, effectiveStatus, canReadPendingProvisioning],
    queryFn: () =>
      canReadPendingProvisioning
        ? opsApi.hr.listPendingProvisioning(effectiveStatus)
        : opsApi.hr.listMyProvisioning(effectiveStatus),
    staleTime: QUERY_STALE_TIME.SHORT,
    refetchInterval: QUERY_REFETCH_INTERVAL.THIRTY_SECONDS,
  });
}

// Simpler alias
export const usePendingApproval = usePendingProvisioning;

export function useCreateUserProvisioning() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: { email: string; first_name: string; last_name: string; birth_date?: string | null; legal_entity_id: string; department_id?: string; role?: 'EMPLOYEE' | 'MANAGER' | 'ADMIN'; is_it_staff?: boolean; notes?: string }) =>
      opsApi.hr.createUserProvisioning(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.hrPendingProvisioning });
      queryClient.invalidateQueries({ queryKey: queryKeys.hrMyProvisioning });
      queryClient.invalidateQueries({ queryKey: ['hr', 'staff-directory'] });
    }
  });
}

// Simpler alias
export const useCreateUserApproval = useCreateUserProvisioning;

export function useApproveProvisioning() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, notes }: { id: string; notes?: string }) => opsApi.hr.approveProvisioning(id, notes),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.hrPendingProvisioning });
      queryClient.invalidateQueries({ queryKey: queryKeys.hrMyProvisioning });
      queryClient.invalidateQueries({ queryKey: ['hr', 'staff-directory'] });
    }
  });
}

// Simpler alias
export const useApproveApproval = useApproveProvisioning;

export function useRejectProvisioning() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => opsApi.hr.rejectProvisioning(id, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.hrPendingProvisioning });
      queryClient.invalidateQueries({ queryKey: queryKeys.hrMyProvisioning });
    }
  });
}

// Simpler alias
export const useRejectApproval = useRejectProvisioning;

export function useResendProvisioningInvite() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id }: { id: string }) => opsApi.hr.resendProvisioningInvite(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.hrPendingProvisioning });
      queryClient.invalidateQueries({ queryKey: queryKeys.hrMyProvisioning });
    }
  });
}

// Weekly Flights
export function useWeeklyFlights(weekStart: string) {
  return useQuery({
    queryKey: queryKeys.hrWeeklyFlights(weekStart),
    queryFn: () => opsApi.hr.flights.getForWeek(weekStart),
    enabled: !!weekStart,
    staleTime: QUERY_STALE_TIME.MEDIUM,
  });
}

export function useSaveWeeklyFlights() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ weekStart, flights }: { weekStart: string; flights: Array<Omit<WeeklyFlight, 'id'>> }) =>
      opsApi.hr.flights.saveForWeek(weekStart, flights),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.hrWeeklyFlights(variables.weekStart) });
    }
  });
}

export function useDeleteFlight() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (flightId: string) => opsApi.hr.flights.delete(flightId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr', 'weekly-flights'] });
    }
  });
}

// Offboarding
export function useOffboardEmployee() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ employeeId, payload }: {
      employeeId: string;
      payload: {
        exit_date: string;
        exit_reason: string;
        exit_reason_other?: string;
        property_retrieved: boolean;
        property_notes?: string;
      }
    }) => opsApi.hr.offboardEmployee(employeeId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr', 'people'] });
      queryClient.invalidateQueries({ queryKey: ['hr', 'staff-directory'] });
    }
  });
}

export function useUpdateOnboardingStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ employeeId, status }: { employeeId: string; status: string }) =>
      opsApi.hr.updateOnboardingStatus(employeeId, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr', 'people'] });
    }
  });
}

// ============================================================
// Notification Hooks
// ============================================================

export function useNotifications() {
  return useQuery({
    queryKey: queryKeys.notifications,
    queryFn: () => opsApi.notifications.list(),
    staleTime: QUERY_STALE_TIME.MINUTE,
    refetchInterval: QUERY_REFETCH_INTERVAL.TWO_MINUTES,
  });
}

export function useUnreadCount() {
  return useQuery({
    queryKey: queryKeys.unreadCount,
    queryFn: () => opsApi.notifications.getUnreadCount(),
    staleTime: 30 * 1000, // 30 seconds - kept as specific value
    refetchInterval: QUERY_REFETCH_INTERVAL.MINUTE,
  });
}

export function useMarkAsRead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (notificationId: string) => opsApi.notifications.markAsRead(notificationId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    }
  });
}

export function useMarkAllAsRead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => opsApi.notifications.markAllAsRead(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    }
  });
}

export function useNotificationPreferences() {
  return useQuery({
    queryKey: queryKeys.notificationPreferences,
    queryFn: () => opsApi.notifications.getPreferences(),
    staleTime: QUERY_STALE_TIME.LONG,
  });
}

export function useUpdateNotificationPreferences() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (prefs: Partial<{
      enable_in_app: boolean;
      enable_missed_clock_in: boolean;
      enable_forgot_clock_out: boolean;
      enable_still_clocked_in: boolean;
      enable_email: boolean;
      email_missed_clock_in: boolean;
      email_forgot_clock_out: boolean;
      email_still_clocked_in: boolean;
      email_daily_summary: boolean;
    }>) => opsApi.notifications.updatePreferences(prefs),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications', 'preferences'] });
    }
  });
}
