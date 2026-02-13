/**
 * Badge Component
 */

import type { TimesheetStatus, LeaveRequestStatus, ExceptionSeverity } from '../../types';

interface BadgeProps {
  children: React.ReactNode;
  variant?: 'gray' | 'blue' | 'green' | 'yellow' | 'red' | 'orange';
}

const variantClasses = {
  gray: 'bg-gray-100 text-gray-700',
  blue: 'bg-blue-100 text-blue-700',
  green: 'bg-green-100 text-green-700',
  yellow: 'bg-yellow-100 text-yellow-700',
  red: 'bg-red-100 text-red-700',
  orange: 'bg-orange-100 text-orange-700'
};

export function Badge({ children, variant = 'gray' }: BadgeProps) {
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${variantClasses[variant]}`}>
      {children}
    </span>
  );
}

export function TimesheetStatusBadge({ status }: { status: TimesheetStatus }) {
  const variants: Record<TimesheetStatus, BadgeProps['variant']> = {
    DRAFT: 'gray',
    SUBMITTED: 'blue',
    APPROVED: 'green',
    REJECTED: 'red'
  };

  return <Badge variant={variants[status]}>{status}</Badge>;
}

export function LeaveRequestStatusBadge({ status }: { status: LeaveRequestStatus }) {
  const variants: Record<LeaveRequestStatus, BadgeProps['variant']> = {
    PENDING: 'yellow',
    APPROVED: 'green',
    REJECTED: 'red',
    CANCELLED: 'gray'
  };

  const labels: Record<LeaveRequestStatus, string> = {
    PENDING: 'Pending',
    APPROVED: 'Approved',
    REJECTED: 'Rejected',
    CANCELLED: 'Cancelled'
  };

  return <Badge variant={variants[status]}>{labels[status]}</Badge>;
}

export function SeverityBadge({ severity }: { severity: ExceptionSeverity }) {
  const variants: Record<ExceptionSeverity, BadgeProps['variant']> = {
    LOW: 'yellow',
    MEDIUM: 'orange',
    HIGH: 'red'
  };

  return <Badge variant={variants[severity]}>{severity}</Badge>;
}
