import { useState } from 'react';
import { Button, Card, Textarea } from '../common';
import { PerformanceStatusBadge } from './PerformanceStatusBadge';
import type { AppraisalSignoff } from '../../types';

function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value));
}

interface SignoffPanelProps {
  signoffs?: AppraisalSignoff[];
  canAcknowledge?: boolean;
  isAcknowledging?: boolean;
  onAcknowledge?: (comment?: string) => Promise<void> | void;
}

export function SignoffPanel({
  signoffs = [],
  canAcknowledge = false,
  isAcknowledging = false,
  onAcknowledge,
}: SignoffPanelProps) {
  const [comment, setComment] = useState('');

  const handleAcknowledge = async () => {
    await onAcknowledge?.(comment.trim() || undefined);
    setComment('');
  };

  const signoffRoleLabel = (value: string) =>
    value
      .toLowerCase()
      .replace(/_/g, ' ')
      .replace(/^\w/, (character: string) => character.toUpperCase());

  return (
    <Card title="Sign-off" subtitle="Recorded approvals, acknowledgements, and change requests">
      {signoffs.length ? (
        <div className="space-y-3">
          {signoffs.map((signoff) => (
            <div
              key={signoff.id}
              className="rounded-2xl border border-slate-200 bg-slate-50 p-4"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="font-medium text-slate-900">
                    {signoffRoleLabel(signoff.signoff_role)}
                  </p>
                  <p className="text-sm text-slate-500">
                    {signoff.actor_name || 'Unknown actor'} on {formatDateTime(signoff.acted_at)}
                  </p>
                  {signoff.comment ? (
                    <p className="mt-2 text-sm text-slate-700">{signoff.comment}</p>
                  ) : null}
                </div>
                <PerformanceStatusBadge status={signoff.action} />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-6 text-sm text-slate-500">
          No sign-off actions recorded yet.
        </div>
      )}

      {canAcknowledge && onAcknowledge ? (
        <div className="mt-5 rounded-2xl border border-teal-100 bg-teal-50 p-4">
          <p className="text-sm font-semibold text-teal-900">Acknowledge review</p>
          <p className="mt-1 text-sm text-teal-800">
            Add an optional comment before confirming that you have seen this review.
          </p>
          <div className="mt-4 space-y-3">
            <Textarea
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              rows={3}
              placeholder="Optional acknowledgement note"
            />
            <Button onClick={handleAcknowledge} isLoading={isAcknowledging}>
              Acknowledge review
            </Button>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
