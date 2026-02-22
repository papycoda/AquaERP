/**
 * Exception Code to Human-Readable Label Mapping
 */

import type { ExceptionCode } from '../types';

export const EXCEPTION_CODE_LABELS: Record<ExceptionCode, string> = {
  GPS_ISSUE: 'GPS Issue',
  SUSPICIOUS_ACTIVITY: 'Suspicious Activity',
  SESSION_ERROR: 'Session Error',
  GEOFENCE_VIOLATION: 'Geofence Violation',
  MISSING_CLOCK_OUT: 'Missing Clock Out',
};

export function getExceptionCodeLabel(code: ExceptionCode): string {
  return EXCEPTION_CODE_LABELS[code] || code;
}

export const EXCEPTION_SEVERITY_COLORS = {
  LOW: 'bg-yellow-100 text-yellow-800',
  MEDIUM: 'bg-orange-100 text-orange-800',
  HIGH: 'bg-red-100 text-red-800'
};
