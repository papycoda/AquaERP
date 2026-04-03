/**
 * Badge Component
 */

import type { TimesheetStatus, LeaveRequestStatus, ExceptionSeverity } from '../../types';

interface BadgeProps {
  children: React.ReactNode;
  variant?: 'gray' | 'blue' | 'green' | 'yellow' | 'red' | 'orange' | 'aqua';
  className?: string;
}

const variantClasses = {
  gray: 'bg-slate-100 text-slate-700',
  blue: 'bg-blue-100 text-blue-700',
  green: 'bg-aqua-100 text-aqua-700',
  yellow: 'bg-yellow-100 text-yellow-700',
  red: 'bg-coral-100 text-coral-700',
  orange: 'bg-orange-100 text-orange-700',
  aqua: 'bg-aqua-100 text-aqua-700'
};

export function Badge({ children, variant = 'gray', className = '' }: BadgeProps) {
  return (
    <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold ${variantClasses[variant]} ${className}`}>
      {children}
    </span>
  );
}

export function TimesheetStatusBadge({ status }: { status: TimesheetStatus }) {
  const variants: Record<TimesheetStatus, BadgeProps['variant']> = {
    DRAFT: 'gray',
    SUBMITTED: 'blue',
    APPROVED: 'aqua',
    REJECTED: 'red'
  };

  return <Badge variant={variants[status]}>{status}</Badge>;
}

export function LeaveRequestStatusBadge({ status }: { status: LeaveRequestStatus }) {
  const variants: Record<LeaveRequestStatus, BadgeProps['variant']> = {
    PENDING: 'yellow',
    APPROVED: 'aqua',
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
