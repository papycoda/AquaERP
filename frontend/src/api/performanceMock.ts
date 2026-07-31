/**
 * PERFORMANCE MODULE MOCK DATA API
 *
 * This file provides mock data for the performance module to enable frontend development
 * without a running backend. It is dynamically loaded only in Vite development when:
 *   - VITE_ENABLE_PERFORMANCE_MOCKS=true environment variable is set, OR
 *   - localStorage key 'aquaerp_performance_mock' is set to 'true'
 *
 * DO NOT import this file directly in production code paths.
 * Production builds always ignore this mock mode, including the localStorage flag.
 * All mock data is accessed through performance.ts, which handles the mock mode check.
 *
 * To enable mock mode:
 *   1. Set VITE_ENABLE_PERFORMANCE_MOCKS=true in .env.local, OR
 *   2. In development only, run in browser console:
 *      localStorage.setItem('aquaerp_performance_mock', 'true')
 *
 * @see frontend/src/api/performance.ts for the main API that uses this mock
 */

import { getUser, type StoredUser } from '../utils/auth';
import type {
  AppraisalDetailResponse,
  AppraisalDraftResponseInput,
  AppraisalRecord,
  AppraisalResponse,
  AppraisalReviewerAssignment,
  AppraisalSectionScore,
  AppraisalSignoff,
  DevelopmentPlan,
  HRPerformanceDashboardData,
  ManagerPerformanceDashboardData,
  PerformanceActorContext,
  PerformanceAppraisalFilters,
  PerformanceCycle,
  PerformanceTemplate,
  PerformanceTemplateCreateInput,
  RatingScale,
  SignoffAction,
} from '../types';

type MockState = {
  ratingScales: RatingScale[];
  templates: PerformanceTemplate[];
  cycles: PerformanceCycle[];
  appraisals: AppraisalRecord[];
  sectionScores: Record<string, AppraisalSectionScore[]>;
  signoffs: Record<string, AppraisalSignoff[]>;
  developmentPlans: DevelopmentPlan[];
};

const MOCK_STORAGE_PREFIX = 'aquaerp_performance_mock_state_v1';
const PERFORMANCE_MOCK_STORAGE_KEY = 'aquaerp_performance_mock';

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function nowIso(): string {
  return new Date().toISOString();
}

function isoDate(value: string): string {
  return new Date(value).toISOString().slice(0, 10);
}

function fullName(user: StoredUser | null): string {
  if (!user) return 'Current User';
  return `${user.first_name} ${user.last_name}`.trim() || user.email;
}

function mockKey(user: StoredUser | null): string {
  return `${MOCK_STORAGE_PREFIX}:${user?.employee_profile?.id ?? 'anonymous'}`;
}

export function isPerformanceMockModeEnabled(): boolean {
  if (!import.meta.env.DEV) {
    return false;
  }

  const envEnabled = import.meta.env.VITE_ENABLE_PERFORMANCE_MOCKS === 'true';
  if (typeof window === 'undefined') {
    return envEnabled;
  }
  return envEnabled || window.localStorage.getItem(PERFORMANCE_MOCK_STORAGE_KEY) === 'true';
}

function buildRatingScales(): RatingScale[] {
  return [
    {
      id: 'scale-1-5',
      name: '1-5 Performance Scale',
      code: 'ONE_TO_FIVE',
      min_value: 1,
      max_value: 5,
      normalized_to: 100,
      is_default: true,
      is_active: true,
      options: [
        { id: 'scale-1-5-1', value: 1, label: 'Below expectations', description: 'Needs significant improvement', sort_order: 1 },
        { id: 'scale-1-5-2', value: 2, label: 'Partially meets', description: 'Inconsistent delivery', sort_order: 2 },
        { id: 'scale-1-5-3', value: 3, label: 'Meets expectations', description: 'Solid and dependable', sort_order: 3 },
        { id: 'scale-1-5-4', value: 4, label: 'Exceeds expectations', description: 'Strong above-plan delivery', sort_order: 4 },
        { id: 'scale-1-5-5', value: 5, label: 'Outstanding', description: 'Consistently exceptional', sort_order: 5 },
      ],
    },
  ];
}

