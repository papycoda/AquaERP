"""Compatibility helpers for exception codes."""

LEGACY_EXCEPTION_CODE_MAP = {
    'GPS_MISSING': 'GPS_ISSUE',
    'GPS_POOR_ACCURACY': 'GPS_ISSUE',
    'DEVICE_CHANGED': 'SUSPICIOUS_ACTIVITY',
    'OFFLINE_CLOCK': 'SUSPICIOUS_ACTIVITY',
    'BURST_EVENTS': 'SUSPICIOUS_ACTIVITY',
    'OVERLAPPING_SESSION': 'SESSION_ERROR',
    'OUT_WITHOUT_IN': 'SESSION_ERROR',
    'BREAK_OVERLAP': 'SESSION_ERROR',
    'BREAK_END_WITHOUT_START': 'SESSION_ERROR',
    'OUTSIDE_GEOFENCE': 'GEOFENCE_VIOLATION',
}


def get_legacy_exception_code(code: str) -> str:
    """Map granular exception codes back to their legacy API category."""
    return LEGACY_EXCEPTION_CODE_MAP.get(code, code)
