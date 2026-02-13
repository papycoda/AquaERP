/**
 * Manager Exceptions Page
 */

import { useState } from 'react';
import { useExceptions, useResolveException } from '../../hooks';
import { getRelativeTime, getExceptionCodeLabel, EXCEPTION_SEVERITY_COLORS } from '../../utils';
import { Card, Button, Modal, Textarea, Skeleton, Badge, SeverityBadge, Select } from '../../components/common';
import { getApiError } from '../../api/client';
import { useToast } from '../../components/common/Toast';
import type { ExceptionCode, ExceptionSeverity } from '../../types';

export function ManagerExceptionsPage() {
  const { data: exceptions, isLoading, refetch } = useExceptions('OPEN');
  const resolveException = useResolveException();
  const toast = useToast();

  const [selectedException, setSelectedException] = useState<any>(null);
  const [resolutionNote, setResolutionNote] = useState('');
  const [showResolveModal, setShowResolveModal] = useState(false);
  const [severityFilter, setSeverityFilter] = useState<ExceptionSeverity | ''>('');
  const [codeFilter, setCodeFilter] = useState<ExceptionCode | ''>('');

  const filteredExceptions = exceptions?.filter((exc: any) => {
    if (severityFilter && exc.severity !== severityFilter) return false;
    if (codeFilter && exc.code !== codeFilter) return false;
    return true;
  }) || [];

  const exceptionCodes: ExceptionCode[] = [
    'GPS_MISSING',
    'GPS_POOR_ACCURACY',
    'DEVICE_CHANGED',
    'OVERLAPPING_SESSION',
    'OUTSIDE_GEOFENCE',
    'MISSING_CLOCK_OUT',
    'WORKLOG_GT_ATTENDANCE',
    'OUT_WITHOUT_IN',
    'BREAK_END_WITHOUT_START',
    'OFFLINE_SYNC_BURST'
  ];

  const handleResolveClick = (exc: any) => {
    setSelectedException(exc);
    setResolutionNote('');
    setShowResolveModal(true);
  };

  const handleResolveConfirm = async () => {
    if (!selectedException) return;

    try {
      await resolveException.mutateAsync({
        id: selectedException.id,
        data: { note: resolutionNote || undefined }
      });
      toast.success('Exception resolved');
      setShowResolveModal(false);
      setSelectedException(null);
      setResolutionNote('');
      refetch();
    } catch (error: any) {
      toast.error(getApiError(error));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Exceptions</h1>
        <p className="text-gray-500">Review and resolve flagged attendance events</p>
      </div>

      {/* Filters */}
      <Card>
        <div className="grid grid-cols-2 gap-4">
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
            options={[
              { value: '', label: 'All Codes' },
              ...exceptionCodes.map(code => ({ value: code, label: getExceptionCodeLabel(code) }))
            ]}
          />
        </div>
      </Card>

      {/* Exceptions List */}
      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : filteredExceptions.length > 0 ? (
        <div className="space-y-3">
          {filteredExceptions.map((exc: any) => (
            <Card
              key={exc.id}
              className="border-l-4"
              style={{ borderLeftColor: exc.severity === 'HIGH' ? '#dc2626' : exc.severity === 'MEDIUM' ? '#f97316' : '#fbbf24' }}
            >
              <div className="flex items-start justify-between mb-3">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="font-semibold">{exc.employee_name}</h3>
                    <SeverityBadge severity={exc.severity} />
                  </div>
                  <p className="text-sm text-gray-500">{getRelativeTime(exc.created_at)}</p>
                </div>
                <Badge variant="red">OPEN</Badge>
              </div>

              <div className="mb-3">
                <p className="text-sm font-medium text-gray-700">{getExceptionCodeLabel(exc.code)}</p>
                {exc.description && (
                  <p className="text-sm text-gray-600 mt-1">{exc.description}</p>
                )}
              </div>

              <div className="flex justify-end">
                <Button
                  size="sm"
                  onClick={() => handleResolveClick(exc)}
                  disabled={resolveException.isPending}
                >
                  Resolve
                </Button>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card>
          <p className="text-gray-500 text-center py-8">
            {severityFilter || codeFilter ? 'No exceptions match your filters.' : 'No open exceptions.'}
          </p>
        </Card>
      )}

      {/* Resolve Modal */}
      <Modal
        isOpen={showResolveModal}
        onClose={() => setShowResolveModal(false)}
        title="Resolve Exception"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowResolveModal(false)}>Cancel</Button>
            <Button
              onClick={handleResolveConfirm}
              disabled={resolveException.isPending}
              variant="success"
            >
              {resolveException.isPending ? 'Resolving...' : 'Resolve'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="bg-gray-50 rounded-lg p-3">
            <p className="text-sm font-medium text-gray-700">
              {selectedException?.employee_name} - {getExceptionCodeLabel(selectedException?.code)}
            </p>
            {selectedException?.description && (
              <p className="text-sm text-gray-600 mt-1">{selectedException.description}</p>
            )}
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