function buildTemplate(ratingScale: RatingScale): PerformanceTemplate {
  return {
    id: 'template-annual-review-v2',
    name: 'Annual Performance Review',
    code: 'ANNUAL_REVIEW',
    version: 2,
    status: 'ACTIVE',
    scoring_model: 'PRIMARY_ONLY',
    normalization_target: 100,
    signoff_policy: {
      requires_hr_publish: true,
      requires_employee_acknowledgement: true,
    },
    activated_at: '2026-01-03T09:00:00.000Z',
    scopes: [
      {
        id: 'scope-eng',
        department: 'department-engineering',
        department_name: 'Engineering',
        priority: 100,
        is_active: true,
      },
    ],
    sections: [
      {
        id: 'section-goals',
        key: 'goals',
        title: 'Goal Delivery',
        section_type: 'TARGET_ACTUAL',
        weight: 0.5,
        sort_order: 1,
        is_scored: true,
        is_required: true,
        items: [
          {
            id: 'item-goal-1',
            key: 'execution_quality',
            label: 'Key goals and outcomes',
            description: 'Capture the most important outcomes for the period and how they compared to plan.',
            item_type: 'TARGET_ACTUAL',
            weight: 1,
            is_required: true,
            affects_score: true,
            sort_order: 1,
          },
        ],
      },
      {
        id: 'section-competencies',
        key: 'competencies',
        title: 'Core Competencies',
        section_type: 'RATING',
        weight: 0.5,
        sort_order: 2,
        is_scored: true,
        is_required: true,
        items: [
          {
            id: 'item-collaboration',
            key: 'collaboration',
            label: 'Collaboration',
            description: 'How well the employee collaborates across teams.',
            item_type: 'RATING',
            weight: 1,
            rating_scale: ratingScale.id,
            rating_scale_detail: ratingScale,
            is_required: true,
            affects_score: true,
            sort_order: 1,
          },
          {
            id: 'item-ownership',
            key: 'ownership',
            label: 'Ownership',
            description: 'How reliably the employee drives work to completion.',
            item_type: 'RATING',
            weight: 1,
            rating_scale: ratingScale.id,
            rating_scale_detail: ratingScale,
            is_required: true,
            affects_score: true,
            sort_order: 2,
          },
        ],
      },
      {
        id: 'section-commentary',
        key: 'commentary',
        title: 'Reflection and Growth',
        section_type: 'TEXT',
        weight: 0,
        sort_order: 3,
        is_scored: false,
        is_required: true,
        items: [
          {
            id: 'item-growth',
            key: 'growth_focus',
            label: 'Growth focus',
            description: 'What should the employee keep doing, stop doing, and improve next cycle?',
            item_type: 'TEXT',
            weight: 0,
            is_required: true,
            affects_score: false,
            sort_order: 1,
          },
        ],
      },
    ],
  };
}

function buildCycles(): PerformanceCycle[] {
  return [
    {
      id: 'cycle-2026-h1',
      name: 'H1 2026 Review Cycle',
      code: 'H1-2026',
      frequency: 'SEMI_ANNUAL',
      period_label: 'H1 2026',
      start_date: isoDate('2026-01-01'),
      self_review_deadline: isoDate('2026-06-10'),
      reviewer_deadline: isoDate('2026-06-20'),
      signoff_deadline: isoDate('2026-06-27'),
      lock_date: isoDate('2026-06-30'),
      status: 'OPEN_REVIEW',
      default_template: 'template-annual-review-v2',
      default_template_name: 'Annual Performance Review',
    },
    {
      id: 'cycle-2025-h2',
      name: 'H2 2025 Review Cycle',
      code: 'H2-2025',
      frequency: 'SEMI_ANNUAL',
      period_label: 'H2 2025',
      start_date: isoDate('2025-07-01'),
      self_review_deadline: isoDate('2025-12-05'),
      reviewer_deadline: isoDate('2025-12-15'),
      signoff_deadline: isoDate('2025-12-22'),
      lock_date: isoDate('2025-12-31'),
      status: 'CLOSED',
      default_template: 'template-annual-review-v2',
      default_template_name: 'Annual Performance Review',
    },
  ];
}

function buildResponse(
  id: string,
  templateItem: string,
  reviewerAssignment: string,
  values: Partial<AppraisalResponse>,
): AppraisalResponse {
  return {
    id,
    template_item: templateItem,
    reviewer_assignment: reviewerAssignment,
    numeric_value: values.numeric_value ?? null,
    text_value: values.text_value ?? '',
    json_value: values.json_value ?? {},
    is_submitted: values.is_submitted ?? false,
  };
}

