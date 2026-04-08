import { Link, useParams } from 'react-router-dom';
import { Card, NotAvailableBanner, Skeleton, StatCard } from '../../components/common';
import { PerformanceModeBanner, PerformanceStatusBadge } from '../../components/performance';
import { useHrPerformanceAppraisals, usePerformanceCycle } from '../../hooks';
import { formatDate } from './helpers';

export function PerformanceCycleDetailPage() {
  const { id = '' } = useParams();
  const cycleQuery = usePerformanceCycle(id);
  const appraisalsQuery = useHrPerformanceAppraisals({
    cycle_id: id || undefined,
  });
  const cycle = cycleQuery.data?.available ? cycleQuery.data.data : null;
  const appraisals = appraisalsQuery.data?.available ? appraisalsQuery.data.data ?? [] : [];
  const dataSource = cycleQuery.data?.source ?? appraisalsQuery.data?.source;

  const publishedCount = appraisals.filter((item) => item.status === 'PUBLISHED').length;
  const inProgressCount = appraisals.filter(
    (item) => item.status === 'ASSIGNED' || item.status === 'SELF_REVIEW' || item.status === 'UNDER_REVIEW',
  ).length;
  const pendingSignoffCount = appraisals.filter((item) => item.status === 'PENDING_SIGNOFF').length;

  return (
    <div className="space-y-6">
      {cycleQuery.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-80 w-full" />
        </div>
      ) : cycleQuery.data?.available === false ? (
        <NotAvailableBanner description="Cycle detail endpoint is not available yet." />
      ) : cycle ? (
        <>
          <PerformanceModeBanner source={dataSource} />

          <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{cycle.name}</h1>
                <PerformanceStatusBadge status={cycle.status} />
              </div>
              <p className="text-slate-500">{cycle.period_label} • {cycle.frequency}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Appraisals" value={appraisals.length} color="blue" />
            <StatCard label="In Progress" value={inProgressCount} color="yellow" />
            <StatCard label="Pending Sign-off" value={pendingSignoffCount} color="orange" />
            <StatCard label="Published" value={publishedCount} color="green" />
          </div>

          <Card title="Deadlines" subtitle="The cycle state machine is controlled by these dates">
            <div className="grid gap-3 md:grid-cols-5">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Start</p>
                <p className="mt-2 font-semibold text-slate-900">{formatDate(cycle.start_date)}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Self</p>
                <p className="mt-2 font-semibold text-slate-900">
                  {formatDate(cycle.self_review_deadline)}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Review</p>
                <p className="mt-2 font-semibold text-slate-900">
                  {formatDate(cycle.reviewer_deadline)}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Sign-off</p>
                <p className="mt-2 font-semibold text-slate-900">
                  {formatDate(cycle.signoff_deadline)}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Lock</p>
                <p className="mt-2 font-semibold text-slate-900">{formatDate(cycle.lock_date)}</p>
              </div>
            </div>
          </Card>

          <Card title={`Appraisal Records (${appraisals.length})`} subtitle="Tenant-scoped records for this cycle">
            {appraisalsQuery.isLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-20 w-full" />
              </div>
            ) : appraisals.length ? (
              <div className="space-y-3">
                {appraisals.map((appraisal) => (
                  <Link
                    key={appraisal.id}
                    to={`/app/hr/performance/appraisals/${appraisal.id}`}
                    className="block rounded-2xl border border-slate-200 p-4 transition-colors hover:border-teal-200 hover:bg-teal-50/30"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-medium text-slate-900">
                          {appraisal.employee_name || 'Employee'}
                        </p>
                        <p className="text-sm text-slate-500">
                          {appraisal.template_name || 'Template'} • Reviewers:{' '}
                          {appraisal.reviewer_assignments.length}
                        </p>
                      </div>
                      <PerformanceStatusBadge status={appraisal.status} />
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-10 text-center text-slate-500">
                No appraisal records have been assigned to this cycle yet.
              </div>
            )}
          </Card>
        </>
      ) : (
        <NotAvailableBanner description="No cycle payload was returned for this record." />
      )}
    </div>
  );
}
