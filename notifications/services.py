from datetime import datetime, time, timedelta, timezone as dt_timezone
from zoneinfo import ZoneInfo
from django.utils import timezone
from django.db.models import Q
from django.conf import settings
from .models import Notification, NotificationPreference
from attendance.models import AttendanceEvent
from attendance.services import detect_open_session
from core.models import EmployeeProfile

LAGOS_TZ = ZoneInfo('Africa/Lagos')


def _local_day_bounds_utc(date):
    """Return UTC bounds for the given local date in Africa/Lagos."""
    start_local = datetime.combine(date, time.min, tzinfo=LAGOS_TZ)
    end_local = start_local + timedelta(days=1)
    return start_local.astimezone(dt_timezone.utc), end_local.astimezone(dt_timezone.utc)


def get_or_create_preferences(employee):
    """Get or create notification preferences for an employee."""
    prefs, created = NotificationPreference.objects.get_or_create(
        org=employee.org,
        employee=employee,
        defaults={
            'work_start_time': time(8, 0),  # 8 AM
            'work_end_time': time(17, 0),   # 5 PM
            'late_threshold': time(9, 0),   # 9 AM
        }
    )
    return prefs


def create_notification(org, employee, title, message, notification_type=Notification.Type.REMINDER,
                       action_link=None, action_label=None):
    """Create a notification for an employee."""
    notification = Notification.objects.create(
        org=org,
        recipient=employee.user,
        employee=employee,
        type=notification_type,
        title=title,
        message=message,
        action_link=action_link,
        action_label=action_label
    )
    return notification


def check_missed_clock_in():
    """
    Check for employees who haven't clocked in by their late threshold.
    Run this task at 15-minute intervals between 9 AM and 11 AM.
    """
    now_local = timezone.localtime(timezone.now(), LAGOS_TZ)
    today = now_local.date()

    # Get active employees who haven't clocked in today
    start_utc, end_utc = _local_day_bounds_utc(today)

    # Employees with no IN event today
    clocked_in_ids = AttendanceEvent.objects.filter(
        type=AttendanceEvent.Type.IN,
        server_ts__gte=start_utc,
        server_ts__lt=end_utc
    ).values_list('employee_id', flat=True).distinct()

    # Active employees who haven't clocked in
    employees_needing_reminder = EmployeeProfile.objects.filter(
        is_active=True,
        user__is_active=True
    ).exclude(
        id__in=clocked_in_ids
    ).select_related('user', 'org')

    notifications_created = []

    for employee in employees_needing_reminder:
        prefs = get_or_create_preferences(employee)

        # Skip if notifications disabled
        if not prefs.enable_in_app or not prefs.enable_missed_clock_in:
            continue

        # Check if we've passed the late threshold
        late_threshold_local = datetime.combine(today, prefs.late_threshold, tzinfo=LAGOS_TZ)
        if now_local < late_threshold_local:
            continue

        # Check if we already sent this reminder today
        existing_notification = Notification.objects.filter(
            org=employee.org,
            employee=employee,
            created_at__gte=start_utc,
            created_at__lt=end_utc
        ).filter(
            Q(type=Notification.Type.REMINDER, title='Clock in reminder') |
            Q(type=Notification.Type.ALERT, title="You're late!")
        ).exists()

        if existing_notification:
            continue

        # Determine if this is a "late" reminder or just a regular reminder
        if now_local.hour >= 10:
            title = "You're late!"
            message = f"You haven't clocked in today ({now_local.strftime('%H:%M')}). Please clock in now."
            notification_type = Notification.Type.ALERT
        else:
            title = "Clock in reminder"
            message = f"Good morning! You haven't clocked in yet today. Please remember to clock in."
            notification_type = Notification.Type.REMINDER

        notification = create_notification(
            org=employee.org,
            employee=employee,
            title=title,
            message=message,
            notification_type=notification_type,
            action_link='/app/clock',
            action_label='Clock In'
        )
        notifications_created.append(notification)

    return notifications_created


def check_forgot_clock_out():
    """
    Check for employees who forgot to clock out.
    Run this task at 15-minute intervals between 5 PM and 7 PM.
    """
    now_local = timezone.localtime(timezone.now(), LAGOS_TZ)
    today = now_local.date()

    # Find employees with open sessions (IN but no OUT)
    notifications_created = []

    active_employees = EmployeeProfile.objects.filter(
        is_active=True,
        user__is_active=True
    ).select_related('user', 'org')

    for employee in active_employees:
        prefs = get_or_create_preferences(employee)

        # Skip if notifications disabled
        if not prefs.enable_in_app or not prefs.enable_forgot_clock_out:
            continue

        open_session = detect_open_session(employee)

        if not open_session:
            continue

        # Check if the open session is from today
        session_time_local = timezone.localtime(open_session.server_ts, LAGOS_TZ)
        if session_time_local.date() != today:
            continue  # Old session, ignore

        # Check if we've passed work end time
        work_end_local = datetime.combine(today, prefs.work_end_time, tzinfo=LAGOS_TZ)
        if now_local < work_end_local:
            continue

        # Check if we already sent a reminder for this today
        start_utc, end_utc = _local_day_bounds_utc(today)
        existing_notification = Notification.objects.filter(
            org=employee.org,
            employee=employee,
            type__in=[Notification.Type.REMINDER, Notification.Type.ALERT],
            title__icontains="clock out",
            created_at__gte=start_utc,
            created_at__lt=end_utc
        ).exists()

        if existing_notification:
            continue

        notification = create_notification(
            org=employee.org,
            employee=employee,
            title="Don't forget to clock out!",
            message=f"You're still clocked in (since {session_time_local.strftime('%H:%M')}). Please clock out when you're done.",
            notification_type=Notification.Type.REMINDER,
            action_link='/app/clock',
            action_label='Clock Out'
        )
        notifications_created.append(notification)

    return notifications_created