function buildInitialState(user: StoredUser | null): MockState {
  const ratingScale = buildRatingScales()[0];
  const template = buildTemplate(ratingScale);
  const cycles = buildCycles();
  const actorName = fullName(user);
  const actorEmployeeId = user?.employee_profile?.id ?? 'employee-current';
  const actorRole = user?.employee_profile?.role ?? 'EMPLOYEE';
  const managerReviewerId = actorRole === 'MANAGER' ? actorEmployeeId : 'employee-manager-01';
  const managerReviewerName = actorRole === 'MANAGER' ? actorName : 'Grace Manager';

  const selfAppraisalId = `appraisal-self-${actorEmployeeId}`;
  const teamAppraisalId = 'appraisal-team-amina';
  const readyAppraisalId = 'appraisal-team-tunde';

  const selfAssignmentId = `assignment-self-${actorEmployeeId}`;
  const managerAssignmentId = `assignment-primary-${teamAppraisalId}`;
  const secondaryAssignmentId = `assignment-secondary-${readyAppraisalId}`;

  const selfAppraisal: AppraisalRecord = {
    id: selfAppraisalId,
    cycle: cycles[0].id,
    cycle_name: cycles[0].name,
    period_label: cycles[0].period_label,
    employee: actorEmployeeId,
    employee_name: actorName,
    employee_department_name: 'Engineering',
    template: template.id,
    template_name: template.name,
    template_version: template.version,
    template_snapshot: {
      id: template.id,
      name: template.name,
      code: template.code,
      version: template.version,
      scoring_model: template.scoring_model,
      signoff_policy: template.signoff_policy,
      sections: template.sections,
    },
    status: 'SELF_REVIEW',
    official_score: null,
    official_rating_label: null,
    self_score: 78,
    variance_score: null,
    published_at: null,
    acknowledged_at: null,
    reviewer_assignments: [
      {
        id: selfAssignmentId,
        reviewer: actorEmployeeId,
        reviewer_name: actorName,
        reviewer_role: 'SELF',
        contribution_mode: 'OFFICIAL',
        score_weight: 1,
        status: 'IN_PROGRESS',
        due_date: cycles[0].self_review_deadline,
        submitted_at: null,
      },
      {
        id: `assignment-primary-${selfAppraisalId}`,
        reviewer: managerReviewerId,
        reviewer_name: managerReviewerName,
        reviewer_role: 'PRIMARY',
        contribution_mode: 'OFFICIAL',
        score_weight: 1,
        status: 'PENDING',
        due_date: cycles[0].reviewer_deadline,
        submitted_at: null,
      },
    ],
    responses: [
      buildResponse(`response-${selfAppraisalId}-goal`, 'item-goal-1', selfAssignmentId, {
        json_value: {
          target: 'Ship release automation for field operations',
          actual: 'Delivered release automation and reduced manual deployment time by 42%',
        },
        text_value: 'Expanded ownership into release operations and incident follow-up.',
      }),
      buildResponse(`response-${selfAppraisalId}-collaboration`, 'item-collaboration', selfAssignmentId, {
        numeric_value: 4,
      }),
      buildResponse(`response-${selfAppraisalId}-ownership`, 'item-ownership', selfAssignmentId, {
        numeric_value: 4,
      }),
      buildResponse(`response-${selfAppraisalId}-growth`, 'item-growth', selfAssignmentId, {
        text_value: 'Need stronger delegation habits as responsibilities broaden.',
      }),
    ],
  };

  const teamPrimaryReviewerId = actorRole === 'MANAGER' ? actorEmployeeId : 'employee-manager-01';
  const teamPrimaryReviewerName = actorRole === 'MANAGER' ? actorName : 'Grace Manager';

  const teamAppraisal: AppraisalRecord = {
    id: teamAppraisalId,
    cycle: cycles[0].id,
    cycle_name: cycles[0].name,
    period_label: cycles[0].period_label,
    employee: 'employee-amina',
    employee_name: 'Amina Yusuf',
    employee_department_name: 'Engineering',
    template: template.id,
    template_name: template.name,
    template_version: template.version,
    template_snapshot: {
      id: template.id,
      name: template.name,
      code: template.code,
      version: template.version,
      scoring_model: template.scoring_model,
      signoff_policy: template.signoff_policy,
      sections: template.sections,
    },
    status: 'UNDER_REVIEW',
    official_score: null,
    official_rating_label: null,
    self_score: 84,
    variance_score: null,
    published_at: null,
    acknowledged_at: null,
    reviewer_assignments: [
      {
        id: `assignment-self-${teamAppraisalId}`,
        reviewer: 'employee-amina',
        reviewer_name: 'Amina Yusuf',
        reviewer_role: 'SELF',
        contribution_mode: 'OFFICIAL',
        score_weight: 1,
        status: 'SUBMITTED',
        due_date: cycles[0].self_review_deadline,
        submitted_at: '2026-06-08T10:15:00.000Z',
      },
      {
        id: managerAssignmentId,
        reviewer: teamPrimaryReviewerId,
        reviewer_name: teamPrimaryReviewerName,
        reviewer_role: 'PRIMARY',
        contribution_mode: 'OFFICIAL',
        score_weight: 1,
        status: actorRole === 'MANAGER' ? 'IN_PROGRESS' : 'PENDING',
        due_date: cycles[0].reviewer_deadline,
        submitted_at: null,
      },
    ],
    responses: [
      buildResponse(`response-${teamAppraisalId}-goal-self`, 'item-goal-1', `assignment-self-${teamAppraisalId}`, {
        json_value: {
          target: 'Reduce failed import jobs by 30%',
          actual: 'Cut failed jobs by 41% through scheduler fixes and better logging',
        },
        text_value: 'Took ownership of a messy reliability area and stabilized it.',
        is_submitted: true,
      }),
      buildResponse(`response-${teamAppraisalId}-collab-self`, 'item-collaboration', `assignment-self-${teamAppraisalId}`, {
        numeric_value: 4,
        is_submitted: true,
      }),
      buildResponse(`response-${teamAppraisalId}-ownership-self`, 'item-ownership', `assignment-self-${teamAppraisalId}`, {
        numeric_value: 5,
        is_submitted: true,
      }),
      buildResponse(`response-${teamAppraisalId}-growth-self`, 'item-growth', `assignment-self-${teamAppraisalId}`, {
        text_value: 'I want to improve stakeholder updates and estimation accuracy.',
        is_submitted: true,
      }),
    ],
  };

  const readyAppraisal: AppraisalRecord = {
    id: readyAppraisalId,
    cycle: cycles[0].id,
    cycle_name: cycles[0].name,
    period_label: cycles[0].period_label,
    employee: 'employee-tunde',
    employee_name: 'Tunde Okafor',
    employee_department_name: 'Engineering',
    template: template.id,
    template_name: template.name,
    template_version: template.version,
    template_snapshot: {
      id: template.id,
      name: template.name,
      code: template.code,
      version: template.version,
      scoring_model: template.scoring_model,
      signoff_policy: template.signoff_policy,
      sections: template.sections,
    },
    status: actorRole === 'ADMIN' ? 'READY' : 'PUBLISHED',
    official_score: 88,
    official_rating_label: 'Exceeds expectations',
    self_score: 81,
    variance_score: 7,
    published_at: actorRole === 'ADMIN' ? null : '2026-06-18T11:45:00.000Z',
    acknowledged_at: null,
    reviewer_assignments: [
      {
        id: `assignment-self-${readyAppraisalId}`,
        reviewer: 'employee-tunde',
        reviewer_name: 'Tunde Okafor',
        reviewer_role: 'SELF',
        contribution_mode: 'OFFICIAL',
        score_weight: 1,
        status: 'SUBMITTED',
        due_date: cycles[0].self_review_deadline,
        submitted_at: '2026-06-07T08:20:00.000Z',
      },
      {
        id: `assignment-primary-${readyAppraisalId}`,
        reviewer: 'employee-manager-01',
        reviewer_name: 'Grace Manager',
        reviewer_role: 'PRIMARY',
        contribution_mode: 'OFFICIAL',
        score_weight: 1,
        status: 'SUBMITTED',
        due_date: cycles[0].reviewer_deadline,
        submitted_at: '2026-06-16T17:00:00.000Z',
      },
      {
        id: secondaryAssignmentId,
        reviewer: 'employee-dept-head-01',
        reviewer_name: 'Bola Adeyemi',
        reviewer_role: 'SECONDARY',
        contribution_mode: 'ADVISORY',
        score_weight: 0,
        status: 'SUBMITTED',
        due_date: cycles[0].reviewer_deadline,
        submitted_at: '2026-06-17T09:30:00.000Z',
      },
    ],
    responses: [
      buildResponse(`response-${readyAppraisalId}-goal-self`, 'item-goal-1', `assignment-self-${readyAppraisalId}`, {
        json_value: {
          target: 'Improve site audit completion time',
          actual: 'Reduced completion time from 5 days to 3.2 days',
        },
        text_value: 'Focused on process cleanup and documentation.',
        is_submitted: true,
      }),
      buildResponse(`response-${readyAppraisalId}-collab-self`, 'item-collaboration', `assignment-self-${readyAppraisalId}`, {
        numeric_value: 4,
        is_submitted: true,
      }),
      buildResponse(`response-${readyAppraisalId}-ownership-self`, 'item-ownership', `assignment-self-${readyAppraisalId}`, {
        numeric_value: 4,
        is_submitted: true,
      }),
      buildResponse(`response-${readyAppraisalId}-growth-self`, 'item-growth', `assignment-self-${readyAppraisalId}`, {
        text_value: 'Need stronger prioritization during peak periods.',
        is_submitted: true,
      }),
      buildResponse(`response-${readyAppraisalId}-goal-primary`, 'item-goal-1', `assignment-primary-${readyAppraisalId}`, {
        json_value: {
          target: 'Improve site audit completion time',
          actual: 'Sustained faster turnaround while maintaining accuracy',
        },
        text_value: 'Strong operational consistency and calm escalation handling.',
        is_submitted: true,
      }),
      buildResponse(`response-${readyAppraisalId}-collab-primary`, 'item-collaboration', `assignment-primary-${readyAppraisalId}`, {
        numeric_value: 4,
        is_submitted: true,
      }),
      buildResponse(`response-${readyAppraisalId}-ownership-primary`, 'item-ownership', `assignment-primary-${readyAppraisalId}`, {
        numeric_value: 5,
        is_submitted: true,
      }),
      buildResponse(`response-${readyAppraisalId}-growth-primary`, 'item-growth', `assignment-primary-${readyAppraisalId}`, {
        text_value: 'Ready for larger cross-site leadership responsibilities.',
        is_submitted: true,
      }),
    ],
  };

  return {
    ratingScales: buildRatingScales(),
    templates: [template],
    cycles,
    appraisals: [selfAppraisal, teamAppraisal, readyAppraisal],
    sectionScores: {
      [selfAppraisalId]: [],
      [teamAppraisalId]: [
        {
          id: `score-${teamAppraisalId}-self`,
          template_section: 'section-competencies',
          template_section_title: 'Core Competencies',
          score_context: 'SELF',
          raw_score: 4.5,
          weighted_score: 45,
          normalized_score: 90,
        },
      ],
      [readyAppraisalId]: [
        {
          id: `score-${readyAppraisalId}-self`,
          template_section: 'section-competencies',
          template_section_title: 'Core Competencies',
          score_context: 'SELF',
          raw_score: 4,
          weighted_score: 40,
          normalized_score: 80,
        },
        {
          id: `score-${readyAppraisalId}-official`,
          template_section: 'section-competencies',
          template_section_title: 'Core Competencies',
          score_context: 'OFFICIAL',
          raw_score: 4.4,
          weighted_score: 44,
          normalized_score: 88,
        },
      ],
    },
    signoffs: {
      [selfAppraisalId]: [],
      [teamAppraisalId]: [],
      [readyAppraisalId]: [
        {
          id: `signoff-${readyAppraisalId}-manager`,
          signoff_role: 'MANAGER',
          action: 'APPROVE',
          actor_name: 'Grace Manager',
          comment: 'Strong performance and readiness for broader responsibility.',
          acted_at: '2026-06-16T17:05:00.000Z',
        },
      ],
    },
    developmentPlans: [
      {
        id: `plan-${readyAppraisalId}`,
        title: 'Lead a multi-site improvement initiative',
        development_area: 'Leadership',
        action_item: 'Own one cross-site process improvement and report outcomes monthly.',
        owner: 'employee-tunde',
        owner_name: 'Tunde Okafor',
        target_date: '2026-09-30',
        status: 'IN_PROGRESS',
      },
    ],
  };
}

