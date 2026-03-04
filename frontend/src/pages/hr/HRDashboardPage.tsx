/**
 * HR Dashboard (ADMIN-only)
 */

import { Link, useNavigate } from 'react-router-dom';
import {
  useHrAssignmentsList,
  useHrLeaveRequests,
  useHrOpenExceptions,
  useHrPeople,
  usePendingProvisioning
} from '../../hooks';
import { Card, NotAvailableBanner, StatCard, Skeleton } from '../../components/common';

export function HRDashboardPage() {
  const navigate = useNavigate();
  const people = useHrPeople();
  const leaveRequests = useHrLeaveRequests();
  const openExceptions = useHrOpenExceptions();
  const pendingProvisioning = usePendingProvisioning();
  const assignments = useHrAssignmentsList({ is_active: true });

  const peopleList =
    people.data?.available && Array.isArray(people.data.data) ? people.data.data : [];
  const leaveRequestList =
    leaveRequests.data?.available && Array.isArray(leaveRequests.data.data)
      ? leaveRequests.data.data
      : [];
  const approvalsList =
    pendingProvisioning.data?.available && Array.isArray(pendingProvisioning.data.data)
      ? pendingProvisioning.data.data
      : [];
  const assignmentsList =
    assignments.data?.available && Array.isArray(assignments.data.data)
      ? assignments.data.data
      : [];

  const hasDataShapeIssue =
    (people.data?.available === true && !Array.isArray(people.data.data)) ||
    (leaveRequests.data?.available === true && !Array.isArray(leaveRequests.data.data)) ||
    (openExceptions.data?.available === true && !Array.isArray(openExceptions.data.data)) ||
    (pendingProvisioning.data?.available === true && !Array.isArray(pendingProvisioning.data.data)) ||
    (assignments.data?.available === true && !Array.isArray(assignments.data.data));

  const staffCount =
    people.isLoading ? '...' : people.data?.available ? peopleList.length : '-';

  const pendingLeaveCount =
    leaveRequests.isLoading
      ? '...'
      : leaveRequests.data?.available
        ? leaveRequestList.filter((r) => r.status === 'PENDING').length
        : '-';

  const pendingProvisioningCount =
    pendingProvisioning.isLoading
      ? '...'
      : pendingProvisioning.data?.available
        ? approvalsList.filter((r) => r.status === 'PENDING_HR').length
        : '-';

  const activeAssignmentsCount =
    assignments.isLoading ? '...' : assignments.data?.available ? assignmentsList.length : '-';

  const showNotAvailable =
    people.data?.available === false ||
    leaveRequests.data?.available === false ||
    openExceptions.data?.available === false ||
    pendingProvisioning.data?.available === false ||
    assignments.data?.available === false ||
    hasDataShapeIssue;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold sm:text-2xl">Ops Console: HR</h1>
        <p className="text-gray-500">View-only oversight and workforce configuration (approvals are Manager-only).</p>
      </div>

      {showNotAvailable ? (
        <NotAvailableBanner description="Some HR endpoints are unavailable or returned unexpected data. You can still navigate the Ops Console UI, but some data/actions are disabled." />
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <StatCard label="Staff Count" value={staffCount} color="blue" onClick={() => navigate('/app/hr/people')} />
        <StatCard label="Active Assignments" value={activeAssignmentsCount} color="green" onClick={() => navigate('/app/hr/work/assignments')} />
        <StatCard label="Leave Requests (Pending)" value={pendingLeaveCount} color="yellow" onClick={() => navigate('/app/hr/leave/requests')} />
        <StatCard label="Pending Provisioning" value={pendingProvisioningCount} color="blue" onClick={() => navigate('/app/hr/approvals')} />
      </div>

      <Card title="Shortcuts" subtitle="Jump to common HR screens">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Link to="/app/hr/people">
            <button className="w-full rounded-lg bg-gray-50 py-3 font-medium text-gray-800 transition-colors hover:bg-gray-100">
              People
            </button>
          </Link>
          <Link to="/app/hr/weekly-report">
            <button className="w-full rounded-lg bg-blue-50 py-3 font-medium text-blue-800 transition-colors hover:bg-blue-100">
              Weekly Report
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
          <Link to="/app/hr/approvals">
            <button className="w-full rounded-lg bg-blue-50 py-3 font-medium text-blue-800 transition-colors hover:bg-blue-100">
              User Provisioning
            </button>
          </Link>
        </div>
      </Card>

      <Card title="What's Next" subtitle="Endpoints needed to fully unlock HR">
        <div className="space-y-2 text-sm text-gray-600">
          <p>- Staff directory endpoint for cross-org search + edits</p>
          <p>- Active assignments summary + assignment creation wizard endpoints</p>
          <p>- HR settings and reports endpoints</p>
        </div>
        {(people.isLoading || leaveRequests.isLoading || openExceptions.isLoading || pendingProvisioning.isLoading || assignments.isLoading) && (
          <div className="mt-4">
            <Skeleton className="h-3 w-2/3" />
          </div>
        )}
      </Card>
    </div>
  );
}
