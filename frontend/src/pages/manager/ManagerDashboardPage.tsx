/**
 * Manager Dashboard Page
 */

import { Link } from 'react-router-dom';
import { useExceptions } from '../../hooks';
import { Card, StatCard, Skeleton } from '../../components/common';

export function ManagerDashboardPage() {
  const { data: exceptions, isLoading: exceptionsLoading } = useExceptions('OPEN');

  const pendingTimesheets = 0; // Would come from a dedicated API
  const pendingLeave = 0; // Would come from leave requests API
  const openExceptions = exceptions?.length || 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Manager Dashboard</h1>
        <p className="text-gray-500">Review and approve your team's submissions</p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 gap-4">
        <Link to="/app/manager/timesheets">
          <StatCard
            label="Pending Timesheets"
            value={pendingTimesheets}
            icon="📊"
            color="blue"
          />
        </Link>
        <Link to="/app/manager/leave">
          <StatCard
            label="Pending Leave"
            value={pendingLeave}
            icon="🏖"
            color="yellow"
          />
        </Link>
        <Link to="/app/manager/exceptions">
          <StatCard
            label="Open Exceptions"
            value={openExceptions}
            icon="⚠"
            color={openExceptions > 0 ? 'red' : 'green'}
          />
        </Link>
        <Link to="/app/manager/team">
          <StatCard
            label="Team Status"
            value="👥"
            icon=""
            color="green"
          />
        </Link>
      </div>

      {/* Quick Actions */}
      <Card title="Quick Actions">
        <div className="grid grid-cols-2 gap-3">
          <Link to="/app/manager/timesheets">
            <button className="w-full py-3 bg-primary-50 text-primary-700 rounded-lg font-medium hover:bg-primary-100 transition-colors">
              Review Timesheets
            </button>
          </Link>
          <Link to="/app/manager/leave">
            <button className="w-full py-3 bg-yellow-50 text-yellow-700 rounded-lg font-medium hover:bg-yellow-100 transition-colors">
              Review Leave
            </button>
          </Link>
          <Link to="/app/manager/exceptions">
            <button className="w-full py-3 bg-red-50 text-red-700 rounded-lg font-medium hover:bg-red-100 transition-colors">
              Handle Exceptions
            </button>
          </Link>
          <Link to="/app/manager/team">
            <button className="w-full py-3 bg-green-50 text-green-700 rounded-lg font-medium hover:bg-green-100 transition-colors">
              View Team
            </button>
          </Link>
        </div>
      </Card>

      {/* Recent Activity */}
      <Card title="Recent Activity">
        {exceptionsLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : exceptions && exceptions.length > 0 ? (
          <div className="space-y-2">
            {exceptions.slice(0, 5).map((exc) => (
              <div key={exc.id} className="flex items-center justify-between py-2 border-b border-gray-100 last:border-0">
                <div>
                  <p className="font-medium">{exc.employee_name}</p>
                  <p className="text-sm text-gray-500">{exc.code}</p>
                </div>
                <span className="text-xs text-gray-400">{new Date(exc.created_at).toLocaleDateString()}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-gray-500 text-center py-4">No recent activity</p>
        )}
      </Card>
    </div>
  );
}
