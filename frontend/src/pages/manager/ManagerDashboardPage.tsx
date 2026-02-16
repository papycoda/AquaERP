/**
 * Manager Dashboard Page
 */

import { Link } from 'react-router-dom';
import { useExceptions, useLeaveRequests, useSubmittedTimesheets } from '../../hooks';
import { Card, StatCard, Skeleton } from '../../components/common';

export function ManagerDashboardPage() {
  const { data: exceptions, isLoading: exceptionsLoading } = useExceptions('OPEN');
  const { data: submittedTimesheets } = useSubmittedTimesheets();
  const { data: leaveRequests } = useLeaveRequests();

  const pendingTimesheets = submittedTimesheets?.length || 0;
  const pendingLeave = (leaveRequests || []).filter((requestItem) => requestItem.status === 'PENDING').length;
  const openExceptions = exceptions?.length || 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Manager Dashboard</h1>
        <p className="text-slate-500">Review and approve your team's submissions</p>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <Link to="/app/manager/timesheets">
          <StatCard label="Pending Timesheets" value={pendingTimesheets} color="aqua" />
        </Link>
        <Link to="/app/manager/leave">
          <StatCard label="Pending Leave" value={pendingLeave} color="yellow" />
        </Link>
        <Link to="/app/manager/exceptions">
          <StatCard label="Open Exceptions" value={openExceptions} color={openExceptions > 0 ? 'red' : 'green'} />
        </Link>
        <Link to="/app/manager/team">
          <StatCard label="Team Status" value="View" color="green" />
        </Link>
      </div>

      <Card title="Quick Actions">
        <div className="grid grid-cols-2 gap-3">
          <Link to="/app/manager/timesheets">
            <button className="w-full rounded-lg bg-aqua-50 py-3 font-medium text-aqua-700 transition-colors hover:bg-aqua-100">
              Review Timesheets
            </button>
          </Link>
          <Link to="/app/manager/leave">
            <button className="w-full rounded-lg bg-yellow-50 py-3 font-medium text-yellow-700 transition-colors hover:bg-yellow-100">
              Review Leave
            </button>
          </Link>
          <Link to="/app/manager/exceptions">
            <button className="w-full rounded-lg bg-coral-50 py-3 font-medium text-coral-700 transition-colors hover:bg-coral-100">
              Handle Exceptions
            </button>
          </Link>
          <Link to="/app/manager/team">
            <button className="w-full rounded-lg bg-green-50 py-3 font-medium text-green-700 transition-colors hover:bg-green-100">
              View Team
            </button>
          </Link>
        </div>
      </Card>

      <Card title="Recent Exceptions">
        {exceptionsLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : exceptions && exceptions.length > 0 ? (
          <div className="space-y-2">
            {exceptions.slice(0, 5).map((exceptionItem) => (
              <div key={exceptionItem.id} className="flex items-center justify-between border-b border-slate-100 py-3 last:border-0">
                <div>
                  <p className="font-medium text-slate-900">{exceptionItem.employee_name || 'Employee'}</p>
                  <p className="text-sm text-slate-500">{exceptionItem.code}</p>
                </div>
                <span className="text-xs text-slate-400 uppercase">{exceptionItem.severity}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="py-4 text-center text-slate-500">No recent activity</p>
        )}
      </Card>
    </div>
  );
}
