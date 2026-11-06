import { Link } from 'react-router-dom';
import { Card, Skeleton } from '../../components/common';
import { useMyPerformanceAppraisals } from '../../hooks';
import type { AppraisalRecord, AppraisalReviewerAssignment } from '../../types';
import { formatScore } from './helpers';
import { progressForReview, reviewDueText, reviewStatusMessage } from './reviewUx';

type ReviewStage = 'self' | 'manager' | 'hr';

function assignmentFor(review: AppraisalRecord, role: AppraisalReviewerAssignment['reviewer_role']) {
  return review.reviewer_assignments.find((assignment) => assignment.reviewer_role === role) ?? null;
}

function completedQuestionText(review: AppraisalRecord): string {
  const selfAssignment = assignmentFor(review, 'SELF');
  const total = review.template_snapshot?.sections?.reduce(
    (sum, section) => sum + section.items.filter((item) => item.is_required).length,
    0,
  ) ?? 0;
  const completed = review.responses.filter((response) => {
    if (selfAssignment && response.reviewer_assignment !== selfAssignment.id) return false;
    return Boolean(response.numeric_value ?? response.text_value?.trim() ?? Object.keys(response.json_value ?? {}).length);
  }).length;

  if (!total) return 'In progress';
  return `In progress (${Math.min(completed, total)}/${total} questions)`;
}

function employeeActionLabel(review: AppraisalRecord): string {
  if (review.status === 'ASSIGNED' || review.status === 'SELF_REVIEW') return 'Complete Self-Review';
  if (review.status === 'PUBLISHED') return 'Acknowledge Review';
  if (review.status === 'ACKNOWLEDGED') return 'View Details';
  return 'View Review';
}

function nextStepText(review: AppraisalRecord): string {
  switch (review.status) {
    case 'ASSIGNED':
    case 'SELF_REVIEW':
      return 'Finish your self-assessment and submit it to your manager.';
    case 'UNDER_REVIEW':
      return 'Your manager is reviewing the submission.';
    case 'READY':
    case 'PENDING_SIGNOFF':
      return 'HR is preparing the final review.';
    case 'PUBLISHED':
      return 'Review the final appraisal and acknowledge it.';
    case 'ACKNOWLEDGED':
      return 'Completed and archived in your review history.';
    default:
      return reviewStatusMessage(review.status);
  }
}

function activeStage(review: AppraisalRecord): ReviewStage {
  if (review.status === 'UNDER_REVIEW') return 'manager';
  if (['READY', 'PENDING_SIGNOFF', 'PUBLISHED', 'ACKNOWLEDGED', 'LOCKED'].includes(review.status)) return 'hr';
  return 'self';
}

function stageState(review: AppraisalRecord, stage: ReviewStage): 'active' | 'done' | 'waiting' {
  const active = activeStage(review);
  const order: ReviewStage[] = ['self', 'manager', 'hr'];
  const stageIndex = order.indexOf(stage);
  const activeIndex = order.indexOf(active);
  if (stageIndex < activeIndex || review.status === 'ACKNOWLEDGED') return 'done';
  if (stageIndex === activeIndex) return 'active';
  return 'waiting';
}

function stageCopy(review: AppraisalRecord, stage: ReviewStage) {
  const state = stageState(review, stage);
  if (stage === 'self') {
    return {
      label: `Self-Review: ${progressForReview(review)}%`,
      detail: state === 'done' ? 'Submitted' : completedQuestionText(review),
    };
  }
  if (stage === 'manager') {
    return {
      label: 'Manager Appraisal',
      detail: state === 'done' ? 'Submitted' : state === 'active' ? 'In review' : 'Awaiting Submission',
    };
  }
  return {
    label: 'HR Overview',
    detail: state === 'done' ? 'Approved' : state === 'active' ? 'Final review' : 'Awaiting Submission',
  };
}

function scoreText(value: AppraisalRecord['official_score'] | AppraisalRecord['self_score']) {
  const score = formatScore(value);
  return score === '-' ? '-' : `${score} / 5.0`;
}

function historyStatus(review: AppraisalRecord): string {
  if (review.status === 'ACKNOWLEDGED' || review.status === 'PUBLISHED') return 'Approved';
  return reviewStatusMessage(review.status);
}

