export type PerformanceTemplateStatus = 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
export type PerformanceScoringModel =
  | 'PRIMARY_ONLY'
  | 'WEIGHTED_AVERAGE'
  | 'AVERAGE_ALL'
  | 'SELF_PLUS_PRIMARY';
export type PerformanceSectionType = 'RATING' | 'TARGET_ACTUAL' | 'TEXT';
export type PerformanceItemType = 'RATING' | 'TARGET_ACTUAL' | 'TEXT';
export type PerformanceCycleStatus =
  | 'DRAFT'
  | 'OPEN_SELF_REVIEW'
  | 'OPEN_REVIEW'
  | 'OPEN_SIGNOFF'
  | 'CLOSED'
  | 'LOCKED';
export type AppraisalStatus =
  | 'NOT_ASSIGNED'
  | 'ASSIGNED'
  | 'SELF_REVIEW'
  | 'UNDER_REVIEW'
  | 'READY'
  | 'PENDING_SIGNOFF'
  | 'PUBLISHED'
  | 'ACKNOWLEDGED'
  | 'LOCKED';
export type ReviewerRole = 'SELF' | 'PRIMARY' | 'SECONDARY' | 'DEPARTMENT_HEAD';
export type ReviewerContributionMode = 'OFFICIAL' | 'ADVISORY' | 'NONE';
export type ReviewerAssignmentStatus = 'PENDING' | 'IN_PROGRESS' | 'SUBMITTED' | 'SKIPPED';
export type AppraisalScoreContext = 'SELF' | 'PRIMARY' | 'SECONDARY' | 'OFFICIAL';
export type SignoffRole = 'EMPLOYEE' | 'MANAGER' | 'HR' | 'DEPARTMENT_HEAD';
export type SignoffAction = 'APPROVE' | 'ACKNOWLEDGE' | 'REQUEST_CHANGES' | 'REJECT';
export type DevelopmentPlanStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETE' | 'CANCELLED';

export interface RatingScaleOption {
  id: string;
  value: number;
  label: string;
  description?: string;
  sort_order: number;
}

export interface RatingScale {
  id: string;
  name: string;
  code: string;
  min_value: number;
  max_value: number;
  normalized_to?: number | null;
  is_default?: boolean;
  is_active?: boolean;
  options: RatingScaleOption[];
}

export interface PerformanceTemplateScope {
  id: string;
  department?: string | null;
  department_name?: string | null;
  priority: number;
  is_active: boolean;
}

export interface PerformanceTemplateItem {
  id: string;
  key: string;
  label: string;
  description?: string;
  item_type: PerformanceItemType;
  weight: number;
  rating_scale?: string | null;
  rating_scale_detail?: RatingScale | null;
  is_required: boolean;
  affects_score: boolean;
  sort_order: number;
  visibility_rules?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}

export interface PerformanceTemplateSection {
  id: string;
  key: string;
  title: string;
  section_type: PerformanceSectionType;
  weight: number;
  sort_order: number;
  is_scored: boolean;
  is_required: boolean;
  items: PerformanceTemplateItem[];
}

export interface PerformanceTemplate {
  id: string;
  name: string;
  code: string;
  version: number;
  status: PerformanceTemplateStatus;
  scoring_model: PerformanceScoringModel;
  scoring_params?: Record<string, unknown>;
  normalization_target?: number | null;
  signoff_policy?: Record<string, unknown>;
  activated_at?: string | null;
  sections: PerformanceTemplateSection[];
  scopes?: PerformanceTemplateScope[];
  created_at?: string;
  updated_at?: string;
}

export interface PerformanceCycleSummary {
  total_appraisals: number;
  assigned: number;
  in_progress: number;
  pending_signoff: number;
  published: number;
  acknowledged: number;
  locked: number;
}

