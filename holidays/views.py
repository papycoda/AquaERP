from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from drf_spectacular.utils import OpenApiParameter, extend_schema
from django.db import IntegrityError
from django.db.models import Q

from attendance.models import AttendanceEvent
from core.models import EmployeeProfile, LegalEntity
from core.permissions import IsManagerOrAdmin, IsOrgAdmin, get_fresh_employee_profile
from leave.models import LeaveRequest
from worklogs.models import WorkLogEntry

from .models import Holiday
from .serializers import (
    HolidayImpactQuerySerializer,
    HolidayImportSerializer,
    HolidayOverrideSerializer,
    HolidaySerializer,
)
from .services import HolidayImportError, sync_holidays_from_nager


def _as_bool(value, default=True):
    if value is None:
        return default
    return str(value).strip().lower() not in {'0', 'false', 'no'}


def _resolve_legal_entity_for_org(org, legal_entity_id):
    if not legal_entity_id:
        return None
    try:
        return LegalEntity.objects.get(id=legal_entity_id, org=org)
    except LegalEntity.DoesNotExist:
        return None


class HolidayListView(generics.ListAPIView):
    """
    List holidays for the org.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = HolidaySerializer

    @extend_schema(
        summary='List holidays',
        description='Retrieve holidays for the organization, optionally filtered by year and legal entity',
        parameters=[
            OpenApiParameter(name='year', type=int, required=False),
            OpenApiParameter(name='legal_entity', type=str, required=False),
            OpenApiParameter(
                name='include_global',
                type=bool,
                required=False,
                description='When legal_entity is provided, include org-wide holidays (default true)',
            ),
        ],
    )
    def get_queryset(self):
        employee = get_fresh_employee_profile(self.request.user)
        if not employee:
            return Holiday.objects.none()

        queryset = Holiday.objects.filter(org=employee.org).select_related('legal_entity')

        year = self.request.query_params.get('year')
        if year:
            try:
                queryset = queryset.filter(date__year=int(year))
            except ValueError:
                return Holiday.objects.none()

        legal_entity_id = self.request.query_params.get('legal_entity')
        if legal_entity_id:
            include_global = _as_bool(self.request.query_params.get('include_global'), default=True)
            legal_entity = _resolve_legal_entity_for_org(employee.org, legal_entity_id)
            if not legal_entity:
                return Holiday.objects.none()
            if include_global:
                queryset = queryset.filter(Q(legal_entity=legal_entity) | Q(legal_entity__isnull=True))
            else:
                queryset = queryset.filter(legal_entity=legal_entity)

        return queryset.order_by('date', 'name', 'id')


class HolidayDetailView(generics.GenericAPIView):
    """
    Retrieve, update or delete a holiday.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = HolidayOverrideSerializer

    def _get_org_holiday(self, request, id):
        employee = get_fresh_employee_profile(request.user)
        if not employee:
            return None, None
        try:
            holiday = Holiday.objects.select_related('legal_entity').get(id=id, org=employee.org)
        except Holiday.DoesNotExist:
            return employee, None
        return employee, holiday

    @extend_schema(
        summary='Get holiday details',
        description='Retrieve specific holiday by ID'
    )
    def get(self, request, id):
        employee, holiday = self._get_org_holiday(request, id)
        if not employee:
            return Response({'error': 'You are not authorized to view holidays'}, status=status.HTTP_403_FORBIDDEN)
        if not holiday:
            return Response({'error': 'Holiday not found'}, status=status.HTTP_404_NOT_FOUND)
        return Response(HolidaySerializer(holiday).data)

    @extend_schema(
        summary='Update holiday',
        description='Update an existing holiday (admin only)'
    )
    def patch(self, request, id):
        employee, holiday = self._get_org_holiday(request, id)
        if not employee or employee.role != employee.Role.ADMIN:
            return Response({'error': 'You are not authorized to update holidays'}, status=status.HTTP_403_FORBIDDEN)
        if not holiday:
            return Response({'error': 'Holiday not found'}, status=status.HTTP_404_NOT_FOUND)

        serializer = self.get_serializer(holiday, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)

        legal_entity = serializer.validated_data.get('legal_entity')
        if legal_entity and legal_entity.org_id != employee.org_id:
            return Response({'error': 'Invalid legal entity for this organization'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            updated = serializer.save()
        except IntegrityError:
            return Response(
                {'error': 'A holiday with this date/name/country already exists for this scope'},
                status=status.HTTP_409_CONFLICT,
            )

        return Response(HolidaySerializer(updated).data)

    @extend_schema(
        summary='Delete holiday',
        description='Delete a holiday (admin only)'
    )
    def delete(self, request, id):
        employee, holiday = self._get_org_holiday(request, id)
        if not employee or employee.role != employee.Role.ADMIN:
            return Response({'error': 'You are not authorized to delete holidays'}, status=status.HTTP_403_FORBIDDEN)
        if not holiday:
            return Response({'error': 'Holiday not found'}, status=status.HTTP_404_NOT_FOUND)

        holiday.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class HolidayOverrideView(generics.GenericAPIView):
    """
    Create or upsert manual holiday (admin only).
    """
    permission_classes = [IsAuthenticated, IsOrgAdmin]
    serializer_class = HolidayOverrideSerializer

    @extend_schema(
        summary='Create/override holiday',
        description='Create or upsert a manual holiday (admin only)'
    )
    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        employee = get_fresh_employee_profile(request.user)
        if not employee:
            return Response({'error': 'You are not authorized to override holidays'}, status=status.HTTP_403_FORBIDDEN)

        legal_entity = serializer.validated_data.get('legal_entity')
        if legal_entity and legal_entity.org_id != employee.org_id:
            return Response({'error': 'Invalid legal entity for this organization'}, status=status.HTTP_400_BAD_REQUEST)

        existing = Holiday.objects.filter(
            org=employee.org,
            legal_entity=legal_entity,
            date=serializer.validated_data['date'],
            name=serializer.validated_data['name'],
            country_code=serializer.validated_data.get('country_code', 'NG'),
        ).first()

        if existing:
            existing.is_override = True
            existing.source = Holiday.Source.OVERRIDE
            existing.is_public = serializer.validated_data.get('is_public', existing.is_public)
            existing.save(update_fields=['is_override', 'source', 'is_public'])
            return Response(HolidaySerializer(existing).data)

        serializer.validated_data['org'] = employee.org
        holiday = serializer.save()
        return Response(HolidaySerializer(holiday).data, status=status.HTTP_201_CREATED)


class HolidayImportView(generics.GenericAPIView):
    """
    Import public holidays from Nager.Date API (admin only).
    """
    permission_classes = [IsAuthenticated, IsOrgAdmin]
    serializer_class = HolidayImportSerializer

    @extend_schema(
        summary='Import regional holiday calendar',
        description='Import public holidays by year/country into org or legal-entity scope (admin only)'
    )
    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        employee = get_fresh_employee_profile(request.user)
        if not employee:
            return Response({'error': 'You are not authorized to import holidays'}, status=status.HTTP_403_FORBIDDEN)

        legal_entity_id = serializer.validated_data.get('legal_entity')
        legal_entity = _resolve_legal_entity_for_org(employee.org, legal_entity_id)
        if legal_entity_id and not legal_entity:
            return Response({'error': 'Invalid legal entity for this organization'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            result = sync_holidays_from_nager(
                org=employee.org,
                year=serializer.validated_data['year'],
                country_code=serializer.validated_data['country_code'],
                legal_entity=legal_entity,
            )
        except HolidayImportError as exc:
            return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        return Response(result)


class HolidayImpactView(generics.GenericAPIView):
    """
    Analyze holiday impact on attendance/worklogs/leave for a date range.
    """
    permission_classes = [IsAuthenticated, IsManagerOrAdmin]
    serializer_class = HolidayImpactQuerySerializer

    @extend_schema(
        summary='Analyze holiday impact',
        description='Return high-level impact metrics for attendance, worklogs and leave in a date range'
    )
    def get(self, request):
        params = self.get_serializer(data=request.query_params)
        params.is_valid(raise_exception=True)

        employee = get_fresh_employee_profile(request.user)
        if not employee:
            return Response({'error': 'You are not authorized to view holiday impact'}, status=status.HTTP_403_FORBIDDEN)

        start_date = params.validated_data['start_date']
        end_date = params.validated_data['end_date']
        legal_entity_id = params.validated_data.get('legal_entity')
        legal_entity = _resolve_legal_entity_for_org(employee.org, legal_entity_id)
        if legal_entity_id and not legal_entity:
            return Response({'error': 'Invalid legal entity for this organization'}, status=status.HTTP_400_BAD_REQUEST)

        holiday_queryset = Holiday.objects.filter(
            org=employee.org,
            date__range=[start_date, end_date],
        ).filter(Q(is_public=True) | Q(is_override=True))

        if legal_entity:
            holiday_queryset = holiday_queryset.filter(
                Q(legal_entity=legal_entity) | Q(legal_entity__isnull=True)
            )
        else:
            holiday_queryset = holiday_queryset.filter(legal_entity__isnull=True)

        holiday_queryset = holiday_queryset.select_related('legal_entity').order_by('date', 'name', 'id')
        holiday_dates = set(holiday_queryset.values_list('date', flat=True))

        scoped_employees = EmployeeProfile.objects.filter(org=employee.org)
        if legal_entity:
            scoped_employees = scoped_employees.filter(primary_legal_entity=legal_entity)

        if not holiday_dates:
            return Response(
                {
                    'range': {
                        'start_date': str(start_date),
                        'end_date': str(end_date),
                    },
                    'legal_entity': str(legal_entity.id) if legal_entity else None,
                    'holiday_days': 0,
                    'holidays': [],
                    'attendance_events_on_holidays': 0,
                    'worklog_entries_on_holidays': 0,
                    'approved_leave_requests_overlapping': 0,
                    'pending_leave_requests_overlapping': 0,
                    'impacted_employees': 0,
                }
            )

        attendance_queryset = AttendanceEvent.objects.filter(
            org=employee.org,
            employee__in=scoped_employees,
            server_ts__date__in=holiday_dates,
        )
        worklog_queryset = WorkLogEntry.objects.filter(
            org=employee.org,
            employee__in=scoped_employees,
            date__in=holiday_dates,
        )
        leave_queryset = LeaveRequest.objects.filter(
            org=employee.org,
            employee__in=scoped_employees,
            start_date__lte=end_date,
            end_date__gte=start_date,
        )

        approved_count = 0
        pending_count = 0
        leave_employee_ids = set()
        for leave_request in leave_queryset.only('employee_id', 'start_date', 'end_date', 'status'):
            overlaps_holiday = any(leave_request.start_date <= day <= leave_request.end_date for day in holiday_dates)
            if not overlaps_holiday:
                continue
            leave_employee_ids.add(str(leave_request.employee_id))
            if leave_request.status == LeaveRequest.Status.APPROVED:
                approved_count += 1
            elif leave_request.status == LeaveRequest.Status.PENDING:
                pending_count += 1

        attendance_employee_ids = set(attendance_queryset.values_list('employee_id', flat=True).distinct())
        worklog_employee_ids = set(worklog_queryset.values_list('employee_id', flat=True).distinct())
        impacted_employee_ids = (
            {str(employee_id) for employee_id in attendance_employee_ids}
            | {str(employee_id) for employee_id in worklog_employee_ids}
            | leave_employee_ids
        )

        return Response(
            {
                'range': {
                    'start_date': str(start_date),
                    'end_date': str(end_date),
                },
                'legal_entity': str(legal_entity.id) if legal_entity else None,
                'holiday_days': len(holiday_dates),
                'holidays': HolidaySerializer(holiday_queryset, many=True).data,
                'attendance_events_on_holidays': attendance_queryset.count(),
                'worklog_entries_on_holidays': worklog_queryset.count(),
                'approved_leave_requests_overlapping': approved_count,
                'pending_leave_requests_overlapping': pending_count,
                'impacted_employees': len(impacted_employee_ids),
            }
        )
