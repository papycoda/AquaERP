/**
 * Manager Leave Page
 */

import { useState } from 'react';
import { useLeaveRequests, useApproveLeaveRequest, useRejectLeaveRequest } from '../../hooks';
import { formatDate, formatFullDate, getRelativeTime } from '../../utils/format';
import { Card, Button, Modal, Textarea, Skeleton, LeaveRequestStatusBadge } from '../../components/common';
import { getApiError } from '../../api/client';
import { useToast } from '../../components/common/Toast';
import type { LeaveRequestStatus } from '../../types';

export function ManagerLeavePage() {
  const { data: requests, isLoading, refetch } = useLeaveRequests();
  const approveRequest = useApproveLeaveRequest();
  const rejectRequest = useRejectLeaveRequest();
  const toast = useToast();

  const [selectedRequest, setSelectedRequest] = useState<any>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectModal, setShowRejectModal] = useState(false);

  // Only show pending requests for action
  const pendingRequests = requests?.filter((r: any) => r.status === 'PENDING') || [];
  const pastRequests = requests?.filter((r: any) => r.status !== 'PENDING') || [];

  const handleApprove = async (id: string) => {
    try {
      await approveRequest.mutateAsync(id);
      toast.success('Leave request approved');
      refetch();
    } catch (error: any) {
      toast.error(getApiError(error));
    }
  };

  const handleRejectClick = (request: any) => {
    setSelectedRequest(request);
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
    } catch (error: any) {
      toast.error(getApiError(error));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Leave Requests</h1>
        <p className="text-gray-500">Review and approve or reject leave requests</p>
      </div>

      {/* Pending Requests */}
      <Card title={`Pending Requests (${pendingRequests.length})`} className={pendingRequests.length > 0 ? 'bg-yellow-50 border-yellow-200' : ''}>
        {isLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : pendingRequests.length > 0 ? (
          <div className="space-y-3">
            {pendingRequests.map((request: any) => (
              <div key={request.id} className="bg-white rounded-lg p-4">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <h3 className="font-semibold">{request.employee_name}</h3>
                    <p className="text-sm text-gray-500">{request.leave_type_name || request.leave_type}</p>
                  </div>
                  <LeaveRequestStatusBadge status={request.status as LeaveRequestStatus} />
                </div>

                <div className="mb-3">
                  <p className="text-sm text-gray-600">
                    <strong>Dates:</strong> {formatFullDate(request.start_date)} - {formatFullDate(request.end_date)}
                  </p>
                  <p className="text-sm text-gray-600">
                    <strong>Duration:</strong> {request.working_days} working day{request.working_days !== 1 ? 's' : ''}
                  </p>
                  {request.reason && (
                    <p className="text-sm text-gray-600 mt-1">
                      <strong>Reason:</strong> {request.reason}
                    </p>
                  )}
                  <p className="text-xs text-gray-400 mt-2">
                    Requested {getRelativeTime(request.created_at)}
                  </p>
                </div>

                <div className="flex gap-2">
                  <Button
                    size="sm"
                    onClick={() => handleApprove(request.id)}
                    disabled={approveRequest.isPending}
                    variant="success"
                  >
                    Approve
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => handleRejectClick(request)}
                    disabled={rejectRequest.isPending}
                    variant="danger"
                  >
                    Reject
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-gray-500 text-center py-4">No pending leave requests</p>
        )}
      </Card>

      {/* Past Requests */}
      {pastRequests.length > 0 && (
        <Card title="Past Decisions">
          <div className="space-y-3">
            {pastRequests.slice(0, 10).map((request: any) => (
              <div key={request.id} className="flex items-center justify-between py-2 border-b border-gray-100 last:border-0">
                <div className="flex-1">
                  <p className="font-medium">{request.employee_name}</p>
                  <p className="text-sm text-gray-500 ml-3">
                    {request.leave_type_name} • {formatDate(request.start_date)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <LeaveRequestStatusBadge status={request.status as LeaveRequestStatus} />
                  {request.rejection_reason && (
                    <span className="text-sm text-red-600" title={request.rejection_reason}>
                      Has reason
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Reject Modal */}
      <Modal
        isOpen={showRejectModal}
        onClose={() => setShowRejectModal(false)}
        title="Reject Leave Request"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowRejectModal(false)}>Cancel</Button>
            <Button
              onClick={handleRejectConfirm}
              disabled={rejectRequest.isPending || !rejectReason.trim()}
              variant="danger"
            >
              {rejectRequest.isPending ? 'Rejecting...' : 'Reject'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-gray-600">
            Please provide a reason for rejecting <strong>{selectedRequest?.employee_name}</strong>'s leave request.
          </p>

          <div className="bg-gray-50 rounded-lg p-3 text-sm">
            <p><strong>Type:</strong> {selectedRequest?.leave_type_name}</p>
            <p><strong>Dates:</strong> {formatFullDate(selectedRequest?.start_date)} - {formatFullDate(selectedRequest?.end_date)}</p>
            <p><strong>Duration:</strong> {selectedRequest?.working_days} days</p>
            {selectedRequest?.reason && (
              <p className="mt-2"><strong>Reason:</strong> {selectedRequest.reason}</p>
            )}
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