def check_still_clocked_in():
    """
    Check for employees still clocked in after hours.
    Run this task at 7 PM.
    """
    now_local = timezone.localtime(timezone.now(), LAGOS_TZ)
    today = now_local.date()

    notifications_created = []

    active_employees = EmployeeProfile.objects.filter(
        is_active=True,
        user__is_active=True
    ).select_related('user', 'org')

    for employee in active_employees:
        prefs = get_or_create_preferences(employee)

        # Skip if notifications disabled
        if not prefs.enable_in_app or not prefs.enable_still_clocked_in:
            continue

        open_session = detect_open_session(employee)

        if not open_session:
            continue

        # Check if the open session is from today
        session_time_local = timezone.localtime(open_session.server_ts, LAGOS_TZ)
        if session_time_local.date() != today:
            continue  # Old session, ignore

        # Only alert after 6 PM (1 hour past work end)
        alert_threshold = datetime.combine(today, time(18, 0), tzinfo=LAGOS_TZ)
        if now_local < alert_threshold:
            continue

        # Check if we already sent an alert
        start_utc, end_utc = _local_day_bounds_utc(today)
        existing_notification = Notification.objects.filter(
            org=employee.org,
            employee=employee,
            type=Notification.Type.ALERT,
            title__icontains="still clocked in",
            created_at__gte=start_utc,
            created_at__lt=end_utc
        ).exists()

        if existing_notification:
            continue

        hours_worked = (now_local - session_time_local).total_seconds() / 3600

        notification = create_notification(
            org=employee.org,
            employee=employee,
            title="You're still clocked in!",
            message=f"You've been clocked in for {hours_worked:.1f} hours since {session_time_local.strftime('%H:%M')}. Please clock out.",
            notification_type=Notification.Type.ALERT,
            action_link='/app/clock',
            action_label='Clock Out'
        )
        notifications_created.append(notification)

    return notifications_created


def send_manager_daily_summary(manager):
    """
    Send a manager a daily summary of their team's clock-in status.
    Run at 8:00 AM daily.
    """
    now_local = timezone.localtime(timezone.now(), LAGOS_TZ)
    today = now_local.date()
    start_utc, end_utc = _local_day_bounds_utc(today)

    # Get direct reports
    direct_reports = EmployeeProfile.objects.filter(
        org=manager.org,
        manager=manager,
        is_active=True,
        user__is_active=True
    ).select_related('user')

    # Get employees who have clocked in today
    clocked_in_ids = AttendanceEvent.objects.filter(
        type=AttendanceEvent.Type.IN,
        server_ts__gte=start_utc,
        server_ts__lt=end_utc,
        employee__manager=manager
    ).values_list('employee_id', flat=True).distinct()

    # Categorize employees
    not_clocked_in = []
    late_clock_ins = []

    prefs = get_or_create_preferences(manager)

    for employee in direct_reports:
        employee_prefs = get_or_create_preferences(employee)

        if employee.id in clocked_in_ids:
            # Check if they clocked in late
            first_in = AttendanceEvent.objects.filter(
                type=AttendanceEvent.Type.IN,
                employee=employee,
                server_ts__gte=start_utc,
                server_ts__lt=end_utc
            ).order_by('server_ts').first()

            if first_in:
                clock_in_time = timezone.localtime(first_in.server_ts, LAGOS_TZ)
                late_threshold = datetime.combine(today, employee_prefs.late_threshold, tzinfo=LAGOS_TZ)

                if clock_in_time > late_threshold:
                    late_clock_ins.append({
                        'name': employee.user.get_full_name(),
                        'time': clock_in_time.strftime('%H:%M')
                    })
        else:
            not_clocked_in.append(employee.user.get_full_name())

    # Only send notification if there's something to report
    if not not_clocked_in and not late_clock_ins:
        return None

    # Build message
    message_parts = []
    if not_clocked_in:
        message_parts.append(f"Not yet clocked in: {', '.join(not_clocked_in)}")
    if late_clock_ins:
        late_list = ', '.join([f"{x['name']} ({x['time']})" for x in late_clock_ins])
        message_parts.append(f"Late arrivals: {late_list}")

    message = " | ".join(message_parts)

    notification = create_notification(
        org=manager.org,
        employee=manager,
        title=f"Team Clock-in Summary ({today.strftime('%b %d')})",
        message=message,
        notification_type=Notification.Type.SUMMARY,
        action_link='/app/team',
        action_label='View Team'
    )

    return notification
