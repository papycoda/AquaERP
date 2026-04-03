import math
from datetime import datetime, time, timedelta, timezone as dt_timezone
from zoneinfo import ZoneInfo
from django.utils import timezone
from .models import AttendanceEvent
from core.models import Assignment
from exceptions.models import ExceptionFlag
from exceptions.services import create_exception


# Exception codes
GPS_MISSING = 'GPS_MISSING'
GPS_POOR_ACCURACY = 'GPS_POOR_ACCURACY'
DEVICE_CHANGED = 'DEVICE_CHANGED'
OVERLAPPING_SESSION = 'OVERLAPPING_SESSION'
OUTSIDE_GEOFENCE = 'OUTSIDE_GEOFENCE'
OFFLINE_CLOCK = 'OFFLINE_CLOCK'
BURST_EVENTS = 'BURST_EVENTS'
MISSING_CLOCK_OUT = 'MISSING_CLOCK_OUT'
OUT_WITHOUT_IN = 'OUT_WITHOUT_IN'
BREAK_OVERLAP = 'BREAK_OVERLAP'
BREAK_END_WITHOUT_START = 'BREAK_END_WITHOUT_START'

LAGOS_TZ = ZoneInfo('Africa/Lagos')
DAY_AUTO_END_HOUR = 18


def geofence_distance_m(lat1, lng1, lat2, lng2):
    """
    Calculate distance between two GPS coordinates using the Haversine formula.
    Returns distance in meters.
    """
    if None in (lat1, lng1, lat2, lng2):
        return None

    # Convert decimal degrees to radians
    lat1, lng1, lat2, lng2 = map(math.radians, [lat1, lng1, lat2, lng2])

    # Haversine formula
    dlat = lat2 - lat1
    dlng = lng2 - lng1
    a = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlng / 2) ** 2
    c = 2 * math.asin(math.sqrt(a))

    # Radius of earth in meters
    r = 6371000
    return c * r


def _local_day_bounds_utc(date):
    """
    Return UTC bounds for the given local date in Africa/Lagos.
    """
    start_local = datetime.combine(date, time.min, tzinfo=LAGOS_TZ)
    end_local = start_local + timedelta(days=1)
    return start_local.astimezone(dt_timezone.utc), end_local.astimezone(dt_timezone.utc)


def _ensure_open_attendance_exception(org, employee, code, severity, entity_id, note=None):
    """
    Create an OPEN attendance ExceptionFlag if one does not already exist
    for the same org/employee/code/entity tuple.
    """
    existing = ExceptionFlag.objects.filter(
        org=org,
        employee=employee,
        code=code,
        severity=severity,
        entity_type=ExceptionFlag.EntityType.ATTENDANCE_EVENT,
        entity_id=entity_id,
        status=ExceptionFlag.Status.OPEN
    ).first()
    if existing:
        return existing, False

    created = create_exception(
        org=org,
        employee=employee,
        manager=employee.manager,
        code=code,
        severity=severity,
        entity_type=ExceptionFlag.EntityType.ATTENDANCE_EVENT,
        entity_id=entity_id,
        note=note
    )
    return created, True


def detect_open_session(employee):
    """
    Detect if employee has an open session (IN without OUT) using deterministic
    state transitions over server_ts ascending.
    Returns the opening IN AttendanceEvent if found, else None.
    """
    events = AttendanceEvent.objects.filter(
        employee=employee,
        type__in=[AttendanceEvent.Type.IN, AttendanceEvent.Type.OUT]
    ).order_by('server_ts', 'id')

    open_session = None
    for event in events:
        if event.type == AttendanceEvent.Type.IN:
            if open_session is None:
                open_session = event
        elif event.type == AttendanceEvent.Type.OUT and open_session is not None:
            open_session = None

    return open_session