export interface PerformanceCycle {
  id: string;
  name: string;
  code: string;
  frequency: string;
  period_label: string;
  start_date: string;
  self_review_deadline: string;
  reviewer_deadline: string;
  signoff_deadline: string;
  lock_date: string;
  status: PerformanceCycleStatus;
  default_template?: string | null;
  default_template_name?: string | null;
  summary?: PerformanceCycleSummary;
  created_at?: string;
  updated_at?: string;
}

export interface AppraisalReviewerAssignment {
  id: string;
  reviewer?: string;
  reviewer_name?: string;
  reviewer_role: ReviewerRole;
  contribution_mode: ReviewerContributionMode;
  score_weight: number;
  status: ReviewerAssignmentStatus;
  due_date?: string | null;
  submitted_at?: string | null;
}

export interface AppraisalResponse {
  id: string;
  template_item: string;
  reviewer_assignment?: string;
  numeric_value?: number | null;
  text_value?: string;
  json_value?: Record<string, unknown>;
  is_submitted: boolean;
}

export interface AppraisalSectionScore {
  id: string;
  template_section: string;
  template_section_title?: string;
  score_context: AppraisalScoreContext;
  raw_score: number;
  weighted_score: number;
  normalized_score?: number | null;
  calculated_at?: string;
}

export interface AppraisalSignoff {
  id: string;
  signoff_role: SignoffRole;
  action: SignoffAction;
  actor_name?: string;
  comment?: string;
  acted_at: string;
}

export interface DevelopmentPlan {
  id: string;
  title: string;
  development_area: string;
  action_item: string;
  owner?: string;
  owner_name?: string;
  target_date: string;
  status: DevelopmentPlanStatus;
}

export interface AppraisalRecord {
  id: string;
  cycle: string;
  cycle_name?: string;
  period_label?: string;
  employee: string;
  employee_name?: string;
  employee_department_name?: string | null;
  template?: string;
  template_name?: string;
  template_version?: number;
  template_snapshot?: PerformanceTemplateSnapshot | null;
  status: AppraisalStatus;
  official_score?: number | null;
  official_rating_label?: string | null;
  self_score?: number | null;
  variance_score?: number | null;
  published_at?: string | null;
  acknowledged_at?: string | null;
  reviewer_assignments: AppraisalReviewerAssignment[];
  responses: AppraisalResponse[];
}

export interface PerformanceActorContext {
  viewer_scope: 'subject' | 'reviewer' | 'admin' | 'none';
  is_subject: boolean;
  can_view: boolean;
  can_save_draft: boolean;
  can_submit_self: boolean;
  can_submit_review: boolean;
  can_publish: boolean;
  can_acknowledge: boolean;
  can_manage_workflow?: boolean;
  can_override_content?: boolean;
  editable_assignment_ids: string[];
  current_assignment?: AppraisalReviewerAssignment | null;
  allowed_actions: string[];
}

export interface PerformanceTemplateSnapshotItem {
  id?: string;
  key: string;
  label: string;
  description?: string;
  item_type: PerformanceItemType;
  weight?: number;
  is_required?: boolean;
  affects_score?: boolean;
  rating_scale?: string | null;
  rating_scale_detail?: RatingScale | null;
  rating_scale_options?: RatingScaleOption[];
  sort_order?: number;
  metadata?: Record<string, unknown>;
}

export interface PerformanceTemplateSnapshotSection {
  id?: string;
  key: string;
  title: string;
  section_type: PerformanceSectionType;
  weight?: number;
  sort_order?: number;
  is_scored?: boolean;
  is_required?: boolean;
  items: PerformanceTemplateSnapshotItem[];
}

export interface PerformanceTemplateSnapshot {
  id?: string;
  name?: string;
  code?: string;
  version?: number;
  scoring_model?: PerformanceScoringModel;
  signoff_policy?: Record<string, unknown>;
  sections: PerformanceTemplateSnapshotSection[];
}

