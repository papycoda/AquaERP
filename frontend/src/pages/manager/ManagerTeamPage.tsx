/**
 * Manager Team Page - Team Status Overview
 */

import { useMemo, useState } from 'react';
import { getApiError } from '../../api/client';
import { useManagerTeamStatus } from '../../hooks';
import { formatMinutes, formatTime, toApiDate } from '../../utils/format';
import { Badge, Button, Card, Input, Skeleton } from '../../components/common';
import type { TeamMemberCurrentStatus } from '../../types';

const statusMeta: Record<TeamMemberCurrentStatus, { label: string; variant: 'aqua' | 'red' | 'yellow' }> = {
  PRESENT: { label: 'Present', variant: 'aqua' },
  ABSENT: { label: 'Absent', variant: 'red' },
  ON_LEAVE: { label: 'On Leave', variant: 'yellow' }
};

function formatClockTime(value?: string | null): string {
  if (!value) return '--';
  return formatTime(value);
}

function formatApiDateLabel(dateValue: string): string {
  const [year, month, day] = dateValue.split('-').map(Number);
  if (!year || !month || !day) return dateValue;
  return new Date(year, month - 1, day).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}

export function ManagerTeamPage() {
  const today = toApiDate(new Date());
  const [date, setDate] = useState(today);
  const teamStatus = useManagerTeamStatus(date);

  const members = useMemo(
    () => [...(teamStatus.data?.team_members || [])].sort((a, b) => a.name.localeCompare(b.name)),
    [teamStatus.data]
  );

  const summary = teamStatus.data?.summary;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-xl font-bold sm:text-2xl">Team Status</h1>
          <p className="text-gray-500">Real-time overview of your direct reports</p>
        </div>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => teamStatus.refetch()}
          isLoading={teamStatus.isFetching}
          className="w-full sm:w-auto"
        >
          Refresh
        </Button>
      </div>

      <Card title="Date Filter">
        <div className="flex flex-col gap-3 md:flex-row md:items-end">
          <div className="w-full md:max-w-xs">
            <Input
              label="View Date"
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value || today)}
            />
          </div>
          <Button size="sm" variant="ghost" onClick={() => setDate(today)} disabled={date === today} className="w-full md:w-auto">
            Today
          </Button>
        </div>
      </Card>

      {teamStatus.isLoading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-5">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
          </div>
          <Skeleton className="h-56 w-full" />
        </div>
      ) : teamStatus.isError ? (
        <Card title="Team Status">
          <div className="space-y-3">
            <p className="text-sm text-red-600">{getApiError(teamStatus.error)}</p>
            <Button size="sm" onClick={() => teamStatus.refetch()}>
              Try Again
            </Button>
          </div>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-5">
            <div className="rounded-lg border border-gray-100 bg-white p-4">
              <p className="text-xs text-gray-500">Team Members</p>
              <p className="text-xl font-semibold text-gray-900">{summary?.total_team_members ?? 0}</p>
            </div>
            <div className="rounded-lg border border-green-100 bg-green-50 p-4">
              <p className="text-xs text-gray-500">Present</p>
              <p className="text-xl font-semibold text-green-700">{summary?.present_today ?? 0}</p>
            </div>
            <div className="rounded-lg border border-red-100 bg-red-50 p-4">
              <p className="text-xs text-gray-500">Absent</p>
              <p className="text-xl font-semibold text-red-700">{summary?.absent_today ?? 0}</p>
            </div>
            <div className="rounded-lg border border-yellow-100 bg-yellow-50 p-4">
              <p className="text-xs text-gray-500">On Leave</p>
              <p className="text-xl font-semibold text-yellow-700">{summary?.on_leave ?? 0}</p>
            </div>
            <div className="rounded-lg border border-blue-100 bg-blue-50 p-4">
              <p className="text-xs text-gray-500">Timesheets Pending</p>
              <p className="text-xl font-semibold text-blue-700">{summary?.unsubmitted_timesheets ?? 0}</p>
            </div>
          </div>

          <Card
            title={`Direct Reports (${members.length})`}
            subtitle={`Status for ${formatApiDateLabel(teamStatus.data?.date || date)}`}
          >
            {members.length === 0 ? (
              <p className="py-8 text-center text-gray-500">No direct reports found for this date.</p>
            ) : (
              <div className="space-y-3">
                {members.map((member) => (
                  <div key={member.id} className="rounded-lg border border-gray-100 bg-white p-4">
                    <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                      <div>
                        <h3 className="font-semibold text-gray-900">{member.name || 'Employee'}</h3>
                        <p className="text-sm text-gray-500">
                          <span className="block sm:inline">Clock In: {formatClockTime(member.clocked_in_at)}</span>
                          <span className="hidden sm:inline"> | </span>
                          <span className="block sm:inline">Clock Out: {formatClockTime(member.clocked_out_at)}</span>
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={statusMeta[member.status].variant}>{statusMeta[member.status].label}</Badge>
                        {member.on_break ? <Badge variant="orange">On Break</Badge> : null}
                        {member.has_unsubmitted_timesheet ? <Badge variant="blue">Timesheet Pending</Badge> : null}
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2 md:grid-cols-3">
                      <div className="rounded-md bg-gray-50 p-2">
                        <p className="text-xs text-gray-500">Worked</p>
                        <p className="font-medium text-gray-900">{formatMinutes(member.minutes_worked)}</p>
                      </div>
                      <div className="rounded-md bg-gray-50 p-2">
                        <p className="text-xs text-gray-500">Pending Leave Requests</p>
                        <p className="font-medium text-gray-900">{member.pending_leave_requests}</p>
                      </div>
                      <div className="rounded-md bg-gray-50 p-2">
                        <p className="text-xs text-gray-500">Timesheet Status</p>
                        <p className="font-medium text-gray-900">
                          {member.has_unsubmitted_timesheet ? 'Unsubmitted' : 'Up to date'}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
