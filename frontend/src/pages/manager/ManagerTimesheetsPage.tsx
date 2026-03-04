/**
 * Manager Timesheets Page
 */

import { useState } from 'react';
import {
  useSubmittedTimesheets,
  useApproveTimesheet,
  useRejectTimesheet,
  useBulkApproveTimesheets,
  useWeekPicker
} from '../../hooks';
import { formatDate, formatMinutes } from '../../utils/format';
import { Card, Button, Modal, Textarea, Skeleton, TimesheetStatusBadge } from '../../components/common';
import { getApiError } from '../../api/client';
import { useToast } from '../../components/common/Toast';
import type { Timesheet } from '../../types';

export function ManagerTimesheetsPage() {
  const { currentWeek, goToPreviousWeek, goToNextWeek, goToToday, isCurrentWeek, weekStartString } = useWeekPicker();
  const { data: submittedTimesheets, isLoading, refetch } = useSubmittedTimesheets(weekStartString);
  const approveTimesheet = useApproveTimesheet();
  const rejectTimesheet = useRejectTimesheet();
  const bulkApprove = useBulkApproveTimesheets();
  const toast = useToast();

  const [selectedTimesheet, setSelectedTimesheet] = useState<Timesheet | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectModal, setShowRejectModal] = useState(false);

  const handleApprove = async (id: string) => {
    try {
      await approveTimesheet.mutateAsync(id);
      toast.success('Timesheet approved');
      refetch();
    } catch (error) {
      toast.error(getApiError(error));
    }
  };

  const handleRejectClick = (timesheet: Timesheet) => {
    setSelectedTimesheet(timesheet);
    setRejectReason('');
    setShowRejectModal(true);
  };

  const handleRejectConfirm = async () => {
    if (!selectedTimesheet || !rejectReason.trim()) return;

    try {
      await rejectTimesheet.mutateAsync({ id: selectedTimesheet.id, reason: rejectReason });
      toast.success('Timesheet rejected');
      setShowRejectModal(false);
      setSelectedTimesheet(null);
      setRejectReason('');
      refetch();
    } catch (error) {
      toast.error(getApiError(error));
    }
  };

  const handleBulkApprove = async () => {
    try {
      const result = await bulkApprove.mutateAsync(weekStartString);
      toast.success(`Approved ${result.approved_count} timesheets`);
      refetch();
    } catch (error) {
      toast.error(getApiError(error));
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <div className="space-y-3">
          <div className="text-center">
            <h2 className="text-lg font-semibold">Submitted Timesheets</h2>
            <p className="mt-1 text-sm text-gray-500">Week of {formatDate(currentWeek)}</p>
            {!isCurrentWeek ? (
              <button onClick={goToToday} className="mt-1 text-sm text-primary-600 hover:underline">
                Go to current week
              </button>
            ) : null}
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={goToPreviousWeek} className="w-full sm:w-auto">
              Previous
            </Button>
            <Button variant="ghost" onClick={goToNextWeek} disabled={isCurrentWeek} className="w-full sm:w-auto">
              Next
            </Button>
          </div>
        </div>

        <div className="mt-4">
          <Button
            onClick={handleBulkApprove}
            disabled={!submittedTimesheets?.length || bulkApprove.isPending}
            variant="success"
            className="w-full"
          >
            {bulkApprove.isPending ? 'Approving...' : 'Bulk Approve Clean'}
          </Button>
        </div>
      </Card>

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : submittedTimesheets && submittedTimesheets.length > 0 ? (
        <div className="space-y-3">
          {submittedTimesheets.map((timesheet) => (
            <Card key={timesheet.id}>
              <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h3 className="font-semibold">{timesheet.employee_name || 'Employee'}</h3>
                  <p className="text-sm text-gray-500">Week of {formatDate(timesheet.week_start)}</p>
                </div>
                <TimesheetStatusBadge status={timesheet.status} />
              </div>

              <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-gray-500">Attendance</p>
                  <p className="font-medium">{formatMinutes(timesheet.total_attendance_minutes || 0)}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Extra</p>
                  <p className={`font-medium ${(timesheet.extra_minutes || 0) >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                    {formatMinutes(Math.abs(timesheet.extra_minutes || 0))}
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                  size="sm"
                  onClick={() => handleApprove(timesheet.id)}
                  disabled={approveTimesheet.isPending}
                  variant="success"
                  className="w-full sm:w-auto"
                >
                  Approve
                </Button>
                <Button
                  size="sm"
                  onClick={() => handleRejectClick(timesheet)}
                  disabled={rejectTimesheet.isPending}
                  variant="danger"
                  className="w-full sm:w-auto"
                >
                  Reject
                </Button>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card>
          <p className="py-8 text-center text-gray-500">No submitted timesheets for this week.</p>
        </Card>
      )}

      <Modal
        isOpen={showRejectModal}
        onClose={() => setShowRejectModal(false)}
        title="Reject Timesheet"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowRejectModal(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleRejectConfirm}
              disabled={rejectTimesheet.isPending || !rejectReason.trim()}
              variant="danger"
            >
              {rejectTimesheet.isPending ? 'Rejecting...' : 'Reject'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-gray-600">
            Please provide a reason for rejecting <strong>{selectedTimesheet?.employee_name || 'this employee'}</strong>
            's timesheet.
          </p>
          <Textarea
            label="Rejection Reason"
            rows={4}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Explain why this timesheet is being rejected..."
            required
          />
        </div>
      </Modal>
    </div>
  );
}
