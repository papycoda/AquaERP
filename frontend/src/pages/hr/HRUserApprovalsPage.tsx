/**
 * HR User Approvals Page (ADMIN/IT Staff collaborative workflow)
 *
 * Allows HR to create new user requests and IT staff to approve/reject them.
 */

import { useState } from 'react';
import {
  Card,
  Button,
  Drawer,
  Input,
  Textarea,
  Select,
  NotAvailableBanner,
  Badge,
  Modal
} from '../../components/common';
import {
  usePendingApproval,
  useCreateUserApproval,
  useApproveApproval,
  useRejectApproval,
  useHrLegalEntities
} from '../../hooks';
import { getApiError } from '../../api/client';
import { useToast } from '../../components/common/Toast';
import type { UserRole, ApprovalRequest, ApprovalStatus } from '../../types';

type StatusFilter = 'ALL' | 'PENDING_HR' | 'ACTIVE' | 'REJECTED';

const statusColors: Record<ApprovalStatus, 'gray' | 'blue' | 'green' | 'red'> = {
  PENDING_HR: 'blue',
  ACTIVE: 'green',
  REJECTED: 'red'
};

const statusLabels: Record<ApprovalStatus, string> = {
  PENDING_HR: 'Pending HR',
  ACTIVE: 'Active',
  REJECTED: 'Rejected'
};

