/**
 * Exception Code to Human-Readable Label Mapping
 */

import type { ExceptionCode } from '../types';

export const EXCEPTION_CODE_LABELS: Record<ExceptionCode, string> = {
  GPS_MISSING: 'GPS Missing',
  GPS_POOR_ACCURACY: 'Poor GPS Accuracy',
  DEVICE_CHANGED: 'Device Changed',
  OVERLAPPING_SESSION: 'Overlapping Session',
  OUTSIDE_GEOFENCE: 'Outside Geofence',
  MISSING_CLOCK_OUT: 'Missing Clock Out',
  WORKLOG_GT_ATTENDANCE: 'Worklog Exceeds Attendance',
  OUT_WITHOUT_IN: 'Clock Out Without In',
  BREAK_END_WITHOUT_START: 'Break End Without Start',
  BREAK_OVERLAP: 'Break Overlap',
  BURST_EVENTS: 'Burst Events',
  OFFLINE_CLOCK: 'Offline Clock Event',
  OFFLINE_SYNC_BURST: 'Offline Sync Burst'
};

export function getExceptionCodeLabel(code: ExceptionCode): string {
  return EXCEPTION_CODE_LABELS[code] || code;
}

export const EXCEPTION_SEVERITY_COLORS = {
  LOW: 'bg-yellow-100 text-yellow-800',
  MEDIUM: 'bg-orange-100 text-orange-800',
  HIGH: 'bg-red-100 text-red-800'
};
