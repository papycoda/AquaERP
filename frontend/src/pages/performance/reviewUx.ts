import type { AppraisalRecord, AppraisalStatus, PerformanceActorContext } from '../../types';
import { formatDate } from './helpers';

export function reviewStatusMessage(status?: AppraisalStatus | string): string {
  switch (status) {
    case 'ASSIGNED':
      return 'Ready for employee self review';
    case 'SELF_REVIEW':
      return 'Employee is completing their self review';
    case 'UNDER_REVIEW':
      return 'Waiting for manager feedback';
    case 'READY':
      return 'Ready for HR to publish';
    case 'PENDING_SIGNOFF':
      return 'Waiting for final sign-off';
    case 'PUBLISHED':
      return 'Published and ready for employee acknowledgement';
    case 'ACKNOWLEDGED':
      return 'Completed and acknowledged';
    case 'LOCKED':
      return 'Locked';
    case 'NOT_ASSIGNED':
      return 'Not started';
    default:
      return 'Review status unavailable';
  }
}

export function reviewNextAction(review?: AppraisalRecord | null): string {
  if (!review) return 'Start review';
  switch (review.status) {
    case 'ASSIGNED':
    case 'SELF_REVIEW':
      return 'Waiting on employee';
    case 'UNDER_REVIEW':
      return 'Continue manager review';
    case 'READY':
    case 'PENDING_SIGNOFF':
      return 'Publish review';
    case 'PUBLISHED':
      return 'Awaiting acknowledgement';
    case 'ACKNOWLEDGED':
      return 'View completed review';
    default:
      return 'View review';
  }
}

export function reviewDueText(review?: AppraisalRecord | null): string {
  const selfDue = review?.reviewer_assignments?.find((assignment) => assignment.reviewer_role === 'SELF')?.due_date;
  const managerDue = review?.reviewer_assignments?.find((assignment) => assignment.reviewer_role === 'PRIMARY')?.due_date;
  if (review?.status === 'ASSIGNED' || review?.status === 'SELF_REVIEW') {
    return selfDue ? `Self review due ${formatDate(selfDue)}` : 'Self review due date not set';
  }
  if (review?.status === 'UNDER_REVIEW') {
    return managerDue ? `Manager review due ${formatDate(managerDue)}` : 'Manager review due date not set';
  }
  return review?.period_label || review?.cycle_name || 'No active review period';
}

export function progressForReview(review?: AppraisalRecord | null): number {
  switch (review?.status) {
    case 'ASSIGNED':
      return 15;
    case 'SELF_REVIEW':
      return 30;
    case 'UNDER_REVIEW':
      return 55;
    case 'READY':
    case 'PENDING_SIGNOFF':
      return 78;
    case 'PUBLISHED':
      return 92;
    case 'ACKNOWLEDGED':
      return 100;
    default:
      return 0;
  }
}

export function actorHelpText(actorContext?: PerformanceActorContext | null): string {
  if (!actorContext?.can_view) return 'You do not have access to this review.';
  if (actorContext.can_submit_self) return 'Complete your self review, save if needed, then submit it to your manager.';
  if (actorContext.can_submit_review) return 'Review the employee self review, add manager feedback, then submit.';
  if (actorContext.can_publish) return 'Manager feedback is complete. HR can publish the review.';
  if (actorContext.can_acknowledge) return 'Read the final review and acknowledge it when ready.';
  return 'This review is read-only for you right now.';
}
