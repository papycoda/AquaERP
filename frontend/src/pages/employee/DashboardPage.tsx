/**
 * Employee Dashboard Page
 */

import { Link } from 'react-router-dom';
import { useAttendanceDay, useOfflineQueue } from '../../hooks';
import { getUser } from '../../utils/auth';
import { toApiDate, formatMinutes } from '../../utils/format';
import { Card, Skeleton, Badge, StatCardSkeleton } from '../../components/common';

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
  const actionTiles = [
    {
      to: '/app/clock',
      label: 'Clock In/Out',
      tone: 'border-aqua-200 bg-aqua-50 text-aqua-700',
      icon: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
    },
    {
      to: '/app/worklog',
      label: 'Work Log',
      tone: 'border-blue-200 bg-blue-50 text-blue-700',
      icon: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
    },
    {
      to: '/app/timesheet',
      label: 'Timesheet',
      tone: 'border-yellow-200 bg-yellow-50 text-yellow-700',
      icon: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
    },
    {
      to: '/app/leave',
      label: 'Leave',
      tone: 'border-orange-200 bg-orange-50 text-orange-700',
      icon: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
    }
  ];

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Welcome Hero Card */}
      <div className="rounded-2xl bg-gradient-to-r from-slate-800 to-slate-900 p-4 text-white shadow-xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="mb-1 text-xs font-medium text-slate-400 sm:text-sm">Good day,</p>
            <h1 className="mb-1 text-xl font-bold sm:text-2xl">
              {firstName}
            </h1>
            <p className="text-xs text-slate-400 sm:text-sm">Welcome to your workspace</p>
          </div>
          <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-aqua-400 to-aqua-600 sm:h-12 sm:w-12">
            <svg className="h-5 w-5 text-white sm:h-6 sm:w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
          </div>
        </div>

        {/* Weekly Progress Bar */}
        <div className="mt-4 border-t border-white/10 pt-4 sm:mt-6 sm:pt-6">
          <div className="mb-2 flex items-center justify-between text-xs sm:text-sm">
            <span className="text-slate-400">Weekly Goal</span>
            <span className="font-semibold text-aqua-400">{Math.round(progressPercent)}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-700">
            <div
              className="h-full bg-gradient-to-r from-aqua-500 to-aqua-400 rounded-full transition-all duration-500"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <div className="mt-2 flex flex-col gap-1 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
            <p>
              {formatMinutes(weeklyMinutesWorked)} of 40h worked
            </p>
            <p>
              {Math.round((weeklyTarget - weeklyMinutesWorked) / 60)}h remaining
            </p>
          </div>
        </div>
      </div>

      {/* Action Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
        {actionTiles.map((tile) => (
          <Link
            key={tile.to}
            to={tile.to}
            className={`group aspect-square rounded-2xl border p-3 sm:p-4 transition-all hover:shadow-soft ${tile.tone}`}
          >
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-white/70 sm:h-11 sm:w-11">
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  {tile.icon}
                </svg>
              </div>
              <span className="flex min-h-[2rem] items-center justify-center text-xs font-semibold leading-tight sm:text-sm">
                {tile.label}
              </span>
            </div>
          </Link>
        ))}
      </div>

      {/* Today's Status */}
      <Card title="Today's Status">
        {data ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3">
              <span className="text-sm text-slate-600">Worked</span>
              <span className="font-semibold text-slate-900">{formatMinutes(data.minutes_worked)}</span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3">
              <span className="text-sm text-slate-600">Break</span>
              <span className="font-semibold text-slate-900">{formatMinutes(data.minutes_break)}</span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3">
              <span className="text-sm text-slate-600">Status</span>
              <span className={`font-semibold ${
                data.status === 'PRESENT' ? 'text-aqua-600' :
                data.status === 'ABSENT' ? 'text-coral-500' :
                'text-slate-700'
              }`}>
                {data.status}
              </span>
            </div>
            {data?.flags?.length > 0 && (
              <div className="flex items-center justify-between rounded-lg bg-coral-50 p-3">
                <span className="text-sm text-coral-600">Flags</span>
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
