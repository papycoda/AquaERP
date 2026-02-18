/**
 * React Query Keys
 */

export const queryKeys = {
  // Auth
  currentUser: ['auth', 'me'] as const,

  // Assignments
  activeAssignments: ['assignments', 'active'] as const,

  // Attendance
  attendanceDay: (date: string) => ['attendance', 'day', date] as const,
  attendanceWeek: (weekStart: string) => ['attendance', 'week', weekStart] as const,

  // Worklogs
  worklogWeek: (weekStart: string) => ['worklogs', 'week', weekStart] as const,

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
  hrLegalEntities: ['hr', 'legal-entities'] as const,
  hrLeaveRequests: ['hr', 'leave', 'requests'] as const,
  hrLeaveBalances: ['hr', 'leave', 'balances'] as const,
  hrLeaveTypes: ['hr', 'leave', 'types'] as const,
  hrClients: ['hr', 'work', 'clients'] as const,
  hrProjects: ['hr', 'work', 'projects'] as const,
  hrHolidays: (year?: number, legalEntity?: string) => ['hr', 'holidays', year ?? 'all', legalEntity ?? 'all'] as const,
  hrHolidayImpact: (startDate?: string, endDate?: string, legalEntity?: string) =>
    ['hr', 'holidays', 'impact', startDate ?? '', endDate ?? '', legalEntity ?? 'all'] as const,
  hrOpenExceptions: ['hr', 'exceptions', 'open'] as const
};
