/**
 * Employee Dashboard Page
 */

import { Link } from 'react-router-dom';
import { useAttendanceDay, useOfflineQueue } from '../../hooks';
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

  const user = JSON.parse(localStorage.getItem('user') || '{}');

  return (
    <div className="space-y-6">
      {/* Hero Section */}
      <div className="bg-slate-900 rounded-2xl p-6 text-white">
        <h1 className="text-2xl font-bold mb-1">
          Welcome back, {user?.first_name || 'Employee'}!
        </h1>
        <p className="text-slate-400">Here's your attendance overview for today</p>

        {/* Weekly Progress Bar */}
        <div className="mt-6">
          <div className="flex items-center justify-between text-sm mb-2">
            <span className="text-slate-400">Weekly Progress</span>
            <span className="font-semibold">{Math.round(progressPercent)}%</span>
          </div>
          <div className="h-2 w-full bg-slate-700 rounded-full overflow-hidden">
            <div
              className="h-full bg-aqua-500 rounded-full transition-all duration-500"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <p className="text-xs text-slate-500 mt-2">
            {formatMinutes(weeklyMinutesWorked)} of 40h worked this week
          </p>
        </div>
      </div>

      {/* Today's Status Card */}
      <Card>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-slate-900">Today</h2>
          {data?.flags?.length ? <Badge variant="red">{data.flags.length} Flagged</Badge> : null}
        </div>

        {data ? (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <span className="text-slate-500">Worked:</span>
              <span className="font-medium text-slate-900">{formatMinutes(data.minutes_worked)}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-slate-500">Break:</span>
              <span className="font-medium text-slate-900">{formatMinutes(data.minutes_break)}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-slate-500">Status:</span>
              <span className={`font-medium ${
                data.status === 'PRESENT' ? 'text-aqua-600' :
                data.status === 'ABSENT' ? 'text-coral-500' :
                'text-slate-700'
              }`}>
                {data.status}
              </span>
            </div>
          </div>
        ) : (
          <p className="text-slate-500">No attendance summary available.</p>
        )}

        <div className="mt-6">
          <Link
            to="/app/clock"
            className="w-full py-4 rounded-xl text-center text-lg font-semibold transition-all bg-aqua-600 text-white hover:bg-aqua-700 shadow-soft block"
          >
            Open Clock
          </Link>
        </div>
      </Card>

      {/* Quick Actions */}
      <div className="grid grid-cols-2 gap-4">
        <Link to="/app/clock">
          <StatCard label="Clock" value="Clock" icon="" color="aqua" />
        </Link>
        <Link to="/app/worklog">
          <StatCard label="Work Log" value="Work" icon="" color="green" />
        </Link>
        <Link to="/app/timesheet">
          <StatCard label="Timesheet" value="Sheet" icon="" color="yellow" />
        </Link>
        <Link to="/app/leave">
          <StatCard label="Leave" value="Leave" icon="" color="orange" />
        </Link>
      </div>

      {/* Offline Queue Notice */}
      {queuedCount > 0 && (
        <Card className="bg-yellow-50 border-yellow-200">
          <div className="flex items-center gap-2">
            <span className="text-yellow-600 text-xl">!</span>
            <p className="text-yellow-700">
              You have <strong>{queuedCount} queued event{queuedCount > 1 ? 's' : ''}</strong> waiting for network.
            </p>
          </div>
        </Card>
      )}
    </div>
  );
}
