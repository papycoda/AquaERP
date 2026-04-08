import { Link } from 'react-router-dom';
import { Card, NotAvailableBanner, Skeleton } from '../../components/common';
import { PerformanceModeBanner, PerformanceStatusBadge } from '../../components/performance';
import { usePerformanceCycles } from '../../hooks';
import { formatDate } from './helpers';

export function PerformanceCycleListPage() {
  const cyclesQuery = usePerformanceCycles();
  const cycles = cyclesQuery.data?.available ? cyclesQuery.data.data ?? [] : [];
  const dataSource = cyclesQuery.data?.source;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Performance Cycles</h1>
        <p className="text-slate-500">
          Manage self-review, reviewer, and sign-off windows for each tenant-specific appraisal cycle.
        </p>
      </div>

      <PerformanceModeBanner source={dataSource} />

      {cyclesQuery.data?.available === false ? (
        <NotAvailableBanner description="Cycle endpoints are not available yet." />
      ) : null}

      <Card title={`Cycles (${cycles.length})`} subtitle="Every cycle remains isolated to the current tenant">
        {cyclesQuery.isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
          </div>
        ) : cycles.length ? (
          <div className="space-y-3">
            {cycles.map((cycle) => (
              <Link
                key={cycle.id}
                to={`/app/hr/performance/cycles/${cycle.id}`}
                className="block rounded-2xl border border-slate-200 p-4 transition-colors hover:border-teal-200 hover:bg-teal-50/30"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-lg font-semibold text-slate-900">{cycle.name}</p>
                      <PerformanceStatusBadge status={cycle.status} />
                    </div>
                    <p className="mt-1 text-sm text-slate-500">
                      {cycle.period_label} • {cycle.frequency}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-2xl bg-slate-50 px-4 py-3">
                      <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Start</p>
                      <p className="mt-2 text-sm font-semibold text-slate-900">
                        {formatDate(cycle.start_date)}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-slate-50 px-4 py-3">
                      <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Self</p>
                      <p className="mt-2 text-sm font-semibold text-slate-900">
                        {formatDate(cycle.self_review_deadline)}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-slate-50 px-4 py-3">
                      <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Review</p>
                      <p className="mt-2 text-sm font-semibold text-slate-900">
                        {formatDate(cycle.reviewer_deadline)}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-slate-50 px-4 py-3">
                      <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Lock</p>
                      <p className="mt-2 text-sm font-semibold text-slate-900">
                        {formatDate(cycle.lock_date)}
                      </p>
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-10 text-center text-slate-500">
            No cycles configured yet.
          </div>
        )}
      </Card>
    </div>
  );
}
