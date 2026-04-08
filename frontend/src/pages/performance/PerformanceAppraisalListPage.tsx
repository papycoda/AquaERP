import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, Input, NotAvailableBanner, Select, Skeleton } from '../../components/common';
import { PerformanceModeBanner, PerformanceStatusBadge } from '../../components/performance';
import { usePerformanceAppraisals, usePerformanceCycles } from '../../hooks';
import { formatDate, formatScore } from './helpers';
import type { AppraisalStatus } from '../../types';

type AppraisalListVariant = 'employee' | 'manager' | 'hr';

interface PerformanceAppraisalListPageProps {
  variant: AppraisalListVariant;
  title: string;
  description: string;
  detailBasePath: string;
}

const statusOptions: Array<{ value: '' | AppraisalStatus; label: string }> = [
  { value: '', label: 'All statuses' },
  { value: 'ASSIGNED', label: 'Assigned' },
  { value: 'SELF_REVIEW', label: 'Self review' },
  { value: 'UNDER_REVIEW', label: 'Under review' },
  { value: 'PENDING_SIGNOFF', label: 'Pending sign-off' },
  { value: 'PUBLISHED', label: 'Published' },
  { value: 'ACKNOWLEDGED', label: 'Acknowledged' },
  { value: 'LOCKED', label: 'Locked' },
];

function getScope(variant: AppraisalListVariant): 'mine' | 'manager' | 'hr' {
  if (variant === 'manager') return 'manager';
  if (variant === 'hr') return 'hr';
  return 'mine';
}

export function PerformanceAppraisalListPage({
  variant,
  title,
  description,
  detailBasePath,
}: PerformanceAppraisalListPageProps) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'' | AppraisalStatus>('');
  const [cycleId, setCycleId] = useState('');
  const shouldLoadCycles = variant === 'hr';
  const cyclesQuery = usePerformanceCycles({ enabled: shouldLoadCycles });
  const appraisalsQuery = usePerformanceAppraisals({
    scope: getScope(variant),
    search: search || undefined,
    status: status || undefined,
    cycle_id: shouldLoadCycles ? cycleId || undefined : undefined,
  });
  const dataSource = appraisalsQuery.data?.source ?? cyclesQuery.data?.source;

  const cycles =
    shouldLoadCycles && cyclesQuery.data?.available ? cyclesQuery.data.data ?? [] : [];
  const cycleOptions = cycles.map((cycle) => ({
    value: cycle.id,
    label: cycle.period_label || cycle.name,
  }));

  const appraisals = appraisalsQuery.data?.available ? appraisalsQuery.data.data ?? [] : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{title}</h1>
        <p className="text-slate-500">{description}</p>
      </div>

      <PerformanceModeBanner source={dataSource} />

      {appraisalsQuery.data?.available === false ? (
        <NotAvailableBanner description="Performance appraisal list endpoints are not available yet. The route structure is in place and will light up when the backend ships." />
      ) : null}

      <Card title="Filters" subtitle="Narrow the appraisal queue by cycle, state, or employee">
        <div className="grid gap-3 md:grid-cols-3">
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={
              variant === 'employee'
                ? 'Search cycle or template'
                : 'Search employee or cycle'
            }
          />
          <Select
            value={status}
            onChange={(event) => setStatus(event.target.value as '' | AppraisalStatus)}
            options={statusOptions}
          />
          <Select
            value={cycleId}
            onChange={(event) => setCycleId(event.target.value)}
            options={cycleOptions}
            placeholder="All cycles"
            disabled={!shouldLoadCycles || !cycleOptions.length}
          />
        </div>
      </Card>

      <Card
        title={
          variant === 'employee'
            ? `My Appraisals (${appraisals.length})`
            : variant === 'manager'
              ? `Team Reviews (${appraisals.length})`
              : `Appraisal Queue (${appraisals.length})`
        }
      >
        {appraisalsQuery.isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
          </div>
        ) : appraisals.length ? (
          <div className="space-y-3">
            {appraisals.map((appraisal) => (
              <Link
                key={appraisal.id}
                to={`${detailBasePath}/${appraisal.id}`}
                className="block rounded-2xl border border-slate-200 bg-white p-4 transition-colors hover:border-teal-200 hover:bg-teal-50/30"
              >
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-lg font-semibold text-slate-900">
                        {appraisal.employee_name || appraisal.cycle_name || 'Appraisal'}
                      </p>
                      <PerformanceStatusBadge status={appraisal.status} />
                    </div>
                    <p className="mt-1 text-sm text-slate-500">
                      {appraisal.period_label || appraisal.cycle_name || 'Cycle pending'} -{' '}
                      {appraisal.template_name || 'Template pending'}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      Published: {formatDate(appraisal.published_at)} - Acknowledged:{' '}
                      {formatDate(appraisal.acknowledged_at)}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-2xl bg-slate-50 px-4 py-3">
                      <p className="text-xs uppercase tracking-[0.16em] text-slate-500">
                        Official
                      </p>
                      <p className="mt-2 text-lg font-semibold text-slate-900">
                        {formatScore(appraisal.official_score)}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-slate-50 px-4 py-3">
                      <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Self</p>
                      <p className="mt-2 text-lg font-semibold text-slate-900">
                        {formatScore(appraisal.self_score)}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-slate-50 px-4 py-3">
                      <p className="text-xs uppercase tracking-[0.16em] text-slate-500">
                        Variance
                      </p>
                      <p className="mt-2 text-lg font-semibold text-slate-900">
                        {formatScore(appraisal.variance_score)}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-slate-50 px-4 py-3">
                      <p className="text-xs uppercase tracking-[0.16em] text-slate-500">
                        Reviewers
                      </p>
                      <p className="mt-2 text-lg font-semibold text-slate-900">
                        {appraisal.reviewer_assignments.length}
                      </p>
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-10 text-center text-slate-500">
            No performance appraisals match the current filters.
          </div>
        )}
      </Card>
    </div>
  );
}
