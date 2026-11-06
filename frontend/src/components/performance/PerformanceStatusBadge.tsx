/* eslint-disable react-refresh/only-export-components */

import { Badge } from '../common';

const statusVariants: Record<string, 'gray' | 'blue' | 'green' | 'yellow' | 'red' | 'orange' | 'aqua'> = {
  DRAFT: 'gray',
  ACTIVE: 'green',
  ARCHIVED: 'orange',
  OPEN_SELF_REVIEW: 'blue',
  OPEN_REVIEW: 'yellow',
  OPEN_SIGNOFF: 'orange',
  CLOSED: 'gray',
  LOCKED: 'red',
  NOT_ASSIGNED: 'gray',
  ASSIGNED: 'blue',
  SELF_REVIEW: 'blue',
  UNDER_REVIEW: 'yellow',
  READY: 'aqua',
  PENDING_SIGNOFF: 'orange',
  PUBLISHED: 'green',
  ACKNOWLEDGED: 'aqua',
  PENDING: 'gray',
  IN_PROGRESS: 'blue',
  SUBMITTED: 'green',
  SKIPPED: 'orange',
  COMPLETE: 'green',
  CANCELLED: 'red',
  NOT_STARTED: 'gray',
};

export function formatPerformanceStatusLabel(status: string): string {
  return status
    .split('_')
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(' ');
}

interface PerformanceStatusBadgeProps {
  status: string;
  className?: string;
}

export function PerformanceStatusBadge({ status, className }: PerformanceStatusBadgeProps) {
  return (
    <Badge variant={statusVariants[status] ?? 'gray'} className={className}>
      {formatPerformanceStatusLabel(status)}
    </Badge>
  );
}
