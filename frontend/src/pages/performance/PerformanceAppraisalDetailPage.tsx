import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Button, Card, NotAvailableBanner, Select, Skeleton } from '../../components/common';
import {
  AppraisalProgressHeader,
  ScoreSummaryCard,
  SectionRenderer,
  SignoffPanel,
} from '../../components/performance';
import {
  usePerformanceAcknowledge,
  usePerformanceAppraisal,
  usePerformanceDevelopmentPlans,
  usePerformancePublish,
  usePerformanceSaveDraft,
  usePerformanceSubmitReview,
  usePerformanceSubmitSelf,
  usePerformanceUpdateDevelopmentPlan,
} from '../../hooks';
import { useToast } from '../../components/common/Toast';
import {
  buildResponseMap,
  buildResponsePayload,
  formatDate,
  formatDateTime,
  getVisibleResponseLabel,
  getTemplateSnapshot,
} from './helpers';
import type { AppraisalDraftResponseInput, DevelopmentPlanStatus } from '../../types';
import { actorHelpText, reviewStatusMessage } from './reviewUx';

type AppraisalDetailVariant = 'employee' | 'manager' | 'hr';

interface PerformanceAppraisalDetailPageProps {
  variant: AppraisalDetailVariant;
}

const developmentPlanStatuses: Array<{ value: DevelopmentPlanStatus; label: string }> = [
  { value: 'NOT_STARTED', label: 'Not started' },
  { value: 'IN_PROGRESS', label: 'In progress' },
  { value: 'COMPLETE', label: 'Complete' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

export function PerformanceAppraisalDetailPage({
  variant,
}: PerformanceAppraisalDetailPageProps) {
  const toast = useToast();
  const { id = '' } = useParams();
  const detailQuery = usePerformanceAppraisal(id);
  const developmentPlansQuery = usePerformanceDevelopmentPlans(id);
  const saveDraft = usePerformanceSaveDraft();
  const submitSelf = usePerformanceSubmitSelf();
  const submitReview = usePerformanceSubmitReview();
  const publish = usePerformancePublish();
  const acknowledge = usePerformanceAcknowledge();
  const updatePlan = usePerformanceUpdateDevelopmentPlan();
  const [draftValues, setDraftValues] = useState<Record<string, AppraisalDraftResponseInput>>({});
  const [actionsAvailable, setActionsAvailable] = useState<boolean | null>(null);

  const detail = detailQuery.data?.available ? detailQuery.data.data : null;
  const templateSnapshot = getTemplateSnapshot(detail);
  const sections = useMemo(
    () => templateSnapshot?.sections ?? [],
    [templateSnapshot],
  );
  const actorContext = detail?.actor_context;

  useEffect(() => {
    if (detail) {
      setDraftValues(buildResponseMap(detail));
    }
  }, [detail]);

  const payload = useMemo(
    () => buildResponsePayload(sections, draftValues),
    [draftValues, sections],
  );

  const canEditContent = Boolean(
    actorContext?.can_save_draft ||
      actorContext?.can_submit_self ||
      actorContext?.can_submit_review,
  );
  const canUpdateDevelopmentPlans = Boolean(
    actorContext?.is_subject || actorContext?.can_manage_workflow,
  );
  const responseViewLabel = getVisibleResponseLabel(detail);

  const readOnlyNote = !actorContext?.can_view
    ? 'You do not have access to this review.'
    : canEditContent
      ? undefined
      : actorContext.is_subject
        ? 'You can view this review. Only your self review is editable at this step.'
        : actorContext.viewer_scope === 'admin'
          ? 'You are viewing this review in HR oversight mode. Review answers stay read-only unless a workflow action is available.'
          : actorContext.viewer_scope === 'reviewer'
            ? 'This review is read-only because your step is complete or not active yet.'
            : 'This review is read-only right now.';

  const developmentPlans = developmentPlansQuery.data?.available
    ? developmentPlansQuery.data.data ?? []
    : [];

  const handleMutationUnavailable = () => {
    setActionsAvailable(false);
    toast.error('Review action endpoint is not available yet');
  };

  const handleSaveDraft = async () => {
    if (!id) return;
    const result = await saveDraft.mutateAsync({ id, responses: payload });
    if (!result.available) {
      handleMutationUnavailable();
      return;
    }
    setActionsAvailable(true);
    toast.success(result.data?.message || 'Draft saved');
  };

  const handleSubmit = async () => {
    if (!id) return;

    const mutation = actorContext?.can_submit_self
      ? submitSelf
      : actorContext?.can_submit_review
        ? submitReview
        : null;

    if (!mutation) {
      return;
    }

    const result = await mutation.mutateAsync({ id, responses: payload });
    if (!result.available) {
      handleMutationUnavailable();
      return;
    }
    setActionsAvailable(true);
    toast.success(result.data?.message || 'Review submitted');
  };

  const handlePublish = async () => {
    if (!id) return;
    const result = await publish.mutateAsync({ id });
    if (!result.available) {
      handleMutationUnavailable();
      return;
    }
    setActionsAvailable(true);
    toast.success(result.data?.message || 'Review published');
  };

  const handleAcknowledge = async (comment?: string) => {
    if (!id) return;
    const result = await acknowledge.mutateAsync({ id, comment });
    if (!result.available) {
      handleMutationUnavailable();
      return;
    }
    setActionsAvailable(true);
    toast.success(result.data?.message || 'Acknowledgement recorded');
  };

  const headerTitle = detail?.appraisal.employee_name
    ? variant === 'employee'
      ? `${detail.appraisal.period_label || 'Current'} review`
      : `${detail.appraisal.employee_name} review`
    : 'Performance Review';

  const headerSubtitle = detail?.appraisal.template_name
    ? `${detail.appraisal.template_name} - ${
        detail.appraisal.published_at
          ? `Last published ${formatDateTime(detail.appraisal.published_at)}`
          : 'Not published yet'
      }`
    : 'Complete the current step and save as you go.';

  const selfAssignment = detail?.appraisal.reviewer_assignments.find(
    (assignment) => assignment.reviewer_role === 'SELF',
  );
  const primaryAssignment = detail?.appraisal.reviewer_assignments.find(
    (assignment) => assignment.reviewer_role === 'PRIMARY',
  );

  const scopeLabel =
    actorContext?.viewer_scope === 'subject'
      ? 'My review'
      : actorContext?.viewer_scope === 'reviewer'
        ? 'Assigned manager review'
      : actorContext?.viewer_scope === 'admin'
          ? 'Administrative oversight'
          : 'No access';

  const submitLabel = actorContext?.can_submit_self
    ? 'Submit self review'
    : actorContext?.can_submit_review
      ? 'Submit manager review'
      : null;

  return (
    <div className="space-y-6">
      {detailQuery.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-48 w-full" />
          <Skeleton className="h-96 w-full" />
        </div>
      ) : detailQuery.data?.available === false ? (
        <NotAvailableBanner description="Review detail endpoints are not available yet. The page is ready and waiting for backend data." />
      ) : detail ? (
        <>
          <AppraisalProgressHeader
            title={headerTitle}
            subtitle={headerSubtitle}
            status={detail.appraisal.status}
            cycleLabel={detail.appraisal.period_label || detail.appraisal.cycle_name}
            selfReviewDeadline={selfAssignment?.due_date ?? undefined}
            reviewerDeadline={primaryAssignment?.due_date ?? undefined}
            reviewerAssignments={detail.appraisal.reviewer_assignments}
          />

          {actionsAvailable === false ? (
            <NotAvailableBanner description="Some performance workflow actions are not available on the backend yet. Viewing still works." />
          ) : null}

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.55fr)_minmax(320px,0.95fr)]">
            <div className="space-y-6">
              <Card
                title="Next step"
                subtitle={actorHelpText(actorContext)}
              >
                <div className="flex flex-wrap gap-3">
                  {actorContext?.can_save_draft ? (
                    <Button
                      variant="secondary"
                      onClick={handleSaveDraft}
                      isLoading={saveDraft.isPending}
                    >
                      Save Draft
                    </Button>
                  ) : null}
                  {submitLabel ? (
                    <Button
                      onClick={handleSubmit}
                      isLoading={submitSelf.isPending || submitReview.isPending}
                    >
                      {submitLabel}
                    </Button>
                  ) : null}
                  {actorContext?.can_publish ? (
                    <Button
                      variant="success"
                      onClick={handlePublish}
                      isLoading={publish.isPending}
                    >
                      Publish review
                    </Button>
                  ) : null}
                </div>

                {!actorContext?.allowed_actions?.length ? (
                  <div className="mt-4 rounded-2xl border border-dashed border-slate-200 px-4 py-6 text-sm text-slate-500">
                    There is nothing for you to do on this review right now.
                  </div>
                ) : null}

                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-xs uppercase tracking-[0.16em] text-slate-500">
                      Your role
                    </p>
                    <p className="mt-2 text-sm font-semibold text-slate-900">
                      {scopeLabel}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-xs uppercase tracking-[0.16em] text-slate-500">
                      You can see
                    </p>
                    <p className="mt-2 text-sm font-semibold text-slate-900">
                      {responseViewLabel}
                    </p>
                  </div>
                </div>
              </Card>

              {sections.length ? (
                <SectionRenderer
                  sections={sections}
                  values={draftValues}
                  disabled={!canEditContent}
                  readOnlyNote={readOnlyNote}
                  onChange={(nextValue) =>
                    setDraftValues((current) => ({
                      ...current,
                      [nextValue.template_item || nextValue.template_item_key]: nextValue,
                    }))
                  }
                />
              ) : (
                <Card title="Review Form">
                  <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-10 text-center text-slate-500">
                    The review form is not available yet.
                  </div>
                </Card>
              )}
            </div>

            <div className="space-y-6">
              <ScoreSummaryCard
                appraisal={detail.appraisal}
                sectionScores={detail.section_scores}
              />

              <Card title="Review details">
                <div className="space-y-3 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-500">Status</span>
                    <span className="font-medium text-slate-900">
                      {reviewStatusMessage(detail.appraisal.status)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-500">Review period</span>
                    <span className="font-medium text-slate-900">
                      {detail.appraisal.period_label || detail.appraisal.cycle_name || '-'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-500">Published</span>
                    <span className="font-medium text-slate-900">
                      {formatDate(detail.appraisal.published_at)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-500">Acknowledged</span>
                    <span className="font-medium text-slate-900">
                      {formatDate(detail.appraisal.acknowledged_at)}
                    </span>
                  </div>
                </div>
              </Card>

              <SignoffPanel
                signoffs={detail.signoffs}
                canAcknowledge={actorContext?.can_acknowledge}
                isAcknowledging={acknowledge.isPending}
                onAcknowledge={handleAcknowledge}
              />

              <Card
                title="Development Plan"
                subtitle="Post-review actions owned by the employee, with HR oversight when needed."
              >
                {developmentPlansQuery.data?.available === false ? (
                  <NotAvailableBanner description="Development plan endpoints are not available yet." />
                ) : developmentPlansQuery.isLoading ? (
                  <div className="space-y-3">
                    <Skeleton className="h-24 w-full" />
                  </div>
                ) : developmentPlans.length ? (
                  <div className="space-y-3">
                    {!canUpdateDevelopmentPlans ? (
                      <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
                        Development plans are read-only in this view.
                      </div>
                    ) : null}
                    {developmentPlans.map((plan) => (
                      <div
                        key={plan.id}
                        className="rounded-2xl border border-slate-200 p-4"
                      >
                        <div className="flex flex-col gap-3">
                          <div>
                            <p className="font-medium text-slate-900">{plan.title}</p>
                            <p className="text-sm text-slate-500">
                              {plan.development_area} - Owner: {plan.owner_name || 'Unassigned'}
                            </p>
                          </div>
                          <p className="text-sm text-slate-700">{plan.action_item}</p>
                          <div className="grid gap-3 md:grid-cols-[1fr_180px]">
                            <p className="text-sm text-slate-500">
                              Target date: {formatDate(plan.target_date)}
                            </p>
                            <Select
                              value={plan.status}
                              onChange={async (event) => {
                                const result = await updatePlan.mutateAsync({
                                  id: plan.id,
                                  patch: {
                                    status: event.target.value as DevelopmentPlanStatus,
                                  },
                                });
                                if (!result.available) {
                                  handleMutationUnavailable();
                                  return;
                                }
                                setActionsAvailable(true);
                                toast.success('Development plan updated');
                              }}
                              options={developmentPlanStatuses}
                              disabled={updatePlan.isPending || !canUpdateDevelopmentPlans}
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-8 text-sm text-slate-500">
                    No development plans have been attached to this review yet.
                  </div>
                )}
              </Card>
            </div>
          </div>
        </>
      ) : (
        <NotAvailableBanner description="No review payload was returned for this record." />
      )}
    </div>
  );
}