export interface AppraisalDetailResponse {
  appraisal: AppraisalRecord;
  actor_context: PerformanceActorContext | null;
  template_snapshot?: PerformanceTemplateSnapshot | null;
  section_scores?: AppraisalSectionScore[];
  signoffs?: AppraisalSignoff[];
  development_plans?: DevelopmentPlan[];
}

export interface PerformanceActionResponse {
  message?: string;
  status?: string;
}

export interface AppraisalDraftResponseInput {
  template_item?: string;
  template_item_key: string;
  numeric_value?: number | null;
  text_value?: string;
  json_value?: Record<string, unknown>;
}

export interface PerformanceAppraisalFilters {
  cycle_id?: string;
  status?: AppraisalStatus | '';
  scope?: 'mine' | 'manager' | 'hr';
  reviewer_role?: ReviewerRole | '';
  search?: string;
}

export interface DashboardStatusCount {
  status: AppraisalStatus;
  count: number;
}

export interface HRPerformanceDashboardData {
  summary: {
    total_appraisals: number;
    awaiting_self_review: number;
    awaiting_manager_review: number;
    pending_signoff: number;
    published: number;
    acknowledged: number;
  };
  by_status: DashboardStatusCount[];
  cycles: PerformanceCycle[];
  recent_appraisals: AppraisalRecord[];
}

export interface ManagerPerformanceDashboardData {
  summary: {
    assigned_reviews: number;
    submitted_reviews: number;
    overdue_reviews: number;
    published_team_reviews: number;
  };
  by_status: DashboardStatusCount[];
  appraisals: AppraisalRecord[];
}

export interface PerformanceTemplateItemInput {
  key: string;
  label: string;
  description?: string;
  item_type: PerformanceItemType;
  weight?: number;
  rating_scale?: string | null;
  is_required?: boolean;
  affects_score?: boolean;
  sort_order?: number;
}

export interface PerformanceTemplateSectionInput {
  key: string;
  title: string;
  section_type: PerformanceSectionType;
  weight?: number;
  sort_order?: number;
  is_scored?: boolean;
  is_required?: boolean;
  items: PerformanceTemplateItemInput[];
}

export interface PerformanceTemplateCreateInput {
  name: string;
  code: string;
  scoring_model: PerformanceScoringModel;
  normalization_target?: number | null;
  signoff_policy?: Record<string, unknown>;
  sections: PerformanceTemplateSectionInput[];
}

export type ReviewRecord = AppraisalRecord;
export type ReviewPeriod = PerformanceCycle;
export type ReviewForm = PerformanceTemplate;

export type PerformancePersonSuggestedAction =
  | 'start_review'
  | 'waiting_on_employee'
  | 'continue_review'
  | 'ready_to_publish'
  | 'completed'
  | 'view_review';

export interface PerformancePersonReview {
  id: string;
  name: string;
  email: string;
  role: 'EMPLOYEE' | 'MANAGER' | 'ADMIN';
  department_name?: string | null;
  manager_name?: string | null;
  current_review?: ReviewRecord | null;
  last_review?: ReviewRecord | null;
  suggested_action: PerformancePersonSuggestedAction;
  suggested_action_label: string;
}

export interface StartReviewInput {
  employee: string;
  cycle: string;
  template?: string | null;
}

export interface LaunchReviewPeriodInput {
  name: string;
  code: string;
  frequency: string;
  period_label: string;
  start_date: string;
  self_review_deadline: string;
  reviewer_deadline: string;
  signoff_deadline: string;
  lock_date: string;
  default_template?: string | null;
  population?: {
    type: 'all' | 'department' | 'legal_entity' | 'manager_team' | 'selected';
    department?: string;
    legal_entity?: string;
    manager?: string;
    employee_ids?: string[];
  };
  preview_only?: boolean;
}

export interface LaunchReviewPeriodResult {
  status?: string;
  cycle?: ReviewPeriod;
  selected_count: number;
  created_count?: number;
  existing_count?: number;
  preview_only?: boolean;
  blockers: Array<{
    employee?: string;
    employee_name?: string;
    reason: string;
  }>;
}