function getState(user: StoredUser | null): MockState {
  if (typeof window === 'undefined') {
    return buildInitialState(user);
  }

  const storageKey = mockKey(user);
  const stored = window.localStorage.getItem(storageKey);
  if (stored) {
    return JSON.parse(stored) as MockState;
  }

  const initialState = buildInitialState(user);
  window.localStorage.setItem(storageKey, JSON.stringify(initialState));
  return initialState;
}

function updateState(user: StoredUser | null, updater: (state: MockState) => void): MockState {
  const state = getState(user);
  updater(state);
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(mockKey(user), JSON.stringify(state));
  }
  return clone(state);
}

function getAuthorizedViewerScope(
  appraisal: AppraisalRecord,
  user: StoredUser | null,
): PerformanceActorContext['viewer_scope'] {
  const actorEmployeeId = user?.employee_profile?.id;
  const actorRole = user?.employee_profile?.role;
  const isSubject = actorEmployeeId === appraisal.employee;
  const reviewerAssignment = appraisal.reviewer_assignments.find(
    (assignment) => assignment.reviewer === actorEmployeeId && assignment.reviewer_role !== 'SELF',
  );

  if (isSubject) return 'subject';
  if (reviewerAssignment) return 'reviewer';
  if (actorRole === 'ADMIN') return 'admin';
  return 'none';
}

