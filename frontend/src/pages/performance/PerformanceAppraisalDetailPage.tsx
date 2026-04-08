import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Button, Card, NotAvailableBanner, Select, Skeleton } from '../../components/common';
import {
  AppraisalProgressHeader,
  PerformanceModeBanner,
  PerformanceStatusBadge,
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
  const sections = templateSnapshot?.sections ?? [];
  const actorContext = detail?.actor_context;
  const dataSource = detailQuery.data?.source ?? developmentPlansQuery.data?.source;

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
    ? 'You do not have access to this appraisal.'
    : canEditContent
      ? undefined
      : actorContext.is_subject
        ? 'You can view this appraisal, but only your self-assessment is editable. Official review content on your own appraisal is always read-only.'
        : actorContext.viewer_scope === 'admin'
          ? 'You are viewing this appraisal in oversight mode. Workflow actions may be available, but appraisal content remains read-only.'
          : actorContext.viewer_scope === 'reviewer'
            ? 'This assigned review is currently read-only because your review step is complete or not active.'
            : 'This appraisal is read-only in its current state.';

  const developmentPlans = developmentPlansQuery.data?.available
    ? developmentPlansQuery.data.data ?? []
    : [];

  const handleMutationUnavailable = () => {
    setActionsAvailable(false);
    toast.error('Performance action endpoint is not available yet');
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
    toast.success(result.data?.message || 'Appraisal published');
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
      ? `${detail.appraisal.period_label || 'Current cycle'} appraisal`
      : `${detail.appraisal.employee_name} appraisal`
    : 'Performance Appraisal';

  const headerSubtitle = detail?.appraisal.template_name
    ? `${detail.appraisal.template_name} - ${
        detail.appraisal.published_at
          ? `Last published ${formatDateTime(detail.appraisal.published_at)}`
          : 'Not published yet'
      }`
    : 'Review content is driven by the frozen template snapshot assigned to this appraisal.';

  const selfAssignment = detail?.appraisal.reviewer_assignments.find(
    (assignment) => assignment.reviewer_role === 'SELF',
  );
  const primaryAssignment = detail?.appraisal.reviewer_assignments.find(
    (assignment) => assignment.reviewer_role === 'PRIMARY',
  );

  const scopeLabel =
    actorContext?.viewer_scope === 'subject'
      ? 'My appraisal'
      : actorContext?.viewer_scope === 'reviewer'
        ? 'Assigned manager review'
        : actorContext?.viewer_scope === 'admin'
          ? 'Administrative oversight'
          : 'No access';

  const submitLabel = actorContext?.can_submit_self
    ? 'Submit Self Review'
    : actorContext?.can_submit_review
      ? 'Submit Manager Review'
      : null;

  return (
    <div className="space-y-6">
      {detailQuery.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-48 w-full" />
          <Skeleton className="h-96 w-full" />
        </div>
      ) : detailQuery.data?.available === false ? (
        <NotAvailableBanner description="Performance appraisal detail endpoints are not available yet. The shared detail workspace is in place and waiting for backend data." />
      ) : detail ? (
        <>
          <PerformanceModeBanner source={dataSource} />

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
                title="Workflow Actions"
                subtitle="The subject can edit only self-assessment content. Manager review and HR oversight stay separate."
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
                      Publish Appraisal
                    </Button>
                  ) : null}
                </div>

                {!actorContext?.allowed_actions?.length ? (
                  <div className="mt-4 rounded-2xl border border-dashed border-slate-200 px-4 py-6 text-sm text-slate-500">
                    No workflow actions are available for your current relationship to this appraisal.
                  </div>
                ) : null}

                <div className="mt-4 grid gap-3 md:grid-cols-3">
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-xs uppercase tracking-[0.16em] text-slate-500">
                      Access Scope
                    </p>
                    <p className="mt-2 text-sm font-semibold text-slate-900">
                      {scopeLabel}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-xs uppercase tracking-[0.16em] text-slate-500">
                      Visible Responses
                    </p>
                    <p className="mt-2 text-sm font-semibold text-slate-900">
                      {responseViewLabel}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-xs uppercase tracking-[0.16em] text-slate-500">
                      Allowed Actions
                    </p>
                    <p className="mt-2 text-sm font-semibold text-slate-900">
                      {actorContext?.allowed_actions?.length
                        ? actorContext.allowed_actions.join(', ')
                        : 'View only'}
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
                    Template snapshot data is not available on this appraisal yet.
                  </div>
                </Card>
              )}
            </div>

            <div className="space-y-6">
              <ScoreSummaryCard
                appraisal={detail.appraisal}
                sectionScores={detail.section_scores}
              />

              <Card title="Appraisal Facts">
                <div className="space-y-3 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-500">Status</span>
                    <PerformanceStatusBadge status={detail.appraisal.status} />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-500">Cycle</span>
                    <span className="font-medium text-slate-900">
                      {detail.appraisal.period_label || detail.appraisal.cycle_name || '-'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-500">Template version</span>
                    <span className="font-medium text-slate-900">
                      {detail.appraisal.template_version || '-'}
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
                    No development plans have been attached to this appraisal yet.
                  </div>
                )}
              </Card>
            </div>
          </div>
        </>
      ) : (
        <NotAvailableBanner description="No appraisal payload was returned for this record." />
      )}
    </div>
  );
}
