/**
 * Exception Code to Human-Readable Label Mapping
 */

export const EXCEPTION_CODE_LABELS: Record<string, string> = {
  GPS_ISSUE: 'GPS Issue',
  SUSPICIOUS_ACTIVITY: 'Suspicious Activity',
  SESSION_ERROR: 'Session Error',
  GEOFENCE_VIOLATION: 'Geofence Violation',
  MISSING_CLOCK_OUT: 'Missing Clock Out',
  GPS_MISSING: 'GPS Missing',
  GPS_POOR_ACCURACY: 'GPS Poor Accuracy',
  DEVICE_CHANGED: 'Device Changed',
  OFFLINE_CLOCK: 'Offline Clock',
  BURST_EVENTS: 'Burst Events',
  OVERLAPPING_SESSION: 'Overlapping Session',
  OUT_WITHOUT_IN: 'Clock Out Without Clock In',
  BREAK_OVERLAP: 'Break Overlap',
  BREAK_END_WITHOUT_START: 'Break End Without Start',
  OUTSIDE_GEOFENCE: 'Outside Geofence',
};

export function getExceptionCodeLabel(code: string): string {
  return EXCEPTION_CODE_LABELS[code] || code;
}

export const EXCEPTION_SEVERITY_COLORS = {
  LOW: 'bg-yellow-100 text-yellow-800',
  MEDIUM: 'bg-orange-100 text-orange-800',
  HIGH: 'bg-red-100 text-red-800'
};