function buildActorContext(
  appraisal: AppraisalRecord,
  user: StoredUser | null,
): PerformanceActorContext {
  const actorEmployeeId = user?.employee_profile?.id;
  const actorRole = user?.employee_profile?.role;
  const isSubject = actorEmployeeId === appraisal.employee;
  const selfAssignment = appraisal.reviewer_assignments.find(
    (assignment) => assignment.reviewer === actorEmployeeId && assignment.reviewer_role === 'SELF',
  );
  const reviewerAssignment = appraisal.reviewer_assignments.find(
    (assignment) => assignment.reviewer === actorEmployeeId && assignment.reviewer_role !== 'SELF',
  );
  const viewerScope = getAuthorizedViewerScope(appraisal, user);
  const editableAssignmentIds: string[] = [];

  let canSaveDraft = false;
  let canSubmitSelf = false;
  let canSubmitReview = false;
  let canPublish = false;
  let canAcknowledge = false;
  let currentAssignment: AppraisalReviewerAssignment | null = null;
  let canManageWorkflow = false;

  if (viewerScope === 'subject' && selfAssignment) {
    const selfEditable = appraisal.status === 'ASSIGNED' || appraisal.status === 'SELF_REVIEW';
    canSaveDraft = selfEditable && selfAssignment.status !== 'SUBMITTED';
    canSubmitSelf = selfEditable && selfAssignment.status !== 'SUBMITTED';
    canAcknowledge = appraisal.status === 'PUBLISHED';
    currentAssignment = selfAssignment;
    if (canSaveDraft) {
      editableAssignmentIds.push(selfAssignment.id);
    }
  }

  if (viewerScope === 'reviewer' && reviewerAssignment && !isSubject) {
    const reviewEditable = appraisal.status === 'UNDER_REVIEW';
    canSaveDraft = reviewEditable && reviewerAssignment.status !== 'SUBMITTED';
    canSubmitReview = reviewEditable && reviewerAssignment.status !== 'SUBMITTED';
    currentAssignment = reviewerAssignment;
    if (canSaveDraft) {
      editableAssignmentIds.push(reviewerAssignment.id);
    }
  }

  if (viewerScope === 'admin' && actorRole === 'ADMIN' && !isSubject) {
    canManageWorkflow = true;
    canPublish = appraisal.status === 'READY' || appraisal.status === 'PENDING_SIGNOFF';
  }

  const allowedActions: string[] = [];
  if (canSaveDraft) allowedActions.push('save_draft');
  if (canSubmitSelf) allowedActions.push('submit_self');
  if (canSubmitReview) allowedActions.push('submit_review');
  if (canPublish) allowedActions.push('publish');
  if (canAcknowledge) allowedActions.push('acknowledge');
  if (canManageWorkflow) allowedActions.push('manage_workflow');

  return {
    viewer_scope: viewerScope,
    is_subject: isSubject,
    can_view: viewerScope !== 'none',
    can_save_draft: canSaveDraft,
    can_submit_self: canSubmitSelf,
    can_submit_review: canSubmitReview,
    can_publish: canPublish,
    can_acknowledge: canAcknowledge,
    can_manage_workflow: canManageWorkflow,
    can_override_content: false,
    editable_assignment_ids: editableAssignmentIds,
    current_assignment: currentAssignment,
    allowed_actions: allowedActions,
  };
}

function getCurrentEditableAssignmentId(
  _appraisal: AppraisalRecord,
  actorContext: PerformanceActorContext,
): string | null {
  if (actorContext.current_assignment?.id) {
    return actorContext.current_assignment.id;
  }
  return actorContext.editable_assignment_ids[0] ?? null;
}

