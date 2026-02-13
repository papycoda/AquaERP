/**
 * Employee Dashboard Page
 */

import { Link } from 'react-router-dom';
import { useAttendanceDay, useOfflineQueue } from '../../hooks';
import { toApiDate, formatDate, formatMinutes } from '../../utils/format';
import { Card, StatCard, Skeleton, Badge } from '../../components/common';

export function DashboardPage() {
  const today = toApiDate(new Date());
  const { data, isLoading, error } = useAttendanceDay(today);
  const { queuedCount } = useOfflineQueue();

  // Determine if clocked in (last event was IN or BREAK_START)
  const isClockedIn = data?.last_event_type === 'IN' || data?.last_event_type === 'BREAK_START';
  const canClockIn = !isClockedIn;
  const canClockOut = isClockedIn;
  const canStartBreak = isClockedIn && data?.last_event_type !== 'BREAK_START';
  const canEndBreak = data?.last_event_type === 'BREAK_START';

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
      <Card className="bg-red-50 border-red-200">
        <p className="text-red-700">Failed to load today's attendance. Please try again.</p>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Today's Status Card */}
      <Card>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">Today</h2>
          {data?.flags && data.flags.length > 0 && (
            <Badge variant="red">{data.flags.length} Flagged</Badge>
          )}
        </div>

        {data?.last_event_time ? (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <span className="text-gray-500">Last event:</span>
              <span className="font-medium">{data.last_event_type}</span>
              <span className="text-gray-400">at</span>
              <span className="font-medium">{data.last_event_time}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-gray-500">Worked:</span>
              <span className="font-medium">{formatMinutes(data.minutes_worked)}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-gray-500">Break:</span>
              <span className="font-medium">{formatMinutes(data.minutes_break)}</span>
            </div>
            {data.extra_minutes > 0 && (
              <div className="flex items-center gap-2 text-green-600">
                <span>Extra:</span>
                <span className="font-medium">{formatMinutes(data.extra_minutes)}</span>
              </div>
            )}
          </div>
        ) : (
          <p className="text-gray-500">No events recorded today. Clock in to get started.</p>
        )}

        {/* Primary Action Button */}
        <div className="mt-6">
          <Link
            to="/app/clock"
            className={`w-full py-4 rounded-xl text-center text-lg font-semibold transition-colors ${
              canClockIn
                ? 'bg-primary-500 text-white hover:bg-primary-600 shadow-lg'
                : 'bg-gray-100 text-gray-400 cursor-not-allowed'
            }`}
          >
            {canClockIn ? '⏰ Clock In' : '🏁 Clock Out'}
          </Link>
        </div>
      </Card>

      {/* Quick Links */}
      <div className="grid grid-cols-2 gap-4">
        <Link to="/app/clock">
          <StatCard
            label="Clock"
            value="⏰"
            icon=""
            color="blue"
          />
        </Link>
        <Link to="/app/worklog">
          <StatCard
            label="Work Log"
            value="📝"
            icon=""
            color="green"
          />
        </Link>
        <Link to="/app/timesheet">
          <StatCard
            label="Timesheet"
            value="📊"
            icon=""
            color="yellow"
          />
        </Link>
        <Link to="/app/leave">
          <StatCard
            label="Leave"
            value="🏖"
            icon=""
            color="orange"
          />
        </Link>
      </div>

      {/* Queued Events Badge */}
      {queuedCount > 0 && (
        <Card className="bg-yellow-50 border-yellow-200">
          <div className="flex items-center gap-2">
            <span className="text-yellow-600 text-xl">⚠</span>
            <p className="text-yellow-700">
              You have <strong>{queuedCount} queued event{queuedCount > 1 ? 's' : ''}</strong> waiting for network.
            </p>
          </div>
        </Card>
      )}
    </div>
  );
}
