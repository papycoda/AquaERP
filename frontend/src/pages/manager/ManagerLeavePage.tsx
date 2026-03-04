/**
 * Manager Leave Page
 */

import { useState } from 'react';
import { useManagerLeaveRequests, useApproveLeaveRequest, useRejectLeaveRequest } from '../../hooks';
import { formatDate, formatFullDate, getRelativeTime } from '../../utils/format';
import { Card, Button, Modal, Textarea, Skeleton, LeaveRequestStatusBadge } from '../../components/common';
import { getApiError } from '../../api/client';
import { useToast } from '../../components/common/Toast';
import type { LeaveRequest, LeaveRequestStatus } from '../../types';

export function ManagerLeavePage() {
  const { data: requests, isLoading, refetch } = useManagerLeaveRequests();
  const approveRequest = useApproveLeaveRequest();
  const rejectRequest = useRejectLeaveRequest();
  const toast = useToast();

  const [selectedRequest, setSelectedRequest] = useState<LeaveRequest | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectModal, setShowRejectModal] = useState(false);

  const pendingRequests = (requests || []).filter((requestItem) => requestItem.status === 'PENDING');
  const pastRequests = (requests || []).filter((requestItem) => requestItem.status !== 'PENDING');

  const handleApprove = async (id: string) => {
    try {
      await approveRequest.mutateAsync(id);
      toast.success('Leave request approved');
      refetch();
    } catch (error) {
      toast.error(getApiError(error));
    }
  };

  const handleRejectClick = (requestItem: LeaveRequest) => {
    setSelectedRequest(requestItem);
    setRejectReason('');
    setShowRejectModal(true);
  };

  const handleRejectConfirm = async () => {
    if (!selectedRequest || !rejectReason.trim()) return;

    try {
      await rejectRequest.mutateAsync({ id: selectedRequest.id, reason: rejectReason });
      toast.success('Leave request rejected');
      setShowRejectModal(false);
      setSelectedRequest(null);
      setRejectReason('');
      refetch();
    } catch (error) {
      toast.error(getApiError(error));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold sm:text-2xl">Leave Requests</h1>
        <p className="text-gray-500">Review and approve or reject leave requests</p>
      </div>

      <Card
        title={`Pending Requests (${pendingRequests.length})`}
        className={pendingRequests.length > 0 ? 'border-yellow-200 bg-yellow-50' : ''}
      >
        {isLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : pendingRequests.length > 0 ? (
          <div className="space-y-3">
            {pendingRequests.map((requestItem) => (
              <div key={requestItem.id} className="rounded-lg bg-white p-4">
                <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h3 className="font-semibold">{requestItem.employee_name || 'Employee'}</h3>
                    <p className="text-sm text-gray-500">{requestItem.leave_type_name || requestItem.leave_type}</p>
                  </div>
                  <LeaveRequestStatusBadge status={requestItem.status as LeaveRequestStatus} />
                </div>

                <div className="mb-3">
                  <p className="text-sm text-gray-600">
                    <strong>Dates:</strong> {formatFullDate(requestItem.start_date)} - {formatFullDate(requestItem.end_date)}
                  </p>
                  <p className="text-sm text-gray-600">
                    <strong>Duration:</strong> {requestItem.working_days} working day{requestItem.working_days !== 1 ? 's' : ''}
                  </p>
                  {requestItem.reason ? (
                    <p className="mt-1 text-sm text-gray-600">
                      <strong>Reason:</strong> {requestItem.reason}
                    </p>
                  ) : null}
                  {requestItem.created_at ? (
                    <p className="mt-2 text-xs text-gray-400">Requested {getRelativeTime(requestItem.created_at)}</p>
                  ) : null}
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button
                    size="sm"
                    onClick={() => handleApprove(requestItem.id)}
                    disabled={approveRequest.isPending}
                    variant="success"
                    className="w-full sm:w-auto"
                  >
                    Approve
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => handleRejectClick(requestItem)}
                    disabled={rejectRequest.isPending}
                    variant="danger"
                    className="w-full sm:w-auto"
                  >
                    Reject
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="py-4 text-center text-gray-500">No pending leave requests</p>
        )}
      </Card>

      {pastRequests.length > 0 ? (
        <Card title="Past Decisions">
          <div className="space-y-3">
            {pastRequests.slice(0, 10).map((requestItem) => (
              <div key={requestItem.id} className="flex flex-col gap-2 border-b border-gray-100 py-2 last:border-0 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex-1">
                  <p className="font-medium">{requestItem.employee_name || 'Employee'}</p>
                  <p className="text-sm text-gray-500">
                    {requestItem.leave_type_name || requestItem.leave_type} - {formatDate(requestItem.start_date)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <LeaveRequestStatusBadge status={requestItem.status as LeaveRequestStatus} />
                  {requestItem.rejection_reason ? (
                    <span className="text-sm text-red-600" title={requestItem.rejection_reason}>
                      Has reason
                    </span>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      <Modal
        isOpen={showRejectModal}
        onClose={() => setShowRejectModal(false)}
        title="Reject Leave Request"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowRejectModal(false)}>
              Cancel
            </Button>
            <Button onClick={handleRejectConfirm} disabled={rejectRequest.isPending || !rejectReason.trim()} variant="danger">
              {rejectRequest.isPending ? 'Rejecting...' : 'Reject'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-gray-600">
            Please provide a reason for rejecting <strong>{selectedRequest?.employee_name || 'this employee'}</strong>'s leave request.
          </p>

          <div className="rounded-lg bg-gray-50 p-3 text-sm">
            <p>
              <strong>Type:</strong> {selectedRequest?.leave_type_name || selectedRequest?.leave_type}
            </p>
            <p>
              <strong>Dates:</strong> {selectedRequest ? formatFullDate(selectedRequest.start_date) : ''} -{' '}
              {selectedRequest ? formatFullDate(selectedRequest.end_date) : ''}
            </p>
            <p>
              <strong>Duration:</strong> {selectedRequest?.working_days || 0} days
            </p>
            {selectedRequest?.reason ? (
              <p className="mt-2">
                <strong>Reason:</strong> {selectedRequest.reason}
              </p>
            ) : null}
          </div>

          <Textarea
            label="Rejection Reason"
            rows={4}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Explain why this leave request is being rejected..."
            required
          />
        </div>
      </Modal>
    </div>
  );
}
