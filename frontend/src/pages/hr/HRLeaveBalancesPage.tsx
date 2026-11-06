/**
 * HR Leave Balances (ADMIN-only)
 */

import { useMemo, useState } from 'react';
import { Card, Button, Input, Modal, NotAvailableBanner, Skeleton } from '../../components/common';
import { useHrAdjustLeaveBalance, useHrLeaveBalances } from '../../hooks';
import { getApiError } from '../../api/client';
import { useToast } from '../../components/common/Toast';
import type { LeaveBalance } from '../../types';

function getEmployeeLabel(balance: LeaveBalance): string {
  const anyBalance = balance as unknown as { employee_name?: string };
  return anyBalance.employee_name || balance.employee;
}

export function HRLeaveBalancesPage() {
  const toast = useToast();
  const balancesQuery = useHrLeaveBalances();
  const adjust = useHrAdjustLeaveBalance();

  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<LeaveBalance | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [deltaDays, setDeltaDays] = useState<string>('');
  const [reason, setReason] = useState<string>('');
  const [adjustAvailable, setAdjustAvailable] = useState<boolean | null>(null);

  const balances = useMemo(
    () => (balancesQuery.data?.available ? balancesQuery.data.data : []),
    [balancesQuery.data],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return balances.filter((b) => {
      if (!q) return true;
      const hay = `${getEmployeeLabel(b)} ${b.leave_type_name || b.leave_type} ${b.year}`.toLowerCase();
      return hay.includes(q);
    });
  }, [balances, query]);

  const openAdjust = (balance: LeaveBalance) => {
    setSelected(balance);
    setDeltaDays('');
    setReason('');
    setModalOpen(true);
  };

  const closeAdjust = () => {
    setModalOpen(false);
    setSelected(null);
  };

  const canAdjust = balancesQuery.data?.available !== false && adjustAvailable !== false;

  const submitAdjust = async () => {
    if (!selected) return;
    const delta = Number(deltaDays);
    if (!Number.isFinite(delta) || delta === 0 || !reason.trim()) return;

    try {
      const result = await adjust.mutateAsync({ balanceId: selected.id, deltaDays: delta, reason: reason.trim() });
      if (!result.available) {
        setAdjustAvailable(false);
        toast.error('Backend endpoint not available yet');
        return;
      }
      setAdjustAvailable(true);
      toast.success('Balance adjusted');
      closeAdjust();
    } catch (error) {
      toast.error(getApiError(error));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold sm:text-2xl">Leave Balances</h1>
        <p className="text-gray-500">View balances and prepare adjustments (requires backend support).</p>
      </div>

      {balancesQuery.data?.available === false ? <NotAvailableBanner /> : null}
      {adjustAvailable === false ? <NotAvailableBanner description="Balance adjustment endpoint not available yet. Listing still works." /> : null}

      <Card title="Search">
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search employee, type, year..." />
      </Card>

      <Card title={`Balances (${filtered.length})`} action={<span className="text-xs text-gray-500">Actions are disabled if endpoint is missing</span>}>
        {balancesQuery.isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : balancesQuery.data?.available === false ? (
          <p className="py-6 text-center text-gray-500">Leave balances endpoint not available yet.</p>
        ) : filtered.length > 0 ? (
          <div className="space-y-2">
            {filtered.slice(0, 100).map((b) => (
              <div key={b.id} className="flex flex-col gap-3 rounded-lg border border-gray-100 bg-white p-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="font-semibold text-gray-900">{getEmployeeLabel(b)}</p>
                  <p className="text-sm text-gray-600">
                    {b.leave_type_name || b.leave_type} • {b.year}
                  </p>
                  <p className="mt-1 text-sm text-gray-500">
                    Balance: <span className="font-medium text-gray-900">{b.balance_days}</span> days
                    {typeof b.used_days === 'number' ? ` • Used: ${b.used_days}` : ''}
                    {typeof b.pending_days === 'number' ? ` • Pending: ${b.pending_days}` : ''}
                  </p>
                </div>
                <Button variant="secondary" size="sm" className="w-full sm:w-auto" onClick={() => openAdjust(b)} disabled={!canAdjust}>
                  Adjust
                </Button>
              </div>
            ))}
          </div>
        ) : (
          <p className="py-6 text-center text-gray-500">No balances match your search.</p>
        )}
      </Card>

      <Modal
        isOpen={modalOpen}
        onClose={closeAdjust}
        title="Adjust Leave Balance"
        footer={
          <>
            <Button variant="ghost" onClick={closeAdjust}>
              Cancel
            </Button>
            <Button
              onClick={submitAdjust}
              disabled={!canAdjust || adjust.isPending || !reason.trim() || Number(deltaDays) === 0 || !Number.isFinite(Number(deltaDays))}
              isLoading={adjust.isPending}
            >
              Apply
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {!canAdjust ? <NotAvailableBanner description="Adjustment requires a backend endpoint. Actions are disabled." /> : null}

          <div className="rounded-lg bg-gray-50 p-3 text-sm">
            <p className="font-medium text-gray-900">{selected ? getEmployeeLabel(selected) : ''}</p>
            <p className="text-gray-600">
              {selected?.leave_type_name || selected?.leave_type} • {selected?.year}
            </p>
          </div>

          <Input
            label="Delta (days)"
            type="number"
            step="0.5"
            value={deltaDays}
            onChange={(e) => setDeltaDays(e.target.value)}
            placeholder="e.g., 2 or -1"
            disabled={!canAdjust}
          />

          <Input
            label="Reason (required)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Why is this balance being adjusted?"
            disabled={!canAdjust}
          />
        </div>
      </Modal>
    </div>
  );
}