def detect_active_break(employee, open_session):
    """
    Detect if there is an active break in the current open session.
    Returns the BREAK_START AttendanceEvent if active, else None.
    """
    if not open_session:
        return None

    break_start_event = None
    events = AttendanceEvent.objects.filter(
        employee=employee,
        server_ts__gte=open_session.server_ts
    ).order_by('server_ts', 'id')

    for event in events:
        if event.type == AttendanceEvent.Type.BREAK_START:
            if break_start_event is None:
                break_start_event = event
        elif event.type == AttendanceEvent.Type.BREAK_END:
            if break_start_event is not None:
                break_start_event = None
        elif event.type == AttendanceEvent.Type.OUT:
            break_start_event = None
            break

    return break_start_event


def detect_device_change(employee, new_device_id):
    """
    Detect if employee is using a different device.
    Returns True if device changed, False otherwise.
    """
    last_event = AttendanceEvent.objects.filter(
        employee=employee
    ).order_by('-server_ts').first()

    if last_event and last_event.device_id != new_device_id:
        return True

    return False


def detect_offline_burst(employee, client_ts, server_ts):
    """
    Detect offline clocking or burst of events.
    Returns tuple: (is_offline, is_burst)
    """
    # Check for offline clock (client timestamp > 6 hours before server)
    if client_ts:
        time_diff = server_ts - client_ts
        if time_diff > timedelta(hours=6):
            return True, False

    # Check for burst of events (8+ events within 2 minutes)
    two_minutes_ago = server_ts - timedelta(minutes=2)
    recent_count = AttendanceEvent.objects.filter(
        employee=employee,
        server_ts__gte=two_minutes_ago
    ).count()

    if recent_count >= 8:
        return False, True

    return False, False


def create_attendance_event(employee, assignment, event_type, client_ts, lat, lng,
                          accuracy_m, device_id, ip, user_agent):
    """
    Create an attendance event with validation and exception flagging.

    Args:
        employee: EmployeeProfile instance
        assignment: Assignment instance
        event_type: One of 'IN', 'OUT', 'BREAK_START', 'BREAK_END'
        client_ts: datetime from client device
        lat, lng: GPS coordinates
        accuracy_m: GPS accuracy in meters
        device_id: Device identifier
        ip: IP address
        user_agent: User agent string

    Returns:
        tuple: (AttendanceEvent, list of ExceptionFlag)
    """
    org = employee.org
    server_ts = timezone.now()
    flags = []
    status = AttendanceEvent.Status.OK

    # 1. Validate assignment belongs to employee's org and to employee
    if assignment.org != org or assignment.employee != employee:
        raise ValueError("Assignment does not belong to employee")

    # 2. Snapshot deterministic state before creating the incoming event
    open_session = detect_open_session(employee)
    active_break = detect_active_break(employee, open_session)
    device_changed = detect_device_change(employee, device_id)
    is_offline, is_burst = detect_offline_burst(employee, client_ts, server_ts)

    # 3. Persist event first so attendance exceptions can point to event.id
    event = AttendanceEvent.objects.create(
        org=org,
        employee=employee,
        assignment=assignment,
        type=event_type,
        client_ts=client_ts,
        lat=lat,
        lng=lng,
        accuracy_m=accuracy_m,
        device_id=device_id,
        ip=ip,
        user_agent=user_agent,
        status=status
    )

    def add_flag(code, severity, note):
        nonlocal status
        flag, created = _ensure_open_attendance_exception(
            org=org,
            employee=employee,
            code=code,
            severity=severity,
            entity_id=event.id,
            note=note
        )
        if created:
            flags.append(flag)
        status = AttendanceEvent.Status.FLAGGED

    # 4. Deterministic session/break state machine checks for the incoming event
    if event_type == AttendanceEvent.Type.IN and open_session:
        add_flag(
            OVERLAPPING_SESSION,
            ExceptionFlag.Severity.HIGH,
            f"IN received while session from {open_session.server_ts} is still open."
        )

    if event_type == AttendanceEvent.Type.OUT and not open_session:
        add_flag(
            OUT_WITHOUT_IN,
            ExceptionFlag.Severity.MEDIUM,
            "OUT received without an open IN session."
        )

    if open_session and event_type == AttendanceEvent.Type.BREAK_START and active_break:
        add_flag(
            BREAK_OVERLAP,
            ExceptionFlag.Severity.LOW,
            f"BREAK_START received while break from {active_break.server_ts} is active."
        )

    if open_session and event_type == AttendanceEvent.Type.BREAK_END and not active_break:
        add_flag(
            BREAK_END_WITHOUT_START,
            ExceptionFlag.Severity.LOW,
            "BREAK_END received without an active break."
        )

    # 5. Existing signal checks (device, GPS, geofence, offline, burst)
    if device_changed:
        add_flag(
            DEVICE_CHANGED,
            ExceptionFlag.Severity.HIGH,
            "Device changed from previous attendance events."
        )

    if lat is None or lng is None:
        add_flag(
            GPS_MISSING,
            ExceptionFlag.Severity.MEDIUM,
            "GPS coordinates missing."
        )
    elif accuracy_m and accuracy_m > 100:
        add_flag(
            GPS_POOR_ACCURACY,
            ExceptionFlag.Severity.MEDIUM,
            f"GPS accuracy is {accuracy_m}m (threshold: 100m)."
        )

    if assignment.policy == Assignment.Policy.STRICT_SITE and assignment.site:
        site_lat = float(assignment.site.lat) if assignment.site.lat is not None else None
        site_lng = float(assignment.site.lng) if assignment.site.lng is not None else None
        radius_m = assignment.site.radius_m

        if site_lat is not None and site_lng is not None and lat is not None and lng is not None:
            distance = geofence_distance_m(site_lat, site_lng, float(lat), float(lng))
            if distance is not None and distance > radius_m:
                add_flag(
                    OUTSIDE_GEOFENCE,
                    ExceptionFlag.Severity.HIGH,
                    f"Employee is {distance:.0f}m outside site geofence (radius: {radius_m}m)."
                )

    if is_offline:
        add_flag(
            OFFLINE_CLOCK,
            ExceptionFlag.Severity.MEDIUM,
            "Client timestamp is > 6 hours behind server."
        )

    if is_burst:
        add_flag(
            BURST_EVENTS,
            ExceptionFlag.Severity.MEDIUM,
            "8+ attendance events within 2 minutes."
        )

    if status != event.status:
        event.status = status
        event.save(update_fields=['status'])

    return event, flags


