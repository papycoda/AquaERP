import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, Input, Modal, Select, Skeleton } from '../../components/common';
import {
  usePerformanceHRDashboard,
  usePerformanceLaunchReviewPeriod,
  usePerformanceTemplates,
} from '../../hooks';
import { useToast } from '../../components/common/Toast';
import type { LaunchReviewPeriodInput, LaunchReviewPeriodResult } from '../../types';
import { formatDate } from './helpers';
import { reviewStatusMessage } from './reviewUx';

function createInitialLaunchForm(): LaunchReviewPeriodInput {
  const today = new Date();
  const yyyy = today.getFullYear();
  return {
    name: `Annual Review ${yyyy}`,
    code: `ANNUAL-${yyyy}`,
    frequency: 'ANNUAL',
    period_label: `Annual ${yyyy}`,
    start_date: `${yyyy}-01-01`,
    self_review_deadline: `${yyyy}-01-15`,
    reviewer_deadline: `${yyyy}-01-25`,
    signoff_deadline: `${yyyy}-01-30`,
    lock_date: `${yyyy}-02-05`,
    default_template: null,
    population: { type: 'all' },
    preview_only: true,
  };
}

export function HRPerformanceDashboardPage() {
  const toast = useToast();
  const dashboardQuery = usePerformanceHRDashboard();
  const templatesQuery = usePerformanceTemplates();
  const launchPeriod = usePerformanceLaunchReviewPeriod();
  const [isLaunchOpen, setIsLaunchOpen] = useState(false);
  const [form, setForm] = useState<LaunchReviewPeriodInput>(createInitialLaunchForm);
  const [preview, setPreview] = useState<LaunchReviewPeriodResult | null>(null);

  const dashboard = dashboardQuery.data?.available ? dashboardQuery.data.data : null;
  const templates = templatesQuery.data?.available ? templatesQuery.data.data ?? [] : [];
  const activeTemplates = templates.filter((template) => template.status === 'ACTIVE');
  const templateOptions = activeTemplates.map((template) => ({ value: template.id, label: template.name }));

  const summaryCards = useMemo(() => {
    const summary = dashboard?.summary;
    return [
      ['Waiting on employees', summary?.awaiting_self_review ?? 0],
      ['Waiting on managers', summary?.awaiting_manager_review ?? 0],
      ['Ready to publish', summary?.pending_signoff ?? 0],
      ['Published', summary?.published ?? 0],
    ];
  }, [dashboard]);

  const runLaunch = async (previewOnly: boolean) => {
    const result = await launchPeriod.mutateAsync({ ...form, preview_only: previewOnly });
    if (!result.available) {
      toast.error('Review period launch is not available yet');
      return;
    }
    setPreview(result.data);
    if (!previewOnly && result.data?.status === 'launched') {
      toast.success(`Review period launched for ${result.data.created_count ?? 0} people`);
      setIsLaunchOpen(false);
      setForm(createInitialLaunchForm());
      setPreview(null);
    }
  };

  const updateForm = (patch: Partial<LaunchReviewPeriodInput>) => {
    setForm((current) => ({ ...current, ...patch }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-aqua-700">Performance admin</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Review period dashboard</h1>
          <p className="mt-1 text-slate-500">Launch review periods, watch blockers, and publish completed reviews.</p>
        </div>
        <Button onClick={() => setIsLaunchOpen(true)}>Start review period</Button>
      </div>

      {dashboardQuery.isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <div className="grid gap-4 md:grid-cols-4">
          {summaryCards.map(([label, value]) => (
            <Card key={label as string} className="p-4">
              <p className="text-sm text-slate-500">{label as string}</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">{value as number}</p>
            </Card>
          ))}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <Card title="Review periods" subtitle="Open and recent periods">
          {dashboard?.cycles?.length ? (
            <div className="space-y-3">
              {dashboard.cycles.slice(0, 6).map((cycle) => (
                <Link key={cycle.id} to={`/app/hr/performance/cycles/${cycle.id}`} className="block rounded-2xl border border-slate-200 p-4 hover:bg-aqua-50">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="font-semibold text-slate-900">{cycle.period_label || cycle.name}</p>
                      <p className="text-sm text-slate-500">
                        Self review due {formatDate(cycle.self_review_deadline)} · Manager review due{' '}
                        {formatDate(cycle.reviewer_deadline)}
                      </p>
                    </div>
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                      {cycle.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500">No review periods yet.</p>
          )}
        </Card>

        <Card title="Ready for attention" subtitle="Recent reviews HR may need to inspect or publish">
          {dashboard?.recent_appraisals?.length ? (
            <div className="space-y-3">
              {dashboard.recent_appraisals.map((review) => (
                <Link key={review.id} to={`/app/hr/performance/appraisals/${review.id}`} className="block rounded-xl bg-slate-50 p-3 hover:bg-aqua-50">
                  <p className="font-medium text-slate-900">{review.employee_name}</p>
                  <p className="text-sm text-slate-500">
                    {review.period_label || review.cycle_name} · {reviewStatusMessage(review.status)}
                  </p>
                </Link>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500">No recent reviews yet.</p>
          )}
        </Card>
      </div>

      <Modal
        isOpen={isLaunchOpen}
        onClose={() => setIsLaunchOpen(false)}
        title="Start review period"
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setIsLaunchOpen(false)}>Cancel</Button>
            <Button variant="secondary" onClick={() => runLaunch(true)} isLoading={launchPeriod.isPending}>Preview</Button>
            <Button
              onClick={() => runLaunch(false)}
              isLoading={launchPeriod.isPending}
              disabled={Boolean(preview?.blockers?.length)}
            >
              Launch
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            <Input label="Name" value={form.name} onChange={(event) => updateForm({ name: event.target.value })} />
            <Input label="Code" value={form.code} onChange={(event) => updateForm({ code: event.target.value })} />
            <Input label="Period label" value={form.period_label} onChange={(event) => updateForm({ period_label: event.target.value })} />
            <Select
              label="Review form"
              value={form.default_template || ''}
              onChange={(event) => updateForm({ default_template: event.target.value || null })}
              options={templateOptions}
              placeholder="Use active default"
            />
            <Input label="Start date" type="date" value={form.start_date} onChange={(event) => updateForm({ start_date: event.target.value })} />
            <Input label="Self review due" type="date" value={form.self_review_deadline} onChange={(event) => updateForm({ self_review_deadline: event.target.value })} />
            <Input label="Manager review due" type="date" value={form.reviewer_deadline} onChange={(event) => updateForm({ reviewer_deadline: event.target.value })} />
            <Input label="Final sign-off due" type="date" value={form.signoff_deadline} onChange={(event) => updateForm({ signoff_deadline: event.target.value })} />
          </div>
          <Select
            label="People included"
            value={form.population?.type || 'all'}
            onChange={(event) => updateForm({ population: { type: event.target.value as NonNullable<LaunchReviewPeriodInput['population']>['type'] } })}
            options={[
              { value: 'all', label: 'All active employees' },
              { value: 'department', label: 'Department' },
              { value: 'legal_entity', label: 'Legal entity' },
              { value: 'manager_team', label: 'Manager team' },
              { value: 'selected', label: 'Selected people' },
            ]}
          />
          {form.population?.type && form.population.type !== 'all' ? (
            <Input
              label="Selection id"
              value={
                form.population.type === 'selected'
                  ? (form.population.employee_ids ?? []).join(', ')
                  : form.population.department ||
                    form.population.legal_entity ||
                    form.population.manager ||
                    ''
              }
              placeholder="Paste a department, legal entity, manager, or employee id"
              onChange={(event) => {
                const value = event.target.value.trim();
                if (form.population?.type === 'department') {
                  updateForm({ population: { type: 'department', department: value } });
                } else if (form.population?.type === 'legal_entity') {
                  updateForm({ population: { type: 'legal_entity', legal_entity: value } });
                } else if (form.population?.type === 'manager_team') {
                  updateForm({ population: { type: 'manager_team', manager: value } });
                } else {
                  updateForm({
                    population: {
                      type: 'selected',
                      employee_ids: value
                        .split(',')
                        .map((item) => item.trim())
                        .filter(Boolean),
                    },
                  });
                }
              }}
            />
          ) : null}
          {preview ? (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <p className="font-semibold text-slate-900">Preview: {preview.selected_count} people selected</p>
              {preview.blockers.length ? (
                <div className="mt-2 space-y-1 text-sm text-coral-700">
                  {preview.blockers.map((blocker, index) => (
                    <p key={`${blocker.reason}-${index}`}>{blocker.employee_name ? `${blocker.employee_name}: ` : ''}{blocker.reason}</p>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-sm text-green-700">No blockers found. This review period is ready to launch.</p>
              )}
            </div>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}