export function EmployeePerformanceListPage() {
  const reviewsQuery = useMyPerformanceAppraisals();
  const reviews = reviewsQuery.data?.available ? reviewsQuery.data.data ?? [] : [];
  const activeReview = reviews.find((review) => !['ACKNOWLEDGED', 'LOCKED'].includes(review.status)) ?? reviews[0];
  const previousReviews = reviews.filter((review) => review.id !== activeReview?.id);
  const progress = progressForReview(activeReview);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-aqua-700">Performance /</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-950">My reviews</h1>
        <p className="mt-1 text-slate-700">Complete active reviews, track appraisal progress, and view past feedback.</p>
      </div>

      {reviewsQuery.isLoading ? (
        <Skeleton className="h-96 w-full" />
      ) : activeReview ? (
        <Card className="p-5 sm:p-6">
          <div className="rounded-xl border border-aqua-600 bg-white p-5 shadow-[0_8px_24px_rgba(20,184,166,0.18)]">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <div className="inline-flex rounded-lg bg-aqua-300/80 px-3 py-1 text-sm font-medium text-slate-950">
                  ACTION REQUIRED | {reviewDueText(activeReview).replace('Self review due ', 'Due ')}
                </div>
                <h2 className="mt-3 text-2xl font-bold text-slate-950">
                  {activeReview.period_label || activeReview.cycle_name}: {activeReview.template_name || 'Assigned review'}
                </h2>
              </div>
              <Link
                to={`/app/performance/${activeReview.id}`}
                className="inline-flex min-h-12 items-center justify-center rounded-lg bg-aqua-500 px-6 py-3 text-base font-bold text-white shadow-[0_12px_26px_rgba(20,184,166,0.45)] transition hover:bg-aqua-600 focus:outline-none focus:ring-4 focus:ring-aqua-200"
              >
                {employeeActionLabel(activeReview)} <span className="ml-2 text-xl leading-none">-&gt;</span>
              </Link>
            </div>

            <div className="mt-6 flex flex-col gap-4 lg:flex-row lg:items-start">
              {(['self', 'manager', 'hr'] as ReviewStage[]).map((stage, index) => {
                const state = stageState(activeReview, stage);
                const copy = stageCopy(activeReview, stage);
                return (
                  <div className="flex flex-col gap-4 lg:flex-1 lg:flex-row lg:items-start" key={stage}>
                    <div className="min-w-0 lg:flex-1">
                      <div
                        className={[
                          'rounded-full border px-5 py-3 text-base font-semibold',
                          state === 'active'
                            ? 'border-aqua-700 bg-aqua-300 text-slate-950 shadow-[0_8px_18px_rgba(20,184,166,0.35)]'
                            : state === 'done'
                              ? 'border-aqua-300 bg-aqua-50 text-aqua-900'
                              : 'border-slate-300 bg-slate-200 text-slate-700',
                        ].join(' ')}
                      >
                        [{copy.label}]
                      </div>
                      <p className="mt-2 px-5 text-sm text-slate-700">{copy.detail}</p>
                    </div>
                    {index < 2 ? (
                      <div className="hidden shrink-0 pt-3 text-3xl font-light text-aqua-700 lg:block">-&gt;</div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-5 grid gap-4 lg:grid-cols-3">
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-lg font-semibold text-slate-950">Review Form Details</p>
              <p className="mt-1 text-slate-900">Name: {activeReview.template_name || 'Assigned review form'}</p>
              <p className="text-slate-900">Template: Standard Ops Appraisal V{activeReview.template_version ?? 1}</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-lg font-semibold text-slate-950">Self-Assessment Scoring</p>
              <p className="mt-1 text-slate-900">
                Average Score: {scoreText(activeReview.self_score)} {activeReview.self_score ? '' : `(${progress}% complete)`}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-lg font-semibold text-slate-950">Next Steps</p>
              <p className="mt-1 text-slate-900">{nextStepText(activeReview)}</p>
            </div>
          </div>
        </Card>
      ) : (
        <Card>
          <div className="py-12 text-center">
            <h2 className="text-lg font-semibold text-slate-900">No review is assigned yet</h2>
            <p className="mt-2 text-sm text-slate-500">When HR or your manager starts a review, it will appear here.</p>
          </div>
        </Card>
      )}

      <Card className="p-5 sm:p-6">
        <div className="border-b border-slate-200 pb-3">
          <h2 className="text-xl font-bold text-slate-950">Review History</h2>
          <p className="mt-1 text-slate-700">Past Reviews</p>
        </div>
        {previousReviews.length ? (
          <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
            <div className="overflow-x-auto">
              <table className="min-w-[900px] w-full border-collapse text-left text-sm">
                <thead className="bg-slate-50 text-slate-900">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Period</th>
                    <th className="px-4 py-3 font-semibold">Review Form</th>
                    <th className="px-4 py-3 font-semibold">Manager</th>
                    <th className="px-4 py-3 font-semibold">Score</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {previousReviews.map((review) => {
                    const manager = assignmentFor(review, 'PRIMARY')?.reviewer_name || 'Manager';
                    return (
                      <tr key={review.id} className="transition hover:bg-aqua-50">
                        <td className="px-4 py-3 text-slate-950">{review.period_label || review.cycle_name}</td>
                        <td className="px-4 py-3 text-slate-800">{review.template_name || 'Review form'}</td>
                        <td className="px-4 py-3 text-slate-700">{manager}</td>
                        <td className="px-4 py-3 font-medium text-slate-950">{scoreText(review.official_score)}</td>
                        <td className="px-4 py-3">
                          <span className="inline-flex rounded-md bg-green-100 px-2 py-1 text-xs font-semibold text-green-800">
                            {historyStatus(review)}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <Link to={`/app/performance/${review.id}`} className="font-semibold text-slate-950 hover:text-aqua-700">
                            View Details -&gt;
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <p className="mt-4 text-sm text-slate-500">No previous reviews yet.</p>
        )}
      </Card>
    </div>
  );
}
