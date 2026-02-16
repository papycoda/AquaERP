/**
 * Employee Dashboard Page
 */

import { Link } from 'react-router-dom';
import { useAttendanceDay, useOfflineQueue } from '../../hooks';
import { getUser } from '../../utils/auth';
import { toApiDate, formatMinutes } from '../../utils/format';
import { Card, StatCard, Skeleton, Badge, StatCardSkeleton } from '../../components/common';

export function DashboardPage() {
  const today = toApiDate(new Date());
  const { data, isLoading, error } = useAttendanceDay(today);
  const { queuedCount } = useOfflineQueue();

  // Calculate weekly progress (mock calculation - in real app, this would come from API)
  const weeklyMinutesWorked = data?.minutes_worked || 0;
  const weeklyTarget = 40 * 60; // 40 hours in minutes
  const progressPercent = Math.min((weeklyMinutesWorked / weeklyTarget) * 100, 100);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-32 w-full" />
        <div className="grid grid-cols-2 gap-4">
          <StatCardSkeleton />
          <StatCardSkeleton />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <Card className="bg-coral-50 border-coral-200">
        <p className="text-coral-700">Failed to load today's attendance. Please try again.</p>
      </Card>
    );
  }

  const user = getUser();
  const firstName = user?.first_name?.trim() || 'Employee';

  return (
    <div className="space-y-6">
      {/* Welcome Hero Card */}
      <div className="bg-gradient-to-r from-slate-800 to-slate-900 rounded-2xl p-6 text-white shadow-xl">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-slate-400 text-sm font-medium mb-1">Good day,</p>
            <h1 className="text-2xl font-bold mb-1">
              {firstName}
            </h1>
            <p className="text-slate-400 text-sm">Welcome to your workspace</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-aqua-400 to-aqua-600 flex items-center justify-center">
            <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
          </div>
        </div>

        {/* Weekly Progress Bar */}
        <div className="mt-6 pt-6 border-t border-white/10">
          <div className="flex items-center justify-between text-sm mb-2">
            <span className="text-slate-400">Weekly Goal</span>
            <span className="font-semibold text-aqua-400">{Math.round(progressPercent)}%</span>
          </div>
          <div className="h-2 w-full bg-slate-700 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-aqua-500 to-aqua-400 rounded-full transition-all duration-500"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <div className="flex items-center justify-between mt-2">
            <p className="text-xs text-slate-500">
              {formatMinutes(weeklyMinutesWorked)} of 40h worked
            </p>
            <p className="text-xs text-slate-500">
              {Math.round((weeklyTarget - weeklyMinutesWorked) / 60)}h remaining
            </p>
          </div>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Link to="/app/clock">
          <StatCard label="Clock In/Out" value="" color="aqua" />
        </Link>
        <Link to="/app/worklog">
          <StatCard label="Work Log" value="" color="blue" />
        </Link>
        <Link to="/app/timesheet">
          <StatCard label="Timesheet" value="" color="yellow" />
        </Link>
        <Link to="/app/leave">
          <StatCard label="Leave" value="" color="orange" />
        </Link>
      </div>

      {/* Today's Status */}
      <Card title="Today's Status">
        {data ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
              <span className="text-slate-600 text-sm">Worked</span>
              <span className="font-semibold text-slate-900">{formatMinutes(data.minutes_worked)}</span>
            </div>
            <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
              <span className="text-slate-600 text-sm">Break</span>
              <span className="font-semibold text-slate-900">{formatMinutes(data.minutes_break)}</span>
            </div>
            <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
              <span className="text-slate-600 text-sm">Status</span>
              <span className={`font-semibold ${
                data.status === 'PRESENT' ? 'text-aqua-600' :
                data.status === 'ABSENT' ? 'text-coral-500' :
                'text-slate-700'
              }`}>
                {data.status}
              </span>
            </div>
            {data?.flags?.length > 0 && (
              <div className="flex items-center justify-between p-3 bg-coral-50 rounded-lg">
                <span className="text-coral-600 text-sm">Flags</span>
                <Badge variant="red">{data.flags.length}</Badge>
              </div>
            )}
          </div>
        ) : (
          <p className="text-slate-500 text-center py-4">No attendance summary available.</p>
        )}
      </Card>

      {/* Offline Queue Notice */}
      {queuedCount > 0 && (
        <Card className="bg-yellow-50 border-yellow-200">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-yellow-200 flex items-center justify-center flex-shrink-0">
              <svg className="w-5 h-5 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <div className="flex-1">
              <p className="text-yellow-800 font-medium">Pending Sync</p>
              <p className="text-yellow-700 text-sm">
                You have <strong>{queuedCount} queued event{queuedCount > 1 ? 's' : ''}</strong> waiting for network.
              </p>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
