from datetime import datetime, time, timedelta, timezone as dt_timezone
from zoneinfo import ZoneInfo

from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from attendance.models import AttendanceEvent
from attendance.services import compute_daily_attendance
from core.models import EmployeeProfile
from exceptions.models import ExceptionFlag
from leave.models import LeaveRequest

from .models import Timesheet

LAGOS_TZ = ZoneInfo('Africa/Lagos')


def _local_day_bounds_utc(date):
    start_local = datetime.combine(date, time.min, tzinfo=LAGOS_TZ)
    end_local = start_local + timedelta(days=1)
    return start_local.astimezone(dt_timezone.utc), end_local.astimezone(dt_timezone.utc)


def _open_exceptions_touching_day(timesheet, day_date):
    start_utc, end_utc = _local_day_bounds_utc(day_date)

    attendance_event_ids = AttendanceEvent.objects.filter(
        org=timesheet.org,
        employee=timesheet.employee,
        server_ts__gte=start_utc,
        server_ts__lt=end_utc,
    ).values_list('id', flat=True)

    leave_ids = LeaveRequest.objects.filter(
        org=timesheet.org,
        employee=timesheet.employee,
        start_date__lte=day_date,
        end_date__gte=day_date,
    ).values_list('id', flat=True)

    return ExceptionFlag.objects.filter(
        org=timesheet.org,
        employee=timesheet.employee,
        status=ExceptionFlag.Status.OPEN,
    ).filter(
        Q(entity_type=ExceptionFlag.EntityType.ATTENDANCE_EVENT, entity_id__in=attendance_event_ids)
        | Q(entity_type=ExceptionFlag.EntityType.LEAVE_REQUEST, entity_id__in=leave_ids)
        | Q(entity_type=ExceptionFlag.EntityType.TIMESHEET, entity_id=timesheet.id)
    )


def _open_exceptions_touching_week(timesheet):
    week_start = timesheet.week_start
    week_end = week_start + timedelta(days=6)
    week_start_utc, _ = _local_day_bounds_utc(week_start)
    week_after_end_utc, _ = _local_day_bounds_utc(week_end + timedelta(days=1))

    attendance_event_ids = AttendanceEvent.objects.filter(
        org=timesheet.org,
        employee=timesheet.employee,
        server_ts__gte=week_start_utc,
        server_ts__lt=week_after_end_utc,
    ).values_list('id', flat=True)

    leave_ids = LeaveRequest.objects.filter(
        org=timesheet.org,
        employee=timesheet.employee,
        start_date__lte=week_end,
        end_date__gte=week_start,
    ).values_list('id', flat=True)

    return ExceptionFlag.objects.filter(
        org=timesheet.org,
        employee=timesheet.employee,
        status=ExceptionFlag.Status.OPEN,
    ).filter(
        Q(entity_type=ExceptionFlag.EntityType.ATTENDANCE_EVENT, entity_id__in=attendance_event_ids)
        | Q(entity_type=ExceptionFlag.EntityType.LEAVE_REQUEST, entity_id__in=leave_ids)
        | Q(entity_type=ExceptionFlag.EntityType.TIMESHEET, entity_id=timesheet.id)
    )


def get_week_start(date):
    """
    Get the Monday (week start) for a given date.
    """
    return date - timedelta(days=date.weekday())


def is_week_locked_for_employee(employee, target_date):
    """
    Return True if the employee's timesheet week is locked for edits.
    Locked states are SUBMITTED and APPROVED.
    """
    week_start = get_week_start(target_date)
    return Timesheet.objects.filter(
        org=employee.org,
        employee=employee,
        week_start=week_start,
        status__in=[Timesheet.Status.SUBMITTED, Timesheet.Status.APPROVED],
    ).exists()


def get_or_create_timesheet(employee, week_start):
    """
    Get or create a timesheet for an employee for a given week.
    """
    timesheet, _ = Timesheet.objects.get_or_create(
        org=employee.org,
        employee=employee,
        week_start=week_start,
        defaults={'status': Timesheet.Status.DRAFT},
    )
    return timesheet


def compute_daily_breakdown(timesheet):
    """
    Compute daily attendance and flag summary on demand.
    """
    week_dates = [timesheet.week_start + timedelta(days=i) for i in range(7)]
    daily_breakdown = []

    for day_date in week_dates:
        attendance_result = compute_daily_attendance(timesheet.employee, day_date)
        daily_breakdown.append(
            {
                'date': day_date,
                'attendance_minutes': attendance_result['minutes_worked'],
                'break_minutes': attendance_result['minutes_break'],
                'flags_count': _open_exceptions_touching_day(timesheet, day_date).count(),
            }
        )

    return daily_breakdown


def recompute_timesheet(timesheet):
    """
    Recompute all totals for a timesheet.
    """
    week_start = timesheet.week_start
    week_dates = [week_start + timedelta(days=i) for i in range(7)]

    total_attendance = 0
    for day_date in week_dates:
        attendance_result = compute_daily_attendance(timesheet.employee, day_date)
        total_attendance += attendance_result['minutes_worked']

    weekdays = [d for d in week_dates if d.weekday() < 5]
    total_expected = len(weekdays) * 8 * 60
    total_extra = total_attendance - total_expected

    timesheet.total_attendance_minutes = total_attendance
    timesheet.expected_minutes = total_expected
    timesheet.extra_minutes = total_extra
    timesheet.save(update_fields=['total_attendance_minutes', 'expected_minutes', 'extra_minutes'])

    return timesheet


def is_timesheet_clean(timesheet):
    """
    Check if a timesheet has no open exceptions touching that week.
    """
    return not _open_exceptions_touching_week(timesheet).exists()


def bulk_approve_clean(manager, week_start=None):
    """
    Bulk approve clean timesheets for a manager's direct reports.
    """
    direct_reports = EmployeeProfile.objects.filter(org=manager.org, manager=manager)

    queryset = Timesheet.objects.filter(
        org=manager.org,
        employee__in=direct_reports,
        status=Timesheet.Status.SUBMITTED,
    )

    if week_start:
        queryset = queryset.filter(week_start=week_start)

    approved_ids = []

    with transaction.atomic():
        for timesheet in queryset.select_for_update():
            if is_timesheet_clean(timesheet):
                timesheet.status = Timesheet.Status.APPROVED
                timesheet.approved_at = timezone.now()
                timesheet.approved_by = manager
                timesheet.save()
                approved_ids.append(timesheet.id)

    return approved_ids
