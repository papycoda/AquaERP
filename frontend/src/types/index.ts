// Core Types
export interface User {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  full_name?: string;
  birth_date?: string | null;
  is_active: boolean;
}

export type UserRole = 'EMPLOYEE' | 'MANAGER' | 'ADMIN';

export interface EmployeeProfile {
  id: string;
  org: string;
  user_id: string;
  user?: User;
  primary_legal_entity: string;
  legal_entity_name?: string;
  department?: string;
  department_name?: string;
  manager?: string | null;
  manager_name?: string | null;
  role: UserRole;
  is_it_staff?: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  onboarding_status?: 'PENDING' | 'IN_PROGRESS' | 'COMPLETE';
  exit_date?: string | null;
  exit_reason?: string | null;
  property_retrieved?: boolean | null;
  property_notes?: string | null;
}

export interface LegalEntity {
  id: string;
  org: string;
  name: string;
  code: string;
}

export interface CurrentUser {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  employee_profile: EmployeeProfile;
}

export interface LoginResponse {
  token: string;
  user: CurrentUser;
}

export type TeamMemberCurrentStatus = 'PRESENT' | 'ABSENT' | 'ON_LEAVE';

export interface ManagerTeamMemberStatus {
  id: string;
  name: string;
  avatar_url?: string | null;
  status: TeamMemberCurrentStatus;
  clocked_in_at?: string | null;
  clocked_out_at?: string | null;
  minutes_worked: number;
  on_break: boolean;
  has_unsubmitted_timesheet: boolean;
  pending_leave_requests: number;
}

export interface ManagerTeamStatus {
  date: string;
  team_members: ManagerTeamMemberStatus[];
  summary: {
    total_team_members: number;
    present_today: number;
    absent_today: number;
    on_leave: number;
    unsubmitted_timesheets: number;
  };
}

// Assignment Types
export type AssignmentStatus = 'ACTIVE' | 'ENDED' | 'SCHEDULED';

export interface Assignment {
  id: string;
  org: string;
  employee?: string;
  employee_name?: string;
  employee_email?: string;
  legal_entity: string;
  legal_entity_name?: string;
  client: string;
  client_name: string;
  project: string;
  project_name: string;
  site?: string;
  site_name?: string;
  policy: 'CAPTURE_ONLY' | 'STRICT_SITE' | 'ADHOC';
  start_date?: string;
  end_date?: string;
  is_active: boolean;
  status?: AssignmentStatus;
  duration_days?: number;
  work_area?: string;
  check_in_lat?: number;
  check_in_lng?: number;
  check_in_time?: string;
  created_at: string;
  updated_at: string;
}

export interface Client {
  id: string;
  org: string;
  name: string;
  created_at: string;
  updated_at: string;
}

export interface ClientCreateInput {
  name: string;
  initial_project_name?: string;
  initial_site_name?: string;
  initial_site_address?: string | null;
  initial_site_lat?: string | null;
  initial_site_lng?: string | null;
  initial_site_radius_m?: number;
}

export interface ClientUpdateInput {
  name?: string;
}

export interface ClientCreateResult extends Client {
  created_project_id?: string | null;
  created_site_id?: string | null;
}

export interface Project {
  id: string;
  org: string;
  client: string;
  client_name: string;
  name: string;
  created_at: string;
  updated_at: string;
}

export interface ClientSite {
  id: string;
  org: string;
  client: string;
  client_name: string;
  name: string;
  address?: string | null;
  lat?: string | null;
  lng?: string | null;
  radius_m: number;
  created_at: string;
  updated_at: string;
}

export interface ClientSiteCreateInput {
  client_id: string;
  name: string;
  address?: string | null;
  lat?: string | null;
  lng?: string | null;
  radius_m?: number;
}

export interface ClientSiteUpdateInput {
  client_id?: string;
  name?: string;
  address?: string | null;
  lat?: string | null;
  lng?: string | null;
  radius_m?: number;
}

export interface Task {
  id: string;
  org: string;
  project: string;
  project_name: string;
  name: string;
}

// Attendance Types
export type AttendanceEventType = 'IN' | 'OUT' | 'BREAK_START' | 'BREAK_END';
export type AttendanceEventStatus = 'OK' | 'FLAGGED';

export interface AttendanceEvent {
  id: string;
  org: string;
  employee: string;
  employee_name?: string;
  assignment: string;
  assignment_details?: Assignment;
  type: AttendanceEventType;
  server_ts: string;
  client_ts?: string | null;
  lat?: number | null;
  lng?: number | null;
  accuracy_m?: number | null;
  device_id: string;
  ip?: string | null;
  user_agent?: string | null;
  status: AttendanceEventStatus;
}

