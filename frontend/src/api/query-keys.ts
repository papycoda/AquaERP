/**
 * React Query Keys
 */

import type { PerformanceAppraisalFilters } from '../types';

export const queryKeys = {
  // Auth
  currentUser: ['auth', 'me'] as const,

  // Assignments
  activeAssignments: ['assignments', 'active'] as const,

  // Attendance
  attendanceDay: (date: string) => ['attendance', 'day', date] as const,
  attendanceWeek: (weekStart: string) => ['attendance', 'week', weekStart] as const,

  // Timesheets
  currentTimesheet: ['timesheets', 'current'] as const,
  submittedTimesheets: (weekStart?: string) => ['timesheets', 'submitted', weekStart || 'all'] as const,
  timesheet: (id: string) => ['timesheets', id] as const,

  // Leave
  leaveTypes: ['leave', 'types'] as const,
  leaveBalances: ['leave', 'balances'] as const,
  leaveRequests: ['leave', 'requests'] as const,
  managerLeaveRequests: ['leave', 'requests', 'team'] as const,
  managerTeamStatus: (date?: string) => ['manager', 'team', 'status', date || 'today'] as const,
  leaveRequest: (id: string) => ['leave', 'requests', id] as const,

  // Exceptions
  exceptions: (status?: string) => ['exceptions', status] as const,
  exception: (id: string) => ['exceptions', id] as const,

  // HR
  hrPeople: ['hr', 'people'] as const,
  hrPerson: (id: string) => ['hr', 'people', id] as const,
  hrLegalEntities: ['hr', 'legal-entities'] as const,
  hrLeaveRequests: ['hr', 'leave', 'requests'] as const,
  hrLeaveBalances: ['hr', 'leave', 'balances'] as const,
  hrLeaveTypes: ['hr', 'leave', 'types'] as const,
  hrLeaveType: (id: string) => ['hr', 'leave', 'types', id] as const,
  hrLeaveBalance: (id: string) => ['hr', 'leave', 'balances', id] as const,
  hrClients: ['hr', 'work', 'clients'] as const,
  hrProjects: (clientId?: string) => ['hr', 'work', 'projects', clientId || 'all'] as const,
  hrSites: (clientId?: string) => ['hr', 'work', 'sites', clientId || 'all'] as const,
  hrHolidays: (year?: number, legalEntity?: string) => ['hr', 'holidays', year ?? 'all', legalEntity ?? 'all'] as const,
  hrHolidayImpact: (startDate?: string, endDate?: string, legalEntity?: string) =>
    ['hr', 'holidays', 'impact', startDate ?? '', endDate ?? '', legalEntity ?? 'all'] as const,
  hrOpenExceptions: ['hr', 'exceptions', 'open'] as const,

  // HR - Staff Directory
  hrStaffDirectory: (filters?: Record<string, string | boolean | undefined>) =>
    ['hr', 'staff-directory', filters] as const,
  hrStaffDirectoryMember: (id: string) => ['hr', 'staff-directory', id] as const,

  // HR - Assignments
  hrAssignments: (filters?: { employee_id?: string; client_id?: string; project_id?: string; is_active?: boolean; search?: string } | undefined) =>
    ['hr', 'assignments', filters] as const,
  hrAssignment: (id: string) => ['hr', 'assignments', id] as const,

  // HR - Provisioning
  hrPendingProvisioning: ['hr', 'provisioning', 'pending'] as const,
  hrPendingProvisioningByStatus: (status?: string) =>
    ['hr', 'provisioning', 'pending', status || 'PENDING_HR'] as const,
  hrMyProvisioning: ['hr', 'provisioning', 'mine'] as const,
  hrMyProvisioningByStatus: (status?: string) =>
    ['hr', 'provisioning', 'mine', status || 'ALL'] as const,
  hrProvisioning: (id: string) => ['hr', 'provisioning', id] as const,

  // HR - Weekly Flights
  hrWeeklyFlights: (weekStart: string) => ['hr', 'weekly-flights', weekStart] as const,

  // Notifications
  notifications: ['notifications'] as const,
  unreadCount: ['notifications', 'unread-count'] as const,
  notificationPreferences: ['notifications', 'preferences'] as const
};

export const performanceKeys = {
  all: ['performance'] as const,
  people: () => [...performanceKeys.all, 'people'] as const,
  ratingScales: () => [...performanceKeys.all, 'rating-scales'] as const,
  templates: () => [...performanceKeys.all, 'templates'] as const,
  template: (id: string) => [...performanceKeys.templates(), id] as const,
  cycles: () => [...performanceKeys.all, 'cycles'] as const,
  cycle: (id: string) => [...performanceKeys.cycles(), id] as const,
  appraisals: (filters?: PerformanceAppraisalFilters) =>
    [...performanceKeys.all, 'appraisals', filters ?? {}] as const,
  appraisal: (id: string) => [...performanceKeys.all, 'appraisal', id] as const,
  developmentPlans: (appraisalId: string) =>
    [...performanceKeys.all, 'development-plans', appraisalId] as const,
  dashboardHR: (cycleId?: string) =>
    [...performanceKeys.all, 'dashboard', 'hr', cycleId ?? 'all'] as const,
  dashboardManager: (cycleId?: string) =>
    [...performanceKeys.all, 'dashboard', 'manager', cycleId ?? 'all'] as const,
};
