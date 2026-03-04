/**
 * OffboardModal - Modal for offboarding an employee
 */

import { useState, useEffect } from 'react';
import { Modal, Button, Input, Select } from '../common';
import { useOffboardEmployee } from '../../hooks';
import { getApiError } from '../../api/client';
import { useToast } from '../common/Toast';
import { EXIT_REASONS } from '../../constants/hr';
import { toApiDate } from '../../utils/format';
import type { EmployeeProfile } from '../../types';

interface OffboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  employee: EmployeeProfile | null;
}

export function OffboardModal({ isOpen, onClose, employee }: OffboardModalProps) {
  const toast = useToast();
  const offboard = useOffboardEmployee();

  const [exitDate, setExitDate] = useState(toApiDate(new Date()));
  const [exitReason, setExitReason] = useState('RESIGNATION');
  const [exitReasonOther, setExitReasonOther] = useState('');
  const [propertyRetrieved, setPropertyRetrieved] = useState<boolean | null>(null);
  const [propertyNotes, setPropertyNotes] = useState('');

  // Reset form when modal opens with new employee
  useEffect(() => {
    if (isOpen) {
      setExitDate(toApiDate(new Date()));
      setExitReason('RESIGNATION');
      setExitReasonOther('');
      setPropertyRetrieved(null);
      setPropertyNotes('');
    }
  }, [isOpen, employee]);

  function handleSubmit() {
    if (!employee) return;

    const validationErrors: string[] = [];

    if (!exitDate) validationErrors.push('Exit date is required');
    if (!exitReason) validationErrors.push('Exit reason is required');
    if (exitReason === 'OTHER' && !exitReasonOther.trim()) {
      validationErrors.push('Please explain the exit reason');
    }
    if (propertyRetrieved === null) validationErrors.push('Please specify if property was retrieved');

    if (validationErrors.length > 0) {
      toast.error(validationErrors.join(', '));
      return;
    }

    const payload = {
      exit_date: exitDate,
      exit_reason: exitReason,
      exit_reason_other: exitReason === 'OTHER' ? exitReasonOther : undefined,
      property_retrieved: propertyRetrieved ?? false,
      property_notes: propertyNotes || undefined
    };

    offboard.mutate(
      { employeeId: employee.id, payload },
      {
        onSuccess: (result) => {
          if (result.available) {
            toast.success(`${employee.user?.full_name || employee.id} offboarded`);
            onClose();
          } else {
            toast.error('Offboarding endpoint not available');
          }
        },
        onError: (err) => {
          toast.error(getApiError(err));
        }
      }
    );
  }

  const employeeName = employee?.user?.full_name ||
    employee?.user?.email ||
    employee?.id ||
    '';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Offboard Employee"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button
            onClick={handleSubmit}
            isLoading={offboard.isPending}
          >
            Confirm
          </Button>
        </>
      }
    >
      {employee && (
        <div className="space-y-4">
          <div className="text-center text-gray-600 pb-2 border-b">
            {employeeName}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Exit Date
              </label>
              <Input
                type="date"
                value={exitDate}
                onChange={(e) => setExitDate(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Exit Reason
              </label>
              <Select
                value={exitReason}
                onChange={(e) => setExitReason(e.target.value)}
                options={EXIT_REASONS.map(r => ({ value: r.value, label: r.label }))}
              />
            </div>
          </div>

          {exitReason === 'OTHER' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Reason (required)
              </label>
              <Input
                value={exitReasonOther}
                onChange={(e) => setExitReasonOther(e.target.value)}
                placeholder="Enter explanation..."
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Property Retrieved?
            </label>
            <div className="flex flex-col gap-3 sm:flex-row sm:gap-4">
              <label className="flex items-center">
                <input
                  type="radio"
                  name="property"
                  checked={propertyRetrieved === true}
                  onChange={() => setPropertyRetrieved(true)}
                  className="mr-2"
                />
                Yes
              </label>
              <label className="flex items-center">
                <input
                  type="radio"
                  name="property"
                  checked={propertyRetrieved === false}
                  onChange={() => setPropertyRetrieved(false)}
                  className="mr-2"
                />
                No
              </label>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Notes
            </label>
            <Input
              value={propertyNotes}
              onChange={(e) => setPropertyNotes(e.target.value)}
              placeholder="Laptop returned, badge pending, etc..."
            />
          </div>
        </div>
      )}
    </Modal>
  );
}
