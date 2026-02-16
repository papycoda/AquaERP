/**
 * HR Dashboard (ADMIN-only)
 */

import { Link, useNavigate } from 'react-router-dom';
import { useHrLeaveRequests, useHrOpenExceptions, useHrPeople } from '../../hooks';
import { Card, NotAvailableBanner, StatCard, Skeleton } from '../../components/common';

export function HRDashboardPage() {
  const navigate = useNavigate();
  const people = useHrPeople();
  const leaveRequests = useHrLeaveRequests();
  const openExceptions = useHrOpenExceptions();

  const staffCount =
    people.isLoading ? '...' : people.data?.available ? people.data.data.length : '—';

  const pendingLeaveCount =
    leaveRequests.isLoading
      ? '...'
      : leaveRequests.data?.available
        ? leaveRequests.data.data.filter((r) => r.status === 'PENDING').length
        : '—';

  const openExceptionsCount =
    openExceptions.isLoading ? '...' : openExceptions.data?.available ? openExceptions.data.data.length : '—';

  const showNotAvailable =
    people.data?.available === false || leaveRequests.data?.available === false || openExceptions.data?.available === false;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Ops Console: HR</h1>
        <p className="text-gray-500">View-only oversight and workforce configuration (approvals are Manager-only).</p>
      </div>

      {showNotAvailable ? (
        <NotAvailableBanner description="Some HR endpoints are not available yet. You can still navigate the Ops Console UI, but some data/actions will remain disabled." />
      ) : null}

      <div className="grid grid-cols-2 gap-4">
        <StatCard label="Staff Count" value={staffCount} icon="PE" color="blue" onClick={() => navigate('/app/hr/people')} />
        <StatCard label="Active Assignments" value="—" icon="ASG" color="green" onClick={() => navigate('/app/hr/work/assignments')} />
        <StatCard label="Leave Requests (Pending)" value={pendingLeaveCount} icon="LV" color="yellow" onClick={() => navigate('/app/hr/leave/requests')} />
        <StatCard label="Open Exceptions" value={openExceptionsCount} icon="EX" color="red" onClick={() => navigate('/app/manager/exceptions')} />
      </div>

      <Card title="Shortcuts" subtitle="Jump to common HR screens">
        <div className="grid grid-cols-2 gap-3">
          <Link to="/app/hr/people">
            <button className="w-full rounded-lg bg-gray-50 py-3 font-medium text-gray-800 transition-colors hover:bg-gray-100">
              People
            </button>
          </Link>
          <Link to="/app/hr/work/assignments">
            <button className="w-full rounded-lg bg-gray-50 py-3 font-medium text-gray-800 transition-colors hover:bg-gray-100">
              Assignments
            </button>
          </Link>
          <Link to="/app/hr/holidays">
            <button className="w-full rounded-lg bg-gray-50 py-3 font-medium text-gray-800 transition-colors hover:bg-gray-100">
              Holidays
            </button>
          </Link>
          <Link to="/app/hr/leave/balances">
            <button className="w-full rounded-lg bg-gray-50 py-3 font-medium text-gray-800 transition-colors hover:bg-gray-100">
              Leave Balances
            </button>
          </Link>
        </div>
      </Card>

      <Card title="What’s Next" subtitle="Endpoints needed to fully unlock HR">
        <div className="space-y-2 text-sm text-gray-600">
          <p>- Staff directory endpoint for cross-org search + edits</p>
          <p>- Active assignments summary + assignment creation wizard endpoints</p>
          <p>- HR settings and reports endpoints</p>
        </div>
        {(people.isLoading || leaveRequests.isLoading || openExceptions.isLoading) && (
          <div className="mt-4">
            <Skeleton className="h-3 w-2/3" />
          </div>
        )}
      </Card>
    </div>
  );
}