export interface AttendanceEventCreate {
  assignment_id: string;
  type: AttendanceEventType;
  client_ts?: string | null;
  lat?: number | null;
  lng?: number | null;
  accuracy_m?: number | null;
  device_id: string;
  ip?: string | null;
  user_agent?: string | null;
}

export interface AttendanceEventResponse {
  event: AttendanceEvent;
  flags_created: number;
  flag_ids: string[];
}

export interface AttendanceDay {
  date: string;
  minutes_worked: number;
  minutes_break: number;
  last_event_type?: AttendanceEventType | null;
  last_event_time?: string | null;
  events?: AttendanceEvent[];
  extra_minutes?: number;
  flags: string[];
  status: string;
}

export interface AttendanceWeek {
  week_start: string;
  days: AttendanceDay[];
}

// Timesheet Types
export type TimesheetStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED';

export interface Timesheet {
  id: string;
  org: string;
  employee: string;
  employee_name?: string;
  week_start: string;
  week_end?: string;
  total_attendance_minutes: number;
  expected_minutes: number;
  extra_minutes: number;
  status: TimesheetStatus;
  submitted_at?: string;
  locked_at?: string;
  approved_at?: string;
  approved_by?: string;
  approved_by_name?: string;
  rejection_reason?: string;
  daily_breakdown?: Array<{
    date: string;
    attendance_minutes: number;
    break_minutes: number;
    flags_count: number;
  }>;
  created_at?: string;
  updated_at?: string;
}

