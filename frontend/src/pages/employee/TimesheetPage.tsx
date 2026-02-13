/**
 * Timesheet Page - Current Week Timesheet
 */

import { useCurrentTimesheet, useSubmitTimesheet, useWeekPicker } from '../../hooks';
import { formatDate, formatMinutes, toApiDate } from '../../utils/format';
import { Card, Button, Skeleton, TimesheetStatusBadge } from '../../components/common';
import type { TimesheetStatus } from '../../types';

export function TimesheetPage() {
  const { currentWeek } = useWeekPicker();
  const { data: timesheet, isLoading, error, refetch } = useCurrentTimesheet();
  const submitTimesheet = useSubmitTimesheet();

  const handleResubmit = async () => {
    await submitTimesheet.mutateAsync(timesheet!.id);
    refetch();
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  if (error) {
    return (
      <Card className="bg-red-50 border-red-200">
        <p className="text-red-700">Failed to load timesheet. Please try again.</p>
      </Card>
    );
  }

  if (!timesheet) {
    return (
      <Card>
        <p className="text-center text-gray-500 py-8">No timesheet available for this week.</p>
      </Card>
    );
  }

  const status = timesheet.status as TimesheetStatus;
  const canSubmit = status === 'DRAFT' || status === 'REJECTED';
  const canEdit = status === 'DRAFT' || status === 'REJECTED';

  return (
    <div className="space-y-6">
      {/* Header */}
      <Card>
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold">Timesheet</h2>
            <p className="text-sm text-gray-500 mt-1">
              {formatDate(timesheet.week_start)} - {formatDate(timesheet.week_end)}
            </p>
          </div>
          <TimesheetStatusBadge status={status} />
        </div>

        {/* Action Buttons */}
        <div className="mt-4 flex gap-3">
          {canSubmit && (
            <Button
              onClick={handleResubmit}
              disabled={submitTimesheet.isPending}
              className="flex-1"
            >
              {submitTimesheet.isPending ? 'Submitting...' : status === 'REJECTED' ? 'Resubmit' : 'Submit for Approval'}
            </Button>
          )}
          {status === 'SUBMITTED' && (
            <div className="flex-1 text-center py-2 bg-blue-50 text-blue-700 rounded-lg">
              Awaiting Manager Approval
            </div>
          )}
          {status === 'APPROVED' && (
            <div className="flex-1 text-center py-2 bg-green-50 text-green-700 rounded-lg">
              Approved
            </div>
          )}
        </div>

        {/* Rejection Reason */}
        {status === 'REJECTED' && timesheet.rejection_reason && (
          <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg">
            <p className="text-sm font-medium text-red-800">Rejection Reason:</p>
            <p className="text-sm text-red-700 mt-1">{timesheet.rejection_reason}</p>
          </div>
        )}
      </Card>

      {/* Totals */}
      <div className="grid grid-cols-2 gap-4">
        <Card>
          <p className="text-sm text-gray-500">Total Attendance</p>
          <p className="text-2xl font-bold text-gray-900">{formatMinutes(timesheet.total_attendance_minutes)}</p>
        </Card>
        <Card>
          <p className="text-sm text-gray-500">Total Worklog</p>
          <p className="text-2xl font-bold text-gray-900">{formatMinutes(timesheet.total_worklog_minutes)}</p>
        </Card>
        <Card>
          <p className="text-sm text-gray-500">Expected Hours</p>
          <p className="text-2xl font-bold text-gray-900">{formatMinutes(timesheet.expected_minutes)}</p>
        </Card>
        <Card>
          <p className="text-sm text-gray-500">
            {timesheet.extra_minutes >= 0 ? 'Extra Minutes' : 'Missing Minutes'}
          </p>
          <p className={`text-2xl font-bold ${timesheet.extra_minutes >= 0 ? 'text-green-600' : 'text-red-600'}`}>
            {formatMinutes(Math.abs(timesheet.extra_minutes))}
          </p>
        </Card>
      </div>

      {/* Instructions */}
      <Card className={canEdit ? 'bg-blue-50 border-blue-200' : 'bg-gray-50 border-gray-200'}>
        <h3 className="font-semibold mb-2">
          {status === 'DRAFT' ? 'Draft Status' : status === 'REJECTED' ? 'Rejected - Updates Allowed' : status === 'SUBMITTED' ? 'Submitted' : 'Approved'}
        </h3>
        <ul className="text-sm space-y-1 text-gray-600">
          {status === 'DRAFT' && (
            <>
              <li>• Add work log entries via the Work Log page</li>
              <li>• Ensure worklog minutes match attendance minutes</li>
              <li>• Submit when ready for manager review</li>
            </>
          )}
          {status === 'REJECTED' && (
            <>
              <li>• Your timesheet was rejected. Review the reason above.</li>
              <li>• Update your work log entries as needed</li>
              <li>• Resubmit when corrections are complete</li>
            </>
          )}
          {status === 'SUBMITTED' && (
            <li>• Your timesheet is under review. You'll be notified when it's approved or rejected.</li>
          )}
          {status === 'APPROVED' && (
            <li>• This timesheet has been approved and is now read-only.</li>
          )}
        </ul>
      </Card>
    </div>
  );
}