function upsertResponses(
  appraisal: AppraisalRecord,
  assignmentId: string,
  responses: AppraisalDraftResponseInput[],
  submit: boolean,
): void {
  responses.forEach((input) => {
    const templateItemId = input.template_item || input.template_item_key;
    const existing = appraisal.responses.find(
      (response) =>
        response.reviewer_assignment === assignmentId && response.template_item === templateItemId,
    );

    if (existing) {
      existing.numeric_value = input.numeric_value ?? null;
      existing.text_value = input.text_value ?? '';
      existing.json_value = input.json_value ?? {};
      existing.is_submitted = submit ? true : existing.is_submitted;
      return;
    }

    appraisal.responses.push({
      id: `response-${assignmentId}-${templateItemId}`,
      reviewer_assignment: assignmentId,
      template_item: templateItemId,
      numeric_value: input.numeric_value ?? null,
      text_value: input.text_value ?? '',
      json_value: input.json_value ?? {},
      is_submitted: submit,
    });
  });
}

function addSignoff(
  state: MockState,
  appraisalId: string,
  action: SignoffAction,
  actorName: string,
  comment?: string,
): void {
  const signoffs = state.signoffs[appraisalId] ?? [];
  signoffs.push({
    id: `signoff-${appraisalId}-${action.toLowerCase()}-${signoffs.length + 1}`,
    signoff_role: action === 'ACKNOWLEDGE' ? 'EMPLOYEE' : 'HR',
    action,
    actor_name: actorName,
    comment,
    acted_at: nowIso(),
  });
  state.signoffs[appraisalId] = signoffs;
}

function listAppraisalsByScope(
  state: MockState,
  user: StoredUser | null,
  filters?: PerformanceAppraisalFilters,
): AppraisalRecord[] {
  const actorEmployeeId = user?.employee_profile?.id;
  const actorRole = user?.employee_profile?.role;
  let results = state.appraisals;

  if (filters?.scope === 'mine') {
    results = results.filter((appraisal) => appraisal.employee === actorEmployeeId);
  } else if (filters?.scope === 'manager') {
    results = results.filter((appraisal) =>
      appraisal.reviewer_assignments.some(
        (assignment) =>
          assignment.reviewer === actorEmployeeId && assignment.reviewer_role !== 'SELF',
      ),
    );
  } else if (filters?.scope === 'hr') {
    results = actorRole === 'ADMIN' ? results : [];
  }

  if (filters?.cycle_id) {
    results = results.filter((appraisal) => appraisal.cycle === filters.cycle_id);
  }
  if (filters?.status) {
    results = results.filter((appraisal) => appraisal.status === filters.status);
  }
  if (filters?.search) {
    const query = filters.search.toLowerCase();
    results = results.filter((appraisal) =>
      `${appraisal.employee_name || ''} ${appraisal.cycle_name || ''} ${appraisal.template_name || ''}`
        .toLowerCase()
        .includes(query),
    );
  }

  return clone(results);
}

function getAppraisalDetailOrThrow(
  state: MockState,
  user: StoredUser | null,
  id: string,
): AppraisalDetailResponse {
  const appraisal = state.appraisals.find((item) => item.id === id);
  if (!appraisal) {
    throw new Error('Mock appraisal not found');
  }

  const actorContext = buildActorContext(appraisal, user);
  if (!actorContext.can_view) {
    throw new Error('Mock appraisal access denied');
  }

  return clone({
    appraisal,
    actor_context: actorContext,
    template_snapshot: appraisal.template_snapshot ?? null,
    section_scores: state.sectionScores[id] ?? [],
    signoffs: state.signoffs[id] ?? [],
    development_plans: state.developmentPlans.filter((plan) => plan.id.includes(id)),
  });
}

function recalcCycleSummary(state: MockState): void {
  state.cycles = state.cycles.map((cycle) => {
    const appraisals = state.appraisals.filter((appraisal) => appraisal.cycle === cycle.id);
    return {
      ...cycle,
      summary: {
        total_appraisals: appraisals.length,
        assigned: appraisals.filter((appraisal) => appraisal.status === 'ASSIGNED').length,
        in_progress: appraisals.filter(
          (appraisal) => appraisal.status === 'SELF_REVIEW' || appraisal.status === 'UNDER_REVIEW',
        ).length,
        pending_signoff: appraisals.filter((appraisal) => appraisal.status === 'PENDING_SIGNOFF').length,
        published: appraisals.filter((appraisal) => appraisal.status === 'PUBLISHED').length,
        acknowledged: appraisals.filter((appraisal) => appraisal.status === 'ACKNOWLEDGED').length,
        locked: appraisals.filter((appraisal) => appraisal.status === 'LOCKED').length,
      },
    };
  });
}

