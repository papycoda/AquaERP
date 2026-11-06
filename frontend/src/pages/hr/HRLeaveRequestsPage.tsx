/**
 * HR Leave Requests (ADMIN-only, view-only)
 */

import { useMemo, useState } from 'react';
import { Card, Input, LeaveRequestStatusBadge, NotAvailableBanner, Select, Skeleton } from '../../components/common';
import { useHrLeaveRequests } from '../../hooks';
import { formatFullDate } from '../../utils/format';
import type { LeaveRequestStatus } from '../../types';

export function HRLeaveRequestsPage() {
  const leave = useHrLeaveRequests();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<LeaveRequestStatus | ''>('');

  const requests = useMemo(
    () => (leave.data?.available ? leave.data.data : []),
    [leave.data],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return requests.filter((r) => {
      if (status && r.status !== status) return false;
      if (!q) return true;
      const hay = `${r.employee_name || ''} ${r.leave_type_name || r.leave_type}`.toLowerCase();
      return hay.includes(q);
    });
  }, [requests, query, status]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold sm:text-2xl">Leave Requests (View Only)</h1>
        <p className="text-gray-500">HR can audit and report on leave without approving or rejecting.</p>
      </div>

      {leave.data?.available === false ? <NotAvailableBanner /> : null}

      <Card title="Filters">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <Input
            label="Search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Employee or leave type..."
          />
          <Select
            label="Status"
            value={status}
            onChange={(e) => setStatus(e.target.value as LeaveRequestStatus | '')}
            options={[
              { value: '', label: 'All statuses' },
              { value: 'PENDING', label: 'Pending' },
              { value: 'APPROVED', label: 'Approved' },
              { value: 'REJECTED', label: 'Rejected' },
              { value: 'CANCELLED', label: 'Cancelled' }
            ]}
          />
          <div className="rounded-lg bg-gray-50 p-3 text-sm">
            <p className="text-gray-500">Showing</p>
            <p className="font-semibold text-gray-900">{filtered.length}</p>
          </div>
        </div>
      </Card>

      <Card title="Requests">
        {leave.isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : leave.data?.available === false ? (
          <p className="py-6 text-center text-gray-500">Leave requests endpoint not available yet.</p>
        ) : filtered.length > 0 ? (
          <div className="space-y-2">
            {filtered.slice(0, 50).map((r) => (
              <div key={r.id} className="rounded-lg border border-gray-100 bg-white p-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <p className="font-semibold text-gray-900">{r.employee_name || 'Employee'}</p>
                    <p className="text-sm text-gray-600">
                      {r.leave_type_name || r.leave_type} • {formatFullDate(r.start_date)} - {formatFullDate(r.end_date)} • {r.working_days} day
                      {r.working_days !== 1 ? 's' : ''}
                    </p>
                    {r.reason ? <p className="mt-1 text-sm text-gray-500">{r.reason}</p> : null}
                  </div>
                  <LeaveRequestStatusBadge status={r.status} />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="py-6 text-center text-gray-500">No leave requests match your filters.</p>
        )}
      </Card>
    </div>
  );
}