// Leave Types
export type LeaveRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export interface LeaveType {
  id: string;
  org: string;
  name: string;
  default_allowance_days: number;
  code?: string;
  description?: string;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface LeaveBalance {
  id: string;
  org: string;
  employee: string;
  leave_type: string;
  leave_type_name?: string;
  year: number;
  balance_days: number;
  used_days?: number;
  pending_days?: number;
  created_at?: string;
  updated_at?: string;
}

export interface LeaveRequest {
  id: string;
  org: string;
  employee: string;
  employee_name?: string;
  leave_type: string;
  leave_type_name?: string;
  start_date: string;
  end_date: string;
  working_days: number;
  reason?: string;
  status: LeaveRequestStatus;
  approver?: string;
  approver_name?: string;
  rejection_reason?: string;
  decided_at?: string;
  created_at?: string;
  updated_at?: string;
}

export interface LeaveRequestCreate {
  leave_type_id: string;
  start_date: string;
  end_date: string;
  reason?: string;
}

// Holiday Types
export interface Holiday {
  id: string;
  org: string;
  legal_entity?: string | null;
  legal_entity_name?: string | null;
  date: string;
  name: string;
  country_code: string;
  source: 'NAGER' | 'OVERRIDE';
  is_public: boolean;
  is_override: boolean;
}

export interface HolidayImportPayload {
  year: number;
  country_code: string;
  legal_entity?: string | null;
}

export interface HolidayImpact {
  range: {
    start_date: string;
    end_date: string;
  };
  legal_entity?: string | null;
  holiday_days: number;
  holidays: Holiday[];
  attendance_events_on_holidays: number;
  approved_leave_requests_overlapping: number;
  pending_leave_requests_overlapping: number;
  impacted_employees: number;
}

// Exception Types
export type ExceptionStatus = 'OPEN' | 'RESOLVED';
export type ExceptionSeverity = 'LOW' | 'MEDIUM' | 'HIGH';
export type ExceptionCode =
  | 'GPS_ISSUE'
  | 'SUSPICIOUS_ACTIVITY'
  | 'SESSION_ERROR'
  | 'GEOFENCE_VIOLATION'
  | 'MISSING_CLOCK_OUT';

export type RawExceptionCode =
  | ExceptionCode
  | 'GPS_MISSING'
  | 'GPS_POOR_ACCURACY'
  | 'DEVICE_CHANGED'
  | 'OFFLINE_CLOCK'
  | 'BURST_EVENTS'
  | 'OVERLAPPING_SESSION'
  | 'OUT_WITHOUT_IN'
  | 'BREAK_OVERLAP'
  | 'BREAK_END_WITHOUT_START'
  | 'OUTSIDE_GEOFENCE';

export interface ExceptionFlag {
  id: string;
  org: string;
  employee: string;
  employee_name?: string;
  manager?: string;
  manager_name?: string;
  code: ExceptionCode;
  raw_code?: RawExceptionCode;
  severity: ExceptionSeverity;
  entity_type?: string;
  entity_id?: string;
  description?: string;
  note?: string;
  status: ExceptionStatus;
  resolved_at?: string;
  resolved_by?: string;
  resolved_by_name?: string;
  resolution_note?: string;
  created_at?: string;
  updated_at?: string;
}

export interface ExceptionResolve {
  note?: string;
}

// Assignment Input Types
export interface AssignmentCreateInput {
  employee: string;
  legal_entity: string;
  client: string;
  project: string;
  site?: string;
  work_area?: string;
  policy?: 'CAPTURE_ONLY' | 'STRICT_SITE' | 'ADHOC';
  start_date?: string;
  end_date?: string;
}

export interface AssignmentUpdateInput {
  policy?: 'CAPTURE_ONLY' | 'STRICT_SITE' | 'ADHOC';
  start_date?: string;
  end_date?: string;
  is_active?: boolean;
  site?: string;
  work_area?: string;
}

// Assignment End Input
export interface AssignmentEndInput {
  id: string;
  end_date?: string;
  reason?: string;
}

// Paginated Response Type
export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

// Queued Event (Offline)
export interface QueuedAttendanceEvent {
  id: string;
  payload: AttendanceEventCreate;
  timestamp: number;
  retryCount: number;
  lastError?: string;
}

// API Error Response
export interface ApiError {
  error?: string;
  code?: string;
  detail?: string;
  non_field_errors?: string[];
}

// ============================================================
// HR Module Types
// ============================================================

// Staff Directory Types
export interface StaffDirectoryFilters {
  search?: string;
  legal_entity?: string;
  department?: string;
  role?: 'EMPLOYEE' | 'MANAGER' | 'ADMIN';
  is_active?: boolean;
}

export interface StaffDirectoryEdit {
  first_name?: string;
  last_name?: string;
  email?: string;
  department?: string;
  manager?: string;
  role?: 'EMPLOYEE' | 'MANAGER' | 'ADMIN';
  primary_legal_entity?: string;
  is_active?: boolean;
}

// Assignment Bulk Types
export interface BulkAssignmentRequest {
  employee_ids: string[];
  client_id: string;
  project_id: string;
  site_id?: string;
  work_area?: string;
  start_date?: string;
  end_date?: string;
  policy?: 'CAPTURE_ONLY' | 'STRICT_SITE' | 'ADHOC';
}

export interface BulkAssignmentResponse {
  created: string[];
  failed?: Array<{ id: string; error: string }>;
}

// Assignment GPS Types - extends Assignment with GPS tracking fields
export interface AssignmentWithGPS extends Assignment {
  work_area?: string;
  check_in_lat?: number;
  check_in_lng?: number;
  check_in_time?: string;
}

// User Approval Types (simplified names, backend uses "provisioning")
export type ApprovalStatus = 'PENDING_HR' | 'ACTIVE' | 'REJECTED';

export interface ApprovalRequest {
  id: string;
  status: ApprovalStatus;
  requested_by?: string;
  requested_by_name: string;
  employee_profile?: string;
  employee_name: string;
  employee_email: string;
  approved_by?: string;
  approved_by_name?: string;
  notes?: string;
  approved_at?: string;
  created_at: string;
  updated_at?: string;
}

// Legacy aliases (backend uses "provisioning")
export type ProvisioningStatus = ApprovalStatus;
export type ProvisioningRequest = ApprovalRequest;

// Extended Employee Profile with IT staff flag
export interface EmployeeProfileWithITStaff extends EmployeeProfile {
  is_it_staff?: boolean;
}

// ============================================================
// Weekly Report Types
// ============================================================

export interface WeeklyFlight {
  id?: string;
  week_start: string;
  employee_id: string;
  employee_name: string;
  destination: string;
  cost: number;
}

// ============================================================
// Notification Types
// ============================================================

export type NotificationType = 'REMINDER' | 'ALERT' | 'SUMMARY';

export interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  action_link?: string | null;
  action_label?: string | null;
  is_read: boolean;
  read_at?: string | null;
  created_at: string;
  recipient_name?: string;
  recipient_email?: string;
}

export interface NotificationListResponse {
  notifications: Notification[];
  unread_count: number;
}

export interface NotificationPreference {
  id: string;
  employee: string;
  employee_name?: string;
  employee_email?: string;
  enable_in_app: boolean;
  enable_missed_clock_in: boolean;
  enable_forgot_clock_out: boolean;
  enable_still_clocked_in: boolean;
  enable_email: boolean;
  email_missed_clock_in: boolean;
  email_forgot_clock_out: boolean;
  email_still_clocked_in: boolean;
  email_daily_summary: boolean;
  work_start_time: string;
  work_end_time: string;
  late_threshold: string;
}

export * from './performance';
