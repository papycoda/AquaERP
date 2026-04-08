/**
 * Leave Page - Leave Balances and Requests
 */

import { useEffect, useState } from 'react';
import { useLeaveBalances, useLeaveRequests, useLeaveTypes, useCreateLeaveRequest } from '../../hooks';
import { formatDate, formatFullDate } from '../../utils/format';
import { Card, Button, Input, Textarea, Select, Modal, Skeleton, LeaveRequestStatusBadge } from '../../components/common';
import { getApiError } from '../../api/client';
import type { LeaveRequestStatus, LeaveRequestCreate } from '../../types';

export function LeavePage() {
  const { data: balances, isLoading: balancesLoading } = useLeaveBalances();
  const { data: requests, isLoading: requestsLoading } = useLeaveRequests();
  const { data: types, isLoading: typesLoading } = useLeaveTypes();
  const createRequest = useCreateLeaveRequest();

  const [showModal, setShowModal] = useState(false);
  const [formData, setFormData] = useState({
    leave_type_id: '',
    start_date: '',
    end_date: '',
    reason: ''
  });
  const [apiError, setApiError] = useState<string>('');

  useEffect(() => {
    if (!showModal || formData.leave_type_id || !types?.length) {
      return;
    }

    setFormData((current) => ({
      ...current,
      leave_type_id: types[0].id
    }));
  }, [formData.leave_type_id, showModal, types]);

  const openModal = () => {
    // Set default dates to next Monday
    const nextMonday = new Date();
    const day = nextMonday.getDay();
    const diff = nextMonday.getDate() - day + (day === 0 ? -6 : 1) + 7;
    nextMonday.setDate(diff);
    const dateStr = nextMonday.toISOString().split('T')[0];

    setFormData({
      leave_type_id: types?.[0]?.id || '',
      start_date: dateStr,
      end_date: dateStr,
      reason: ''
    });
    setApiError('');
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiError('');

    if (!formData.leave_type_id) {
      setApiError('Select a leave type before submitting your request.');
      return;
    }

    try {
      const payload: LeaveRequestCreate = {
        leave_type_id: formData.leave_type_id,
        start_date: formData.start_date,
        end_date: formData.end_date,
        reason: formData.reason || undefined
      };
      await createRequest.mutateAsync(payload);
      setShowModal(false);
    } catch (error) {
      setApiError(getApiError(error) || 'Failed to create leave request');
    }
  };

  const pendingRequests = requests?.filter(r => r.status === 'PENDING') || [];
  const pastRequests = requests?.filter(r => r.status !== 'PENDING') || [];

  return (
    <div className="space-y-6">
      {/* Leave Balances */}
      <Card title="Leave Balances">
        {balancesLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : balances && balances.length > 0 ? (
          <div className="space-y-3">
            {balances.map((balance) => (
              <div key={balance.id} className="flex flex-col gap-2 border-b border-gray-100 py-2 last:border-0 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-medium">{balance.leave_type_name || balance.leave_type}</p>
                  <p className="text-sm text-gray-500">
                    Year: {balance.year}
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-lg font-semibold text-green-600">{balance.balance_days} days</p>
                  <p className="text-xs text-gray-500">{balance.used_days} used, {balance.pending_days} pending</p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-gray-500 text-center py-4">No leave balances available</p>
        )}
      </Card>

      {/* Pending Requests */}
      {pendingRequests.length > 0 && (
        <Card title="Pending Requests" className="bg-yellow-50 border-yellow-200">
          <div className="space-y-3">
            {pendingRequests.map((request) => (
              <div key={request.id} className="bg-white rounded-lg p-3">
                <div className="mb-2 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <p className="font-medium">{request.leave_type_name || request.leave_type}</p>
                    <p className="text-sm text-gray-500">
                      {formatDate(request.start_date)} - {formatDate(request.end_date)} ({request.working_days} days)
                    </p>
                  </div>
                  <LeaveRequestStatusBadge status={request.status as LeaveRequestStatus} />
                </div>
                {request.reason && (
                  <p className="text-sm text-gray-600 mt-2">{request.reason}</p>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Create Request Button */}
      <Button onClick={openModal} className="w-full" size="lg" disabled={typesLoading}>
        + Request Leave
      </Button>

      {/* Past Requests */}
      <Card title="Past Requests">
        {requestsLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : pastRequests.length > 0 ? (
          <div className="space-y-3">
            {pastRequests.map((request) => (
              <div key={request.id} className="py-2 border-b border-gray-100 last:border-0">
                <div className="mb-1 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <p className="font-medium">{request.leave_type_name || request.leave_type}</p>
                    <p className="text-sm text-gray-500">
                      {formatFullDate(request.start_date)} - {formatFullDate(request.end_date)}
                    </p>
                  </div>
                  <LeaveRequestStatusBadge status={request.status as LeaveRequestStatus} />
                </div>
                {request.rejection_reason && (
                  <p className="text-sm text-red-600 mt-1">Reason: {request.rejection_reason}</p>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-gray-500 text-center py-4">No past requests</p>
        )}
      </Card>

      {/* Create Request Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title="Request Leave"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowModal(false)}>Cancel</Button>
            <Button onClick={handleSubmit} disabled={createRequest.isPending}>
              {createRequest.isPending ? 'Submitting...' : 'Submit Request'}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {apiError && (
            <div className="p-3 bg-red-50 text-red-700 rounded-lg text-sm">
              {apiError}
            </div>
          )}

          <Select
            label="Leave Type"
            value={formData.leave_type_id}
            onChange={(e) => setFormData({ ...formData, leave_type_id: e.target.value })}
            placeholder={typesLoading ? 'Loading leave types...' : 'Select leave type'}
            options={types?.map(t => ({
              value: t.id,
              label: t.name
            })) || []}
            disabled={typesLoading || !types?.length}
            required
          />

          <Input
            label="Start Date"
            type="date"
            value={formData.start_date}
            onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
            required
          />

          <Input
            label="End Date"
            type="date"
            value={formData.end_date}
            onChange={(e) => setFormData({ ...formData, end_date: e.target.value })}
            min={formData.start_date}
            required
          />

          <Textarea
            label="Reason (optional)"
            rows={3}
            value={formData.reason}
            onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
            placeholder="Why are you requesting leave?"
          />
        </form>
      </Modal>
    </div>
  );
}
