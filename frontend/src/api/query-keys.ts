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
  timesheet: (id: string) => ['timesheets', id] as const,

  // Leave
  leaveTypes: ['leave', 'types'] as const,
  leaveBalances: ['leave', 'balances'] as const,
  leaveRequests: ['leave', 'requests'] as const,
  leaveRequest: (id: string) => ['leave', 'requests', id] as const,

  // Exceptions
  exceptions: (status?: string) => ['exceptions', status] as const,
  exception: (id: string) => ['exceptions', id] as const
};