export function HRUserApprovalsPage() {
  const toast = useToast();
  const approvals = usePendingApproval();
  const createApproval = useCreateUserApproval();
  const approveApproval = useApproveApproval();
  const rejectApproval = useRejectApproval();
  const legalEntities = useHrLegalEntities();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('PENDING_HR');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<ApprovalRequest | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Form state
  const [formData, setFormData] = useState({
    email: '',
    first_name: '',
    last_name: '',
    birth_date: '',
    legal_entity_id: '',
    department_id: '',
    role: 'EMPLOYEE' as UserRole,
    is_it_staff: false,
    notes: ''
  });

  const approvalsList =
    approvals.data?.available && Array.isArray(approvals.data.data)
      ? approvals.data.data
      : [];
  const listAvailable = approvals.data?.available !== false;

  const legalEntityOptions = legalEntities.data?.available && Array.isArray(legalEntities.data.data)
    ? legalEntities.data.data.map((entity) => ({
        value: entity.id,
        label: entity.name
      }))
    : [];

  const filtered = approvalsList.filter((req) => {
    if (statusFilter === 'ALL') return true;
    return req.status === statusFilter;
  });

  const openDrawer = () => {
    setFormData({
      email: '',
      first_name: '',
      last_name: '',
      birth_date: '',
      legal_entity_id: '',
      department_id: '',
      role: 'EMPLOYEE',
      is_it_staff: false,
      notes: ''
    });
    setDrawerOpen(true);
  };

  const closeDrawer = () => {
    setDrawerOpen(false);
  };

  const openRejectModal = (request: ApprovalRequest) => {
    setSelectedRequest(request);
    setRejectReason('');
    setRejectModalOpen(true);
  };

  const closeRejectModal = () => {
    setRejectModalOpen(false);
    setSelectedRequest(null);
    setRejectReason('');
  };

  const handleCreate = async () => {
    if (
      !formData.email ||
      !formData.first_name ||
      !formData.last_name ||
      !formData.birth_date ||
      !formData.legal_entity_id
    ) {
      toast.error('Please fill in all required fields');
      return;
    }

    try {
      const result = await createApproval.mutateAsync({
        email: formData.email,
        first_name: formData.first_name,
        last_name: formData.last_name,
        birth_date: formData.birth_date || undefined,
        legal_entity_id: formData.legal_entity_id,
        department_id: formData.department_id || undefined,
        role: formData.role,
        is_it_staff: formData.is_it_staff,
        notes: formData.notes || undefined
      });

      if (!result.available) {
        toast.error('Backend endpoint not available yet');
        return;
      }

      toast.success('User creation request created');
      closeDrawer();
    } catch (error) {
      toast.error(getApiError(error));
    }
  };

  const handleApprove = async (id: string) => {
    try {
      const result = await approveApproval.mutateAsync({ id, notes: undefined });

      if (!result.available) {
        toast.error('Backend endpoint not available yet');
        return;
      }

      toast.success('Approval request approved');
    } catch (error) {
      toast.error(getApiError(error));
    }
  };

  const handleReject = async () => {
    if (!selectedRequest || !rejectReason.trim()) {
      toast.error('Please provide a reason for rejection');
      return;
    }

    try {
      const result = await rejectApproval.mutateAsync({
        id: selectedRequest.id,
        reason: rejectReason
      });

      if (!result.available) {
        toast.error('Backend endpoint not available yet');
        return;
      }

      toast.success('Approval request rejected');
      closeRejectModal();
    } catch (error) {
      toast.error(getApiError(error));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">User Approval</h1>
          <p className="text-gray-500">
            Collaborative workflow for HR to create users and IT staff to approve approvals.
          </p>
        </div>
        <Button onClick={openDrawer} disabled={!listAvailable}>
          Create New User
        </Button>
      </div>

      {approvals.data?.available === false ? <NotAvailableBanner /> : null}

      <Card title="Filters">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <Select
            label="Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            options={[
              { value: 'ALL', label: 'All' },
              { value: 'PENDING_HR', label: 'Pending HR' },
              { value: 'ACTIVE', label: 'Active' },
              { value: 'REJECTED', label: 'Rejected' }
            ]}
          />
        </div>
      </Card>

      <Card title={`Requests (${filtered.length})`}>
        {approvals.isLoading ? (
          <div className="space-y-3">
            <div className="h-16 animate-pulse rounded-lg bg-gray-100" />
            <div className="h-16 animate-pulse rounded-lg bg-gray-100" />
          </div>
        ) : approvals.data?.available === false ? (
          <p className="py-6 text-center text-gray-500">Approval endpoint not available yet.</p>
        ) : filtered.length > 0 ? (
          <div className="space-y-2">
            {filtered.map((req) => (
              <div
                key={req.id}
                className="rounded-lg border border-gray-100 bg-white px-4 py-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1">
                    <p className="font-semibold text-gray-900">{req.employee_name}</p>
                    <p className="mt-0.5 text-sm text-gray-500">{req.employee_email}</p>
                    <p className="mt-1 text-xs text-gray-400">
                      Requested by {req.requested_by_name} • {new Date(req.created_at).toLocaleDateString()}
                    </p>
                    {req.notes ? (
                      <p className="mt-1 text-sm text-gray-600">
                        <span className="font-medium">Notes:</span> {req.notes}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={statusColors[req.status]}>{statusLabels[req.status]}</Badge>
                  </div>
                </div>
                {req.status === 'PENDING_HR' ? (
                  <div className="mt-3 flex justify-end gap-2 border-t border-gray-100 pt-3">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openRejectModal(req)}
                      disabled={rejectApproval.isPending}
                    >
                      Reject
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => handleApprove(req.id)}
                      disabled={approveApproval.isPending}
                      isLoading={approveApproval.isPending}
                    >
                      Approve
                    </Button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        ) : (
          <p className="py-6 text-center text-gray-500">No user requests found.</p>
        )}
      </Card>

      {/* Create Approval Request Drawer */}
      <Drawer
        isOpen={drawerOpen}
        onClose={closeDrawer}
        title="Create New User"
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={closeDrawer}>
              Cancel
            </Button>
            <Button
              onClick={handleCreate}
              disabled={createApproval.isPending}
              isLoading={createApproval.isPending}
            >
              Create Request
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {legalEntities.data?.available === false ? <NotAvailableBanner /> : null}

          <Input
            label="Email"
            type="email"
            value={formData.email}
            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            placeholder="user@example.com"
            required
          />

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="First Name"
              value={formData.first_name}
              onChange={(e) => setFormData({ ...formData, first_name: e.target.value })}
              placeholder="John"
              required
            />
            <Input
              label="Last Name"
              value={formData.last_name}
              onChange={(e) => setFormData({ ...formData, last_name: e.target.value })}
              placeholder="Doe"
              required
            />
          </div>

          <Input
            label="Date of Birth"
            type="date"
            value={formData.birth_date}
            onChange={(e) => setFormData({ ...formData, birth_date: e.target.value })}
            required
          />

          <Select
            label="Company"
            value={formData.legal_entity_id}
            onChange={(e) => setFormData({ ...formData, legal_entity_id: e.target.value })}
            options={legalEntityOptions}
            placeholder="Select company"
            disabled={!legalEntityOptions.length}
            required
          />

          <Input
            label="Department (optional)"
            value={formData.department_id}
            onChange={(e) => setFormData({ ...formData, department_id: e.target.value })}
            placeholder="e.g., Engineering"
          />

          <Select
            label="Role"
            value={formData.role}
            onChange={(e) => setFormData({ ...formData, role: e.target.value as UserRole })}
            options={[
              { value: 'EMPLOYEE', label: 'EMPLOYEE' },
              { value: 'MANAGER', label: 'MANAGER' },
              { value: 'ADMIN', label: 'ADMIN' }
            ]}
          />

          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="is_it_staff"
              checked={formData.is_it_staff}
              onChange={(e) => setFormData({ ...formData, is_it_staff: e.target.checked })}
              className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-600"
            />
            <label htmlFor="is_it_staff" className="text-sm font-medium text-gray-900">
              IT Staff (will have additional permissions for IT-related operations)
            </label>
          </div>

          <Textarea
            label="Notes (optional)"
            value={formData.notes}
            onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
            placeholder="Any additional context..."
            rows={3}
          />
        </div>
      </Drawer>

      {/* Reject Confirmation Modal */}
      <Modal
        isOpen={rejectModalOpen}
        onClose={closeRejectModal}
        title="Reject Approval Request"
        footer={
          <>
            <Button variant="ghost" onClick={closeRejectModal}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={handleReject}
              disabled={rejectApproval.isPending || !rejectReason.trim()}
              isLoading={rejectApproval.isPending}
            >
              Reject
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-gray-600">
            Are you sure you want to reject the user creation request for{' '}
            <span className="font-semibold text-gray-900">
              {selectedRequest?.employee_name}
            </span>
            ?
          </p>
          <Textarea
            label="Reason for rejection"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Please provide a reason..."
            rows={3}
            required
          />
        </div>
      </Modal>
    </div>
  );
}
