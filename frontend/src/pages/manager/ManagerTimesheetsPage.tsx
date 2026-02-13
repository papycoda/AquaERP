/**
 * Manager Timesheets Page
 */

import { useState } from 'react';
import { useLeaveRequests, useApproveTimesheet, useRejectTimesheet, useBulkApproveTimesheets, useWeekPicker } from '../../hooks';
import { formatDate, formatMinutes, toApiDate } from '../../utils/format';
import { Card, Button, Modal, Textarea, Skeleton, TimesheetStatusBadge } from '../../components/common';
import { getApiError } from '../../api/client';
import { useToast } from '../../components/common/Toast';

// This is a simplified implementation - in production, use a dedicated timesheets endpoint
export function ManagerTimesheetsPage() {
  const { currentWeek, goToPreviousWeek, goToNextWeek, goToToday, isCurrentWeek, weekStartString } = useWeekPicker();
  const { data: requests, isLoading } = useLeaveRequests();
  const approveTimesheet = useApproveTimesheet();
  const rejectTimesheet = useRejectTimesheet();
  const bulkApprove = useBulkApproveTimesheets();
  const toast = useToast();

  const [selectedTimesheet, setSelectedTimesheet] = useState<any>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectModal, setShowRejectModal] = useState(false);

  // Filter for timesheets (this is a simplified version using leave requests as placeholder)
  // In production, you'd have a dedicated endpoint for submitted timesheets
  const submittedTimesheets = requests?.filter((r: any) => r.status === 'SUBMITTED') || [];

  const handleApprove = async (id: string) => {
    try {
      await approveTimesheet.mutateAsync(id);
      toast.success('Timesheet approved');
    } catch (error: any) {
      toast.error(getApiError(error));
    }
  };

  const handleRejectClick = (timesheet: any) => {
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
    } catch (error: any) {
      toast.error(getApiError(error));
    }
  };

  const handleBulkApprove = async () => {
    try {
      const result: any = await bulkApprove.mutateAsync(weekStartString);
      toast.success(`Approved ${result.approved_count} timesheets`);
    } catch (error: any) {
      toast.error(getApiError(error));
    }
  };

  return (
    <div className="space-y-6">
      {/* Header with Bulk Action */}
      <Card>
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold">Submitted Timesheets</h2>
            <p className="text-sm text-gray-500 mt-1">
              Week of {formatDate(currentWeek)}
            </p>
          </div>
          <Button
            onClick={handleBulkApprove}
            disabled={submittedTimesheets.length === 0 || bulkApprove.isPending}
            variant="success"
          >
            {bulkApprove.isPending ? 'Approving...' : 'Bulk Approve Clean'}
          </Button>
        </div>
      </Card>

      {/* Timesheets List */}
      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : submittedTimesheets.length > 0 ? (
        <div className="space-y-3">
          {submittedTimesheets.map((timesheet: any) => (
            <Card key={timesheet.id}>
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h3 className="font-semibold">{timesheet.employee_name}</h3>
                  <p className="text-sm text-gray-500">Week of {formatDate(timesheet.start_date)}</p>
                </div>
                <TimesheetStatusBadge status={timesheet.status} />
              </div>

              <div className="grid grid-cols-3 gap-4 mb-4">
                <div>
                  <p className="text-xs text-gray-500">Attendance</p>
                  <p className="font-medium">{formatMinutes(timesheet.total_attendance_minutes || 0)}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Worklog</p>
                  <p className="font-medium">{formatMinutes(timesheet.total_worklog_minutes || 0)}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Extra</p>
                  <p className={`font-medium ${(timesheet.extra_minutes || 0) >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                    {formatMinutes(Math.abs(timesheet.extra_minutes || 0))}
                  </p>
                </div>
              </div>

              <div className="flex gap-2">
                <Button
                  size="sm"
                  onClick={() => handleApprove(timesheet.id)}
                  disabled={approveTimesheet.isPending}
                  variant="success"
                >
                  Approve
                </Button>
                <Button
                  size="sm"
                  onClick={() => handleRejectClick(timesheet)}
                  disabled={rejectTimesheet.isPending}
                  variant="danger"
                >
                  Reject
                </Button>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card>
          <p className="text-gray-500 text-center py-8">No submitted timesheets for this week.</p>
        </Card>
      )}

      {/* Reject Modal */}
      <Modal
        isOpen={showRejectModal}
        onClose={() => setShowRejectModal(false)}
        title="Reject Timesheet"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowRejectModal(false)}>Cancel</Button>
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
            Please provide a reason for rejecting <strong>{selectedTimesheet?.employee_name}</strong>'s timesheet.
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
