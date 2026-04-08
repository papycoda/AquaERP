from datetime import timedelta
from decimal import Decimal
from django.db import transaction
from django.db.models import DecimalField, OuterRef, Q, Subquery, Sum, Value
from django.db.models.functions import Coalesce
from django.utils import timezone
from .models import LeaveRequest, LeaveBalance
from holidays.models import Holiday
from audit.services import log_action


class LeaveApprovalAuthorizationError(Exception):
    """Raised when a manager is not authorized to approve the request."""


class LeaveApprovalInsufficientBalanceError(Exception):
    """Raised when current balance is insufficient at approval time."""

    def __init__(self, balance_days, working_days):
        self.balance_days = balance_days
        self.working_days = working_days
        super().__init__(
            f"Insufficient leave balance at approval. Available: {balance_days} days, Requested: {working_days} days"
        )


def annotate_leave_balance_totals(queryset):
    """
    Annotate leave balances with approved and pending usage totals in one query.
    """
    total_field = DecimalField(max_digits=7, decimal_places=2)
    matching_requests = LeaveRequest.objects.filter(
        org=OuterRef('org'),
        employee=OuterRef('employee'),
        leave_type=OuterRef('leave_type'),
        start_date__year=OuterRef('year'),
    )
    grouped_requests = lambda status: (
        matching_requests.filter(status=status)
        .values('employee_id')
        .annotate(total=Coalesce(Sum('working_days'), Value(Decimal('0.00'), output_field=total_field)))
        .values('total')[:1]
    )

    return queryset.annotate(
        used_days_total=Coalesce(
            Subquery(grouped_requests(LeaveRequest.Status.APPROVED), output_field=total_field),
            Value(Decimal('0.00'), output_field=total_field),
        ),
        pending_days_total=Coalesce(
            Subquery(grouped_requests(LeaveRequest.Status.PENDING), output_field=total_field),
            Value(Decimal('0.00'), output_field=total_field),
        ),
    )


def get_holiday_dates(org, start_date, end_date, legal_entity=None):
    """
    Get holiday dates for an organization in a date range where holiday should
    reduce working days (is_public=True OR is_override=True).
    """
    queryset = Holiday.objects.filter(
        org=org,
        date__range=[start_date, end_date]
    ).filter(
        Q(is_public=True) | Q(is_override=True)
    )

    if legal_entity:
        queryset = queryset.filter(Q(legal_entity=legal_entity) | Q(legal_entity__isnull=True))
    else:
        queryset = queryset.filter(legal_entity__isnull=True)

    return set(queryset.values_list('date', flat=True))


def compute_working_days(org, start_date, end_date, legal_entity=None):
    """
    Compute working days between two dates (inclusive), excluding weekends and
    holidays marked as public or override.

    Args:
        org: Org instance
        start_date: date
        end_date: date

    Returns:
        Decimal: Number of working days
    """
    if start_date > end_date:
        return Decimal('0')

    holiday_dates = get_holiday_dates(org, start_date, end_date, legal_entity=legal_entity)
    working_days = Decimal('0')
    current_date = start_date

    while current_date <= end_date:
        # Skip weekends (Saturday=5, Sunday=6)
        if current_date.weekday() < 5 and current_date not in holiday_dates:
            working_days += Decimal('1')
        current_date += timedelta(days=1)

    return working_days


def validate_leave_overlap(employee, start_date, end_date, exclude_id=None):
    """
    Check for overlapping approved leave requests.

    Args:
        employee: EmployeeProfile instance
        start_date: date
        end_date: date
        exclude_id: UUID of leave request to exclude from check (for updates)

    Returns:
        LeaveRequest if overlap found, else None
    """
    queryset = LeaveRequest.objects.filter(
        org=employee.org,
        employee=employee,
        status=LeaveRequest.Status.APPROVED
    )

    if exclude_id:
        queryset = queryset.exclude(id=exclude_id)

    # Overlap exists if: (start1 <= end2) AND (end1 >= start2)
    overlap = queryset.filter(
        start_date__lte=end_date,
        end_date__gte=start_date
    ).first()

    return overlap


def approve_leave(leave_request, manager):
    """
    Approve a leave request.

    Rules:
    - Recompute working_days at approval time.
    - Re-check current leave balance at approval time.
    - If insufficient, raise LeaveApprovalInsufficientBalanceError and do not approve.
    """
    with transaction.atomic():
        leave_request = LeaveRequest.objects.select_for_update().select_related(
            'employee', 'leave_type', 'org'
        ).get(id=leave_request.id, org=manager.org)

        employee = leave_request.employee
        leave_type = leave_request.leave_type
        org = leave_request.org

        if employee.org_id != manager.org_id or employee.manager != manager:
            raise LeaveApprovalAuthorizationError("You are not authorized to approve this leave request")

        working_days = compute_working_days(
            org=org,
            start_date=leave_request.start_date,
            end_date=leave_request.end_date,
            legal_entity=employee.primary_legal_entity,
        )

        balance, _ = LeaveBalance.objects.get_or_create(
            org=org,
            employee=employee,
            leave_type=leave_type,
            year=leave_request.start_date.year,
            defaults={
                'balance_days': Decimal(leave_type.default_allowance_days)
            }
        )
        balance = LeaveBalance.objects.select_for_update().get(id=balance.id)

        if balance.balance_days < working_days:
            raise LeaveApprovalInsufficientBalanceError(balance.balance_days, working_days)

        balance.balance_days -= working_days
        balance.save(update_fields=['balance_days'])

        leave_request.working_days = working_days
        leave_request.status = LeaveRequest.Status.APPROVED
        leave_request.approver = manager
        leave_request.decided_at = timezone.now()
        leave_request.save(update_fields=['working_days', 'status', 'approver', 'decided_at'])

        log_action(
            org=org,
            actor=manager,
            action='LEAVE_APPROVED',
            entity_type='LeaveRequest',
            entity_id=leave_request.id,
            after={
                'status': leave_request.status,
                'working_days': str(leave_request.working_days),
                'new_balance': str(balance.balance_days)
            }
        )

    return leave_request
