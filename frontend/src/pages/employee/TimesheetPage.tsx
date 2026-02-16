/**
 * Timesheet Page - Current Week Timesheet
 */

import { useState } from 'react';
import { useCurrentTimesheet, useSubmitTimesheet } from '../../hooks';
import { formatDate, formatMinutes } from '../../utils/format';
import { Card, Button, Skeleton, TimesheetStatusBadge, Modal } from '../../components/common';
import type { TimesheetStatus } from '../../types';

export function TimesheetPage() {
  const { data: timesheet, isLoading, error, refetch } = useCurrentTimesheet();
  const submitTimesheet = useSubmitTimesheet();

  const [showConfirmModal, setShowConfirmModal] = useState(false);

  const handleSubmitClick = () => {
    setShowConfirmModal(true);
  };

  const handleConfirmSubmit = async () => {
    if (!timesheet) return;
    await submitTimesheet.mutateAsync(timesheet.id);
    setShowConfirmModal(false);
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
      <Card className="border-red-200 bg-red-50">
        <p className="text-red-700">Failed to load timesheet. Please try again.</p>
      </Card>
    );
  }

  if (!timesheet) {
    return (
      <Card>
        <p className="py-8 text-center text-gray-500">No timesheet available for this week.</p>
      </Card>
    );
  }

  const status = timesheet.status as TimesheetStatus;
  const canSubmit = status === 'DRAFT' || status === 'REJECTED';
  const canEdit = status === 'DRAFT' || status === 'REJECTED';

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold">Timesheet</h2>
            <p className="mt-1 text-sm text-gray-500">
              {timesheet.week_start ? formatDate(timesheet.week_start) : ''} -{' '}
              {timesheet.week_end ? formatDate(timesheet.week_end) : ''}
            </p>
          </div>
          <TimesheetStatusBadge status={status} />
        </div>

        <div className="mt-4 flex gap-3">
          {canSubmit ? (
            <Button onClick={handleSubmitClick} disabled={submitTimesheet.isPending} className="flex-1">
              {submitTimesheet.isPending ? 'Submitting...' : status === 'REJECTED' ? 'Resubmit' : 'Submit for Approval'}
            </Button>
          ) : null}

          {status === 'SUBMITTED' ? (
            <div className="flex-1 rounded-lg bg-blue-50 py-2 text-center text-blue-700">Awaiting Manager Approval</div>
          ) : null}

          {status === 'APPROVED' ? (
            <div className="flex-1 rounded-lg bg-green-50 py-2 text-center text-green-700">Approved</div>
          ) : null}
        </div>

        {status === 'REJECTED' && timesheet.rejection_reason ? (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3">
            <p className="text-sm font-medium text-red-800">Rejection Reason:</p>
            <p className="mt-1 text-sm text-red-700">{timesheet.rejection_reason}</p>
          </div>
        ) : null}
      </Card>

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
          <p className="text-sm text-gray-500">{timesheet.extra_minutes >= 0 ? 'Extra Minutes' : 'Missing Minutes'}</p>
          <p className={`text-2xl font-bold ${timesheet.extra_minutes >= 0 ? 'text-green-600' : 'text-red-600'}`}>
            {formatMinutes(Math.abs(timesheet.extra_minutes))}
          </p>
        </Card>
      </div>

      <Card className={canEdit ? 'border-blue-200 bg-blue-50' : 'border-gray-200 bg-gray-50'}>
        <h3 className="mb-2 font-semibold">
          {status === 'DRAFT'
            ? 'Draft Status'
            : status === 'REJECTED'
              ? 'Rejected - Updates Allowed'
              : status === 'SUBMITTED'
                ? 'Submitted'
                : 'Approved'}
        </h3>
        <ul className="space-y-1 text-sm text-gray-600">
          {status === 'DRAFT' ? (
            <>
              <li>- Add work log entries via the Work Log page</li>
              <li>- Ensure worklog minutes match attendance minutes</li>
              <li>- Submit when ready for manager review</li>
            </>
          ) : null}
          {status === 'REJECTED' ? (
            <>
              <li>- Your timesheet was rejected. Review the reason above.</li>
              <li>- Update your work log entries as needed</li>
              <li>- Resubmit when corrections are complete</li>
            </>
          ) : null}
          {status === 'SUBMITTED' ? (
            <li>- Your timesheet is under review. You will be notified when it is approved or rejected.</li>
          ) : null}
          {status === 'APPROVED' ? <li>- This timesheet has been approved and is now read-only.</li> : null}
        </ul>
      </Card>

      {/* Submit Confirmation Modal */}
      <Modal
        isOpen={showConfirmModal}
        onClose={() => setShowConfirmModal(false)}
        title="Submit Timesheet"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowConfirmModal(false)}>
              Cancel
            </Button>
            <Button onClick={handleConfirmSubmit} disabled={submitTimesheet.isPending}>
              {submitTimesheet.isPending ? 'Submitting...' : 'Confirm Submit'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p>
            Are you sure you want to submit this timesheet for approval?
          </p>
          <div className="rounded-lg bg-blue-50 p-3">
            <p className="mb-1 text-sm font-medium text-blue-800">Week:</p>
            <p className="text-sm text-blue-700">
              {timesheet.week_start ? formatDate(timesheet.week_start) : ''} -{' '}
              {timesheet.week_end ? formatDate(timesheet.week_end) : ''}
            </p>
          </div>
          <p className="text-sm text-gray-600">
            Once submitted, your timesheet will be locked and sent to your manager for review. You will not be able to make changes until it is rejected.
          </p>
        </div>
      </Modal>
    </div>
  );
}
