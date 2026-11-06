import { Card } from '../common';
import { PerformanceStatusBadge } from './PerformanceStatusBadge';
import type { AppraisalReviewerAssignment } from '../../types';

function formatDate(value?: string | null): string {
  if (!value) return '-';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(value));
}

function reviewerRoleLabel(value: string): string {
  if (value === 'SELF') return 'Employee self review';
  if (value === 'PRIMARY') return 'Manager review';
  if (value === 'SECONDARY') return 'Additional reviewer';
  if (value === 'HR') return 'HR sign-off';
  return value
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/^\w/, (character: string) => character.toUpperCase());
}

interface AppraisalProgressHeaderProps {
  title: string;
  subtitle?: string;
  status: string;
  cycleLabel?: string;
  selfReviewDeadline?: string;
  reviewerDeadline?: string;
  signoffDeadline?: string;
  reviewerAssignments?: AppraisalReviewerAssignment[];
}

export function AppraisalProgressHeader({
  title,
  subtitle,
  status,
  cycleLabel,
  selfReviewDeadline,
  reviewerDeadline,
  signoffDeadline,
  reviewerAssignments = [],
}: AppraisalProgressHeaderProps) {
  return (
    <Card className="overflow-hidden border-none bg-gradient-to-r from-slate-900 via-slate-900 to-teal-900 text-white shadow-xl">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <PerformanceStatusBadge status={status} className="bg-white/10 text-white" />
            {cycleLabel ? (
              <span className="rounded-full border border-white/15 px-3 py-1 text-xs font-medium text-slate-200">
                {cycleLabel}
              </span>
            ) : null}
          </div>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
            {subtitle ? <p className="mt-1 max-w-2xl text-sm text-slate-300">{subtitle}</p> : null}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
            <p className="text-xs uppercase tracking-[0.16em] text-slate-400">Self Review</p>
            <p className="mt-2 text-lg font-semibold">{formatDate(selfReviewDeadline)}</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
            <p className="text-xs uppercase tracking-[0.16em] text-slate-400">Manager Review</p>
            <p className="mt-2 text-lg font-semibold">{formatDate(reviewerDeadline)}</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
            <p className="text-xs uppercase tracking-[0.16em] text-slate-400">Sign-off</p>
            <p className="mt-2 text-lg font-semibold">{formatDate(signoffDeadline)}</p>
          </div>
        </div>
      </div>

      {reviewerAssignments.length ? (
        <div className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {reviewerAssignments.map((assignment) => (
            <div
              key={assignment.id}
              className="rounded-2xl border border-white/10 bg-black/15 p-4 backdrop-blur-sm"
            >
              <p className="text-xs uppercase tracking-[0.16em] text-slate-400">
                {reviewerRoleLabel(assignment.reviewer_role)}
              </p>
              <p className="mt-2 text-sm font-semibold text-white">
                {assignment.reviewer_name || 'Unassigned'}
              </p>
              <div className="mt-3 flex items-center justify-between gap-3 text-xs text-slate-300">
                <span>Due {formatDate(assignment.due_date)}</span>
                <PerformanceStatusBadge status={assignment.status} />
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </Card>
  );
}
