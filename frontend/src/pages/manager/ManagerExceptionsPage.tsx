/**
 * Manager Exceptions Page
 */

import { useState } from 'react';
import { useExceptions, useResolveException } from '../../hooks';
import { getExceptionCodeLabel } from '../../utils';
import { Card, Button, Modal, Textarea, Skeleton, Badge, SeverityBadge, Select } from '../../components/common';
import { getApiError } from '../../api/client';
import { useToast } from '../../components/common/Toast';
import type { ExceptionCode, ExceptionSeverity, ExceptionFlag } from '../../types';

export function ManagerExceptionsPage() {
  const { data: exceptions, isLoading, refetch } = useExceptions('OPEN');
  const resolveException = useResolveException();
  const toast = useToast();

  const [selectedException, setSelectedException] = useState<ExceptionFlag | null>(null);
  const [resolutionNote, setResolutionNote] = useState('');
  const [showResolveModal, setShowResolveModal] = useState(false);
  const [severityFilter, setSeverityFilter] = useState<ExceptionSeverity | ''>('');
  const [codeFilter, setCodeFilter] = useState<ExceptionCode | ''>('');

  const filteredExceptions = (exceptions || []).filter((exceptionItem) => {
    if (severityFilter && exceptionItem.severity !== severityFilter) return false;
    if (codeFilter && exceptionItem.code !== codeFilter) return false;
    return true;
  });

  const exceptionCodes: ExceptionCode[] = [
    'GPS_ISSUE',
    'SUSPICIOUS_ACTIVITY',
    'SESSION_ERROR',
    'GEOFENCE_VIOLATION',
    'MISSING_CLOCK_OUT',
  ];

  const handleResolveClick = (exceptionItem: ExceptionFlag) => {
    setSelectedException(exceptionItem);
    setResolutionNote('');
    setShowResolveModal(true);
  };

  const handleResolveConfirm = async () => {
    if (!selectedException) return;

    try {
      await resolveException.mutateAsync({
        id: selectedException.id,
        note: resolutionNote
      });
      toast.success('Exception resolved');
      setShowResolveModal(false);
      setSelectedException(null);
      setResolutionNote('');
      refetch();
    } catch (error) {
      toast.error(getApiError(error));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold sm:text-2xl">Exceptions</h1>
        <p className="text-gray-500">Review and resolve flagged attendance events</p>
      </div>

      <Card>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            label="Filter by Severity"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as ExceptionSeverity | '')}
            options={[
              { value: '', label: 'All Severities' },
              { value: 'LOW', label: 'Low' },
              { value: 'MEDIUM', label: 'Medium' },
              { value: 'HIGH', label: 'High' }
            ]}
          />
          <Select
            label="Filter by Code"
            value={codeFilter}
            onChange={(e) => setCodeFilter(e.target.value as ExceptionCode | '')}
            options={[{ value: '', label: 'All Codes' }, ...exceptionCodes.map((code) => ({ value: code, label: getExceptionCodeLabel(code) }))]}
          />
        </div>
      </Card>

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : filteredExceptions.length > 0 ? (
        <div className="space-y-3">
          {filteredExceptions.map((exceptionItem) => (
            <Card
              key={exceptionItem.id}
              className="border-l-4"
              style={{
                borderLeftColor:
                  exceptionItem.severity === 'HIGH' ? '#dc2626' : exceptionItem.severity === 'MEDIUM' ? '#f97316' : '#fbbf24'
              }}
            >
              <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold">{exceptionItem.employee_name || 'Employee'}</h3>
                    <SeverityBadge severity={exceptionItem.severity} />
                  </div>
                  <p className="text-sm text-gray-500">Entity: {exceptionItem.entity_type || 'ATTENDANCE_EVENT'}</p>
                </div>
                <Badge variant="red">OPEN</Badge>
              </div>

              <div className="mb-3">
                <p className="text-sm font-medium text-gray-700">{getExceptionCodeLabel(exceptionItem.code)}</p>
                {exceptionItem.note ? <p className="mt-1 text-sm text-gray-600">{exceptionItem.note}</p> : null}
              </div>

              <div className="flex justify-stretch sm:justify-end">
                <Button size="sm" onClick={() => handleResolveClick(exceptionItem)} disabled={resolveException.isPending} className="w-full sm:w-auto">
                  Resolve
                </Button>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card>
          <p className="py-8 text-center text-gray-500">
            {severityFilter || codeFilter ? 'No exceptions match your filters.' : 'No open exceptions.'}
          </p>
        </Card>
      )}

      <Modal
        isOpen={showResolveModal}
        onClose={() => setShowResolveModal(false)}
        title="Resolve Exception"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowResolveModal(false)}>
              Cancel
            </Button>
            <Button onClick={handleResolveConfirm} disabled={resolveException.isPending} variant="success">
              {resolveException.isPending ? 'Resolving...' : 'Resolve'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="rounded-lg bg-gray-50 p-3">
            <p className="text-sm font-medium text-gray-700">
              {selectedException?.employee_name || 'Employee'} - {selectedException ? getExceptionCodeLabel(selectedException.code) : ''}
            </p>
            {selectedException?.note ? <p className="mt-1 text-sm text-gray-600">{selectedException.note}</p> : null}
          </div>

          <Textarea
            label="Resolution Note (optional)"
            rows={4}
            value={resolutionNote}
            onChange={(e) => setResolutionNote(e.target.value)}
            placeholder="Describe how you resolved this exception..."
          />
        </div>
      </Modal>
    </div>
  );
}
