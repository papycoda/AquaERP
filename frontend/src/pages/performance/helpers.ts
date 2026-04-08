import type {
  AppraisalDetailResponse,
  AppraisalDraftResponseInput,
  AppraisalReviewerAssignment,
  PerformanceTemplateSnapshot,
  PerformanceTemplateSnapshotSection,
} from '../../types';
import { coerceNumber, formatDecimal } from '../../utils';

export function formatDate(value?: string | null): string {
  if (!value) return '-';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(value));
}

export function formatDateTime(value?: string | null): string {
  if (!value) return '-';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value));
}

export function formatScore(value?: number | string | null): string {
  return formatDecimal(value);
}

export function getTemplateSnapshot(
  detail?: AppraisalDetailResponse | null,
): PerformanceTemplateSnapshot | null {
  if (!detail) return null;
  return detail.template_snapshot ?? detail.appraisal.template_snapshot ?? null;
}

export function buildResponseMap(
  detail?: AppraisalDetailResponse | null,
): Record<string, AppraisalDraftResponseInput> {
  if (!detail) return {};

  const visibleAssignment = getVisibleResponseAssignment(detail);
  const hasAssignmentScopedResponses = detail.appraisal.responses.some(
    (response) => Boolean(response.reviewer_assignment),
  );
  const responses = visibleAssignment?.id && hasAssignmentScopedResponses
    ? detail.appraisal.responses.filter(
        (response) => response.reviewer_assignment === visibleAssignment.id,
      )
    : detail.appraisal.responses;

  return responses.reduce<Record<string, AppraisalDraftResponseInput>>((acc, response) => {
    acc[response.template_item] = {
      template_item: response.template_item,
      template_item_key: response.template_item,
      numeric_value: coerceNumber(response.numeric_value),
      text_value: response.text_value,
      json_value: response.json_value,
    };
    return acc;
  }, {});
}

function pickSubmittedAssignment(
  assignments: AppraisalReviewerAssignment[],
  preferredRoles: Array<AppraisalReviewerAssignment['reviewer_role']>,
): AppraisalReviewerAssignment | null {
  for (const role of preferredRoles) {
    const match = assignments.find(
      (assignment) =>
        assignment.reviewer_role === role && assignment.status === 'SUBMITTED',
    );
    if (match) {
      return match;
    }
  }
  return null;
}

export function getVisibleResponseAssignment(
  detail?: AppraisalDetailResponse | null,
): AppraisalReviewerAssignment | null {
  if (!detail) return null;

  const actorContext = detail.actor_context;
  const assignments = detail.appraisal.reviewer_assignments;
  if (!assignments.length) {
    return null;
  }

  if (actorContext?.current_assignment) {
    return actorContext.current_assignment;
  }

  const selfAssignment =
    assignments.find((assignment) => assignment.reviewer_role === 'SELF') ?? null;
  const officialAssignment = pickSubmittedAssignment(assignments, [
    'PRIMARY',
    'SECONDARY',
    'DEPARTMENT_HEAD',
  ]);
  const submittedSelfAssignment = pickSubmittedAssignment(assignments, ['SELF']);

  if (actorContext?.viewer_scope === 'admin') {
    return officialAssignment ?? submittedSelfAssignment ?? selfAssignment ?? assignments[0];
  }

  if (actorContext?.is_subject) {
    if (actorContext.can_save_draft || actorContext.can_submit_self) {
      return selfAssignment ?? assignments[0];
    }
    return officialAssignment ?? submittedSelfAssignment ?? selfAssignment ?? assignments[0];
  }

  return officialAssignment ?? selfAssignment ?? assignments[0];
}

export function getVisibleResponseLabel(detail?: AppraisalDetailResponse | null): string {
  const assignment = getVisibleResponseAssignment(detail);
  if (!assignment) {
    return 'No authored responses';
  }

  switch (assignment.reviewer_role) {
    case 'SELF':
      return 'Self-assessment';
    case 'PRIMARY':
      return assignment.reviewer_name
        ? `Manager review: ${assignment.reviewer_name}`
        : 'Manager review';
    case 'SECONDARY':
      return assignment.reviewer_name
        ? `Secondary review: ${assignment.reviewer_name}`
        : 'Secondary review';
    case 'DEPARTMENT_HEAD':
      return assignment.reviewer_name
        ? `Department head review: ${assignment.reviewer_name}`
        : 'Department head review';
    default:
      return 'Review responses';
  }
}

function responseHasValue(response: AppraisalDraftResponseInput | undefined): boolean {
  if (!response) return false;
  if (response.numeric_value !== undefined && response.numeric_value !== null) return true;
  if (response.text_value && response.text_value.trim()) return true;
  if (response.json_value && Object.keys(response.json_value).length > 0) return true;
  return false;
}

export function buildResponsePayload(
  sections: PerformanceTemplateSnapshotSection[],
  values: Record<string, AppraisalDraftResponseInput>,
): AppraisalDraftResponseInput[] {
  const payload: AppraisalDraftResponseInput[] = [];

  sections.forEach((section) => {
    section.items.forEach((item) => {
      const key = item.id || item.key;
      const response = values[key] ?? values[item.key];

      if (!responseHasValue(response)) {
        return;
      }

      payload.push({
        template_item: item.id || response?.template_item,
        template_item_key: item.key,
        numeric_value: response?.numeric_value,
        text_value: response?.text_value,
        json_value: response?.json_value,
      });
    });
  });

  return payload;
}