export const performanceMockApi = {
  ratingScales: {
    list: async () => clone(getState(getUser()).ratingScales),
  },

  templates: {
    list: async () => clone(getState(getUser()).templates),
    get: async (id: string) => {
      const template = getState(getUser()).templates.find((item) => item.id === id);
      if (!template) throw new Error('Mock template not found');
      return clone(template);
    },
    create: async (payload: PerformanceTemplateCreateInput) => {
      const user = getUser();
      const state = updateState(user, (draft) => {
        draft.templates.unshift({
          id: `template-${payload.code.toLowerCase()}`,
          name: payload.name,
          code: payload.code,
          version: 1,
          status: 'DRAFT',
          scoring_model: payload.scoring_model,
          normalization_target: payload.normalization_target ?? null,
          signoff_policy: payload.signoff_policy ?? {},
          activated_at: null,
          sections: payload.sections.map((section, sectionIndex) => ({
            id: `template-section-${payload.code}-${sectionIndex + 1}`,
            key: section.key,
            title: section.title,
            section_type: section.section_type,
            weight: section.weight ?? 1,
            sort_order: section.sort_order ?? sectionIndex,
            is_scored: section.is_scored ?? true,
            is_required: section.is_required ?? true,
            items: section.items.map((item, itemIndex) => ({
              id: `template-item-${payload.code}-${sectionIndex + 1}-${itemIndex + 1}`,
              key: item.key,
              label: item.label,
              description: item.description ?? '',
              item_type: item.item_type,
              weight: item.weight ?? 1,
              rating_scale: item.rating_scale ?? null,
              rating_scale_detail:
                draft.ratingScales.find((scale) => scale.id === item.rating_scale) ?? null,
              is_required: item.is_required ?? true,
              affects_score: item.affects_score ?? true,
              sort_order: item.sort_order ?? itemIndex,
            })),
          })),
          scopes: [],
        });
      });

      return clone(state.templates[0]);
    },
    clone: async (id: string) => {
      const user = getUser();
      const state = updateState(user, (draft) => {
        const template = draft.templates.find((item) => item.id === id);
        if (!template) return;
        draft.templates.unshift({
          ...clone(template),
          id: `${template.id}-clone-${draft.templates.length + 1}`,
          version: template.version + 1,
          status: 'DRAFT',
          activated_at: null,
          name: `${template.name} Copy`,
        });
      });
      return clone(state.templates[0]);
    },
    activate: async (id: string) => {
      updateState(getUser(), (draft) => {
        const activatedTemplate = draft.templates.find((item) => item.id === id);
        draft.templates.forEach((template) => {
          if (template.id === id) {
            template.status = 'ACTIVE';
            template.activated_at = nowIso();
          } else if (
            activatedTemplate &&
            template.code === activatedTemplate.code &&
            template.status === 'ACTIVE'
          ) {
            template.status = 'ARCHIVED';
          }
        });
      });
      return {
        message: 'Template activated in mock mode',
        status: 'ACTIVE',
      };
    },
  },

  cycles: {
    list: async () => {
      const state = updateState(getUser(), (draft) => {
        recalcCycleSummary(draft);
      });
      return clone(state.cycles);
    },
    get: async (id: string) => {
      const state = updateState(getUser(), (draft) => {
        recalcCycleSummary(draft);
      });
      const cycle = state.cycles.find((item) => item.id === id);
      if (!cycle) throw new Error('Mock cycle not found');
      return clone(cycle);
    },
  },

  appraisals: {
    list: async (filters?: PerformanceAppraisalFilters) =>
      listAppraisalsByScope(getState(getUser()), getUser(), filters),

    get: async (id: string) =>
      getAppraisalDetailOrThrow(getState(getUser()), getUser(), id),

    saveDraft: async (id: string, responses: AppraisalDraftResponseInput[]) => {
      const user = getUser();
      updateState(user, (draft) => {
        const appraisal = draft.appraisals.find((item) => item.id === id);
        if (!appraisal) return;
        const actorContext = buildActorContext(appraisal, user);
        const assignmentId = getCurrentEditableAssignmentId(appraisal, actorContext);
        if (!assignmentId || !actorContext.can_save_draft) {
          throw new Error('Mock save draft denied');
        }
        upsertResponses(appraisal, assignmentId, responses, false);
      });
      return { message: 'Draft saved in mock mode', status: 'draft_saved' };
    },

    submitSelf: async (id: string, responses: AppraisalDraftResponseInput[]) => {
      const user = getUser();
      updateState(user, (draft) => {
        const appraisal = draft.appraisals.find((item) => item.id === id);
        if (!appraisal) return;
        const actorContext = buildActorContext(appraisal, user);
        const assignmentId = getCurrentEditableAssignmentId(appraisal, actorContext);
        if (!assignmentId || !actorContext.can_submit_self) {
          throw new Error('Mock self submit denied');
        }
        upsertResponses(appraisal, assignmentId, responses, true);
        const assignment = appraisal.reviewer_assignments.find((item) => item.id === assignmentId);
        if (assignment) {
          assignment.status = 'SUBMITTED';
          assignment.submitted_at = nowIso();
        }
        appraisal.status = 'UNDER_REVIEW';
      });
      return { message: 'Self review submitted in mock mode', status: 'submitted' };
    },

    submitPrimary: async (id: string, responses: AppraisalDraftResponseInput[]) => {
      const user = getUser();
      updateState(user, (draft) => {
        const appraisal = draft.appraisals.find((item) => item.id === id);
        if (!appraisal) return;
        const actorContext = buildActorContext(appraisal, user);
        const assignmentId = getCurrentEditableAssignmentId(appraisal, actorContext);
        if (!assignmentId || !actorContext.can_submit_review) {
          throw new Error('Mock manager submit denied');
        }
        upsertResponses(appraisal, assignmentId, responses, true);
        const assignment = appraisal.reviewer_assignments.find((item) => item.id === assignmentId);
        if (assignment) {
          assignment.status = 'SUBMITTED';
          assignment.submitted_at = nowIso();
        }
        appraisal.status = 'READY';
        appraisal.official_score = 88;
        appraisal.official_rating_label = 'Exceeds expectations';
        appraisal.variance_score =
          appraisal.self_score !== null && appraisal.self_score !== undefined
            ? 88 - appraisal.self_score
            : null;
        draft.sectionScores[id] = [
          {
            id: `score-${id}-official`,
            template_section: 'section-competencies',
            template_section_title: 'Core Competencies',
            score_context: 'OFFICIAL',
            raw_score: 4.4,
            weighted_score: 44,
            normalized_score: 88,
          },
        ];
      });
      return { message: 'Manager review submitted in mock mode', status: 'submitted' };
    },

    publish: async (id: string, note?: string) => {
      const user = getUser();
      updateState(user, (draft) => {
        const appraisal = draft.appraisals.find((item) => item.id === id);
        if (!appraisal) return;
        const actorContext = buildActorContext(appraisal, user);
        if (!actorContext.can_publish) {
          throw new Error('Mock publish denied');
        }
        appraisal.status = 'PUBLISHED';
        appraisal.published_at = nowIso();
        addSignoff(draft, id, 'APPROVE', fullName(user), note);
      });
      return { message: 'Appraisal published in mock mode', status: 'published' };
    },

    acknowledge: async (id: string, comment?: string) => {
      const user = getUser();
      updateState(user, (draft) => {
        const appraisal = draft.appraisals.find((item) => item.id === id);
        if (!appraisal) return;
        const actorContext = buildActorContext(appraisal, user);
        if (!actorContext.can_acknowledge) {
          throw new Error('Mock acknowledgement denied');
        }
        appraisal.status = 'ACKNOWLEDGED';
        appraisal.acknowledged_at = nowIso();
        addSignoff(draft, id, 'ACKNOWLEDGE', fullName(user), comment);
      });
      return { message: 'Acknowledged in mock mode', status: 'acknowledged' };
    },
  },

  developmentPlans: {
    list: async (appraisalId: string) =>
      clone(getState(getUser()).developmentPlans.filter((plan) => plan.id.includes(appraisalId))),
    update: async (
      id: string,
      patch: Partial<Pick<DevelopmentPlan, 'status' | 'title' | 'development_area' | 'action_item' | 'target_date'>>,
    ) => {
      const state = updateState(getUser(), (draft) => {
        const plan = draft.developmentPlans.find((item) => item.id === id);
        if (!plan) return;
        if (patch.status !== undefined) plan.status = patch.status;
        if (patch.title !== undefined) plan.title = patch.title;
        if (patch.development_area !== undefined) plan.development_area = patch.development_area;
        if (patch.action_item !== undefined) plan.action_item = patch.action_item;
        if (patch.target_date !== undefined) plan.target_date = patch.target_date;
      });
      const plan = state.developmentPlans.find((item) => item.id === id);
      if (!plan) throw new Error('Mock plan not found');
      return clone(plan);
    },
  },

  dashboard: {
    hr: async (cycleId?: string) => {
      const state = updateState(getUser(), (draft) => {
        recalcCycleSummary(draft);
      });
      const appraisals = cycleId
        ? state.appraisals.filter((appraisal) => appraisal.cycle === cycleId)
        : state.appraisals;
      return clone<HRPerformanceDashboardData>({
        summary: {
          total_appraisals: appraisals.length,
          awaiting_self_review: appraisals.filter((item) => item.status === 'SELF_REVIEW').length,
          awaiting_manager_review: appraisals.filter((item) => item.status === 'UNDER_REVIEW').length,
          pending_signoff: appraisals.filter((item) => item.status === 'PENDING_SIGNOFF').length,
          published: appraisals.filter((item) => item.status === 'PUBLISHED').length,
          acknowledged: appraisals.filter((item) => item.status === 'ACKNOWLEDGED').length,
        },
        by_status: [
          { status: 'SELF_REVIEW', count: appraisals.filter((item) => item.status === 'SELF_REVIEW').length },
          { status: 'UNDER_REVIEW', count: appraisals.filter((item) => item.status === 'UNDER_REVIEW').length },
          { status: 'READY', count: appraisals.filter((item) => item.status === 'READY').length },
          { status: 'PUBLISHED', count: appraisals.filter((item) => item.status === 'PUBLISHED').length },
        ],
        cycles: state.cycles,
        recent_appraisals: appraisals.slice(0, 5),
      });
    },
    manager: async (cycleId?: string) => {
      const user = getUser();
      const appraisals = listAppraisalsByScope(getState(user), user, {
        scope: 'manager',
        cycle_id: cycleId,
      });
      return clone<ManagerPerformanceDashboardData>({
        summary: {
          assigned_reviews: appraisals.length,
          submitted_reviews: appraisals.filter((item) =>
            item.reviewer_assignments.some(
              (assignment) =>
                assignment.reviewer === user?.employee_profile?.id &&
                assignment.reviewer_role !== 'SELF' &&
                assignment.status === 'SUBMITTED',
            ),
          ).length,
          overdue_reviews: appraisals.filter((item) => item.status === 'UNDER_REVIEW').length,
          published_team_reviews: appraisals.filter((item) => item.status === 'PUBLISHED').length,
        },
        by_status: [
          { status: 'UNDER_REVIEW', count: appraisals.filter((item) => item.status === 'UNDER_REVIEW').length },
          { status: 'READY', count: appraisals.filter((item) => item.status === 'READY').length },
          { status: 'PUBLISHED', count: appraisals.filter((item) => item.status === 'PUBLISHED').length },
        ],
        appraisals,
      });
    },
  },
};
