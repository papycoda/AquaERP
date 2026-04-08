import { Link, useNavigate } from 'react-router-dom';
import { Card, NotAvailableBanner, Skeleton, StatCard } from '../../components/common';
import { PerformanceModeBanner, PerformanceStatusBadge } from '../../components/performance';
import { usePerformanceCycles, usePerformanceHRDashboard } from '../../hooks';
import { formatDate } from './helpers';

export function HRPerformanceDashboardPage() {
  const navigate = useNavigate();
  const dashboardQuery = usePerformanceHRDashboard();
  const cyclesQuery = usePerformanceCycles();
  const dashboard = dashboardQuery.data?.available ? dashboardQuery.data.data : null;
  const cycles = cyclesQuery.data?.available ? cyclesQuery.data.data ?? [] : [];
  const dataSource = dashboardQuery.data?.source ?? cyclesQuery.data?.source;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Performance Admin</h1>
        <p className="text-slate-500">
          Run cycles, monitor tenant-wide progress, and manage workflow exceptions without becoming the default author of appraisal content.
        </p>
      </div>

      <PerformanceModeBanner source={dataSource} />

      {dashboardQuery.data?.available === false ? (
        <NotAvailableBanner description="Performance dashboard endpoints are not available yet. The admin screens are wired and waiting for backend data." />
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Appraisals"
          value={dashboardQuery.isLoading ? '...' : dashboard?.summary.total_appraisals ?? '-'}
          color="blue"
          onClick={() => navigate('/app/hr/performance')}
        />
        <StatCard
          label="Awaiting Self Review"
          value={dashboardQuery.isLoading ? '...' : dashboard?.summary.awaiting_self_review ?? '-'}
          color="yellow"
          onClick={() => navigate('/app/hr/performance')}
        />
        <StatCard
          label="Awaiting Manager Review"
          value={
            dashboardQuery.isLoading ? '...' : dashboard?.summary.awaiting_manager_review ?? '-'
          }
          color="orange"
          onClick={() => navigate('/app/hr/performance')}
        />
        <StatCard
          label="Published"
          value={dashboardQuery.isLoading ? '...' : dashboard?.summary.published ?? '-'}
          color="green"
          onClick={() => navigate('/app/hr/performance')}
        />
      </div>

      <Card title="Shortcuts" subtitle="Jump directly into configuration, oversight, and release flows">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Link
            to="/app/hr/performance/cycles"
            className="rounded-2xl bg-slate-100 px-4 py-4 text-left font-medium text-slate-900 transition-colors hover:bg-slate-200"
          >
            Review cycles
          </Link>
          <Link
            to="/app/hr/performance/templates"
            className="rounded-2xl bg-slate-100 px-4 py-4 text-left font-medium text-slate-900 transition-colors hover:bg-slate-200"
          >
            Templates
          </Link>
          <Link
            to="/app/hr/performance/templates/new"
            className="rounded-2xl bg-teal-50 px-4 py-4 text-left font-medium text-teal-900 transition-colors hover:bg-teal-100"
          >
            Build template
          </Link>
          <Link
            to="/app/hr/performance"
            className="rounded-2xl bg-slate-100 px-4 py-4 text-left font-medium text-slate-900 transition-colors hover:bg-slate-200"
          >
            Appraisal queue
          </Link>
        </div>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <Card title="Recent Cycles" subtitle="Open and recently configured review windows">
          {cyclesQuery.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-24 w-full" />
            </div>
          ) : cycles.length ? (
            <div className="space-y-3">
              {cycles.slice(0, 4).map((cycle) => (
                <Link
                  key={cycle.id}
                  to={`/app/hr/performance/cycles/${cycle.id}`}
                  className="block rounded-2xl border border-slate-200 p-4 transition-colors hover:border-teal-200 hover:bg-teal-50/30"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium text-slate-900">{cycle.name}</p>
                      <p className="text-sm text-slate-500">{cycle.period_label}</p>
                      <p className="mt-2 text-sm text-slate-500">
                        Self review: {formatDate(cycle.self_review_deadline)} - Review:{' '}
                        {formatDate(cycle.reviewer_deadline)}
                      </p>
                    </div>
                    <PerformanceStatusBadge status={cycle.status} />
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-8 text-sm text-slate-500">
              No performance cycles found yet.
            </div>
          )}
        </Card>

        <Card title="Recent Appraisals" subtitle="Latest records requiring oversight attention">
          {dashboardQuery.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
            </div>
          ) : dashboard?.recent_appraisals?.length ? (
            <div className="space-y-3">
              {dashboard.recent_appraisals.slice(0, 5).map((appraisal) => (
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
                        {appraisal.period_label || appraisal.cycle_name || 'Cycle'} -{' '}
                        {appraisal.template_name || 'Template'}
                      </p>
                    </div>
                    <PerformanceStatusBadge status={appraisal.status} />
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-8 text-sm text-slate-500">
              No appraisal activity to highlight yet.
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