def compute_daily_attendance(employee, date):
    """
    Compute daily attendance totals for an employee.

    Rules:
    - Event day is determined in Africa/Lagos timezone.
    - Events are processed by server_ts ascending.
    - Session and break transitions are deterministic.
    - Missing OUT is auto-capped at 18:00 local (or now if same day and now < 18:00).
    """
    start_utc, end_utc = _local_day_bounds_utc(date)
    events = AttendanceEvent.objects.filter(
        employee=employee,
        server_ts__gte=start_utc,
        server_ts__lt=end_utc
    ).order_by('server_ts', 'id')

    gross_minutes_worked = 0
    minutes_break = 0
    flags = []
    day_status = AttendanceEvent.Status.OK

    open_session_start = None
    open_session_event = None
    break_start = None

    def mark_flag(code):
        nonlocal day_status
        if code not in flags:
            flags.append(code)
        day_status = AttendanceEvent.Status.FLAGGED

    # Deterministic pass over events
    for event in events:
        if event.type == AttendanceEvent.Type.IN:
            if open_session_start is None:
                open_session_start = event.server_ts
                open_session_event = event
                break_start = None
            else:
                mark_flag(OVERLAPPING_SESSION)
                _ensure_open_attendance_exception(
                    org=employee.org,
                    employee=employee,
                    code=OVERLAPPING_SESSION,
                    severity=ExceptionFlag.Severity.HIGH,
                    entity_id=event.id,
                    note=f"Overlapping IN ignored for computation. Active session started at {open_session_start}."
                )
        elif event.type == AttendanceEvent.Type.OUT:
            if open_session_start is None:
                mark_flag(OUT_WITHOUT_IN)
                _ensure_open_attendance_exception(
                    org=employee.org,
                    employee=employee,
                    code=OUT_WITHOUT_IN,
                    severity=ExceptionFlag.Severity.MEDIUM,
                    entity_id=event.id,
                    note="OUT without an open IN session. Ignored for computation."
                )
            else:
                if event.server_ts > open_session_start:
                    gross_minutes_worked += int((event.server_ts - open_session_start).total_seconds() // 60)
                open_session_start = None
                open_session_event = None
                break_start = None
        elif event.type == AttendanceEvent.Type.BREAK_START:
            if open_session_start is not None:
                if break_start is None:
                    break_start = event.server_ts
                else:
                    mark_flag(BREAK_OVERLAP)
                    _ensure_open_attendance_exception(
                        org=employee.org,
                        employee=employee,
                        code=BREAK_OVERLAP,
                        severity=ExceptionFlag.Severity.LOW,
                        entity_id=event.id,
                        note="BREAK_START received while another break is active."
                    )
        elif event.type == AttendanceEvent.Type.BREAK_END:
            if open_session_start is not None:
                if break_start is not None:
                    if event.server_ts > break_start:
                        minutes_break += int((event.server_ts - break_start).total_seconds() // 60)
                    break_start = None
                else:
                    mark_flag(BREAK_END_WITHOUT_START)
                    _ensure_open_attendance_exception(
                        org=employee.org,
                        employee=employee,
                        code=BREAK_END_WITHOUT_START,
                        severity=ExceptionFlag.Severity.LOW,
                        entity_id=event.id,
                        note="BREAK_END received without an active break."
                    )

    # End-of-day cap for open sessions (missing OUT)
    if open_session_start is not None and open_session_event is not None:
        now_local = timezone.localtime(timezone.now(), LAGOS_TZ)
        auto_end_local = datetime.combine(date, time(hour=DAY_AUTO_END_HOUR), tzinfo=LAGOS_TZ)
        if date == now_local.date() and now_local < auto_end_local:
            auto_end_local = now_local
        auto_end_utc = auto_end_local.astimezone(dt_timezone.utc)

        # Edge cap: if start >= auto_end, add 0 minutes but still flag.
        if open_session_start < auto_end_utc:
            gross_minutes_worked += int((auto_end_utc - open_session_start).total_seconds() // 60)

        mark_flag(MISSING_CLOCK_OUT)
        _ensure_open_attendance_exception(
            org=employee.org,
            employee=employee,
            code=MISSING_CLOCK_OUT,
            severity=ExceptionFlag.Severity.HIGH,
            entity_id=open_session_event.id,
            note=f"Session has no OUT for local date {date}. Auto-capped at {auto_end_local}."
        )

    minutes_worked = max(gross_minutes_worked - minutes_break, 0)

    # Extra info for UI
    last_event = events.last()
    last_event_type = last_event.type if last_event else None
    last_event_time = timezone.localtime(last_event.server_ts, LAGOS_TZ).strftime('%H:%M') if last_event else None

    # Extra minutes (if > 8 hours/480 mins)
    extra_minutes = max(minutes_worked - 480, 0)

    return {
        'minutes_worked': minutes_worked,
        'minutes_break': minutes_break,
        'extra_minutes': extra_minutes,
        'last_event_type': last_event_type,
        'last_event_time': last_event_time,
        'events': events,
        'flags': flags,
        'status': day_status
    }


def get_attendance_summary(org_id, employee_id, date):
    """
    Get attendance summary for an employee on a specific date.
    Returns a dict with attendance info including first/last clock times.
    """
    from core.models import EmployeeProfile

    try:
        employee = EmployeeProfile.objects.get(id=employee_id, org_id=org_id)
    except EmployeeProfile.DoesNotExist:
        return None

    summary = compute_daily_attendance(employee, date)

    # Get first IN and last OUT times
    start_utc, end_utc = _local_day_bounds_utc(date)
    events = AttendanceEvent.objects.filter(
        employee=employee,
        server_ts__gte=start_utc,
        server_ts__lt=end_utc
    ).order_by('server_ts')

    first_in = None
    last_out = None

    for event in events:
        if event.type == AttendanceEvent.Type.IN and first_in is None:
            first_in = event.server_ts
        if event.type == AttendanceEvent.Type.OUT:
            last_out = event.server_ts

    summary['first_in_at'] = first_in
    summary['last_out_at'] = last_out

    return summary

