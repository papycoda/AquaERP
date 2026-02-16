"""Views for HR module."""
from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from drf_spectacular.utils import extend_schema
from decimal import Decimal
from django.db.models import Q, Sum, F
from django.utils import timezone

from core.models import EmployeeProfile, LegalEntity
from core.permissions import IsOrgAdmin, IsManagerOrAdmin
from core.serializers import EmployeeProfileSerializer, LegalEntitySerializer
from leave.models import LeaveType, LeaveBalance, LeaveRequest
from leave.serializers import LeaveTypeSerializer, LeaveBalanceSerializer, LeaveRequestSerializer

from .serializers import (
    HRPeopleSerializer,
    HRPeopleUpdateSerializer,
    HRLeaveTypeSerializer,
    HRLeaveBalanceDetailSerializer,
    HRLeaveBalanceAdjustSerializer,
)


class HRPeopleListView(generics.ListAPIView):
    """
    List all people in the organization (HR/Manager only).
    Supports search by name, email, department, and role filtering.
    """
    permission_classes = [IsAuthenticated, IsManagerOrAdmin]
    serializer_class = HRPeopleSerializer

    @extend_schema(
        summary='List people directory',
        description='Retrieve all employees in the organization with optional filters'
    )
    def get_queryset(self):
        employee = self.request.user.employee_profile
        queryset = EmployeeProfile.objects.filter(
            org=employee.org
        ).select_related(
            'user', 'department', 'primary_legal_entity', 'manager__user'
        ).order_by('user__first_name', 'user__last_name', 'id')

        # Search parameter
        search = self.request.query_params.get('search', '').strip()
        if search:
            queryset = queryset.filter(
                Q(user__first_name__icontains=search) |
                Q(user__last_name__icontains=search) |
                Q(user__email__icontains=search)
            )

        # Department filter
        department = self.request.query_params.get('department')
        if department:
            queryset = queryset.filter(department_id=department)

        # Role filter
        role = self.request.query_params.get('role')
        if role:
            queryset = queryset.filter(role=role)

        # Active status filter
        is_active = self.request.query_params.get('is_active')
        if is_active is not None:
            queryset = queryset.filter(is_active=is_active.lower() == 'true')

        # Manager filter
        manager_id = self.request.query_params.get('manager_id')
        if manager_id:
            queryset = queryset.filter(manager_id=manager_id)

        return queryset


class HRLegalEntityListView(generics.ListAPIView):
    """
    List legal entities in the organization (HR/Manager).
    """
    permission_classes = [IsAuthenticated, IsManagerOrAdmin]
    serializer_class = LegalEntitySerializer
    pagination_class = None

    @extend_schema(
        summary='List legal entities',
        description='Retrieve legal entities for the organization'
    )
    def get_queryset(self):
        employee = self.request.user.employee_profile
        return LegalEntity.objects.filter(org=employee.org).order_by('name', 'id')


class HRPeopleDetailView(generics.RetrieveUpdateAPIView):
    """
    Retrieve or update a specific person's profile (HR only).
    """
    permission_classes = [IsAuthenticated, IsOrgAdmin]

    @extend_schema(
        summary='Get person details',
        description='Retrieve detailed information about a specific employee'
    )
    def get(self, request, id):
        """Get person details by ID."""
        employee = request.user.employee_profile

        try:
            person = EmployeeProfile.objects.get(id=id, org=employee.org)
        except EmployeeProfile.DoesNotExist:
            return Response(
                {'error': 'Employee not found'},
                status=status.HTTP_404_NOT_FOUND
            )

        serializer = HRPeopleSerializer(person)
        return Response(serializer.data)

    @extend_schema(
        summary='Update person profile',
        description='Update an employee profile (HR Admin only)'
    )
    def patch(self, request, id):
        """Update person details by ID."""
        employee = request.user.employee_profile

        try:
            person = EmployeeProfile.objects.get(id=id, org=employee.org)
        except EmployeeProfile.DoesNotExist:
            return Response(
                {'error': 'Employee not found'},
                status=status.HTTP_404_NOT_FOUND
            )

        serializer = HRPeopleUpdateSerializer(person, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated_person = serializer.save()

        response_serializer = HRPeopleSerializer(updated_person)
        return Response(response_serializer.data)


class HRLeaveTypeListView(generics.ListAPIView):
    """
    List all leave types for the org (HR view with additional fields).
    """
    permission_classes = [IsAuthenticated, IsManagerOrAdmin]
    serializer_class = HRLeaveTypeSerializer
    pagination_class = None

    @extend_schema(
        summary='List leave types (HR)',
        description='Retrieve all leave types with extended fields for HR management'
    )
    def get_queryset(self):
        employee = self.request.user.employee_profile
        return LeaveType.objects.filter(org=employee.org).order_by('name', 'id')


class HRLeaveTypeCreateView(generics.CreateAPIView):
    """
    Create a new leave type (HR Admin only).
    """
    permission_classes = [IsAuthenticated, IsOrgAdmin]
    serializer_class = HRLeaveTypeSerializer

    @extend_schema(
        summary='Create leave type',
        description='Create a new leave type for the organization (HR Admin only)'
    )
    def post(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        leave_type = serializer.save()
        return Response(
            HRLeaveTypeSerializer(leave_type).data,
            status=status.HTTP_201_CREATED
        )


class HRLeaveTypeDetailView(generics.RetrieveUpdateDestroyAPIView):
    """
    Retrieve, update or delete a leave type (HR Admin only).
    """
    permission_classes = [IsAuthenticated, IsOrgAdmin]
    serializer_class = HRLeaveTypeSerializer
    lookup_field = 'id'
    queryset = LeaveType.objects.all()

    @extend_schema(
        summary='Get leave type details',
        description='Retrieve details of a specific leave type'
    )
    def get(self, request, *args, **kwargs):
        return super().get(request, *args, **kwargs)

    @extend_schema(
        summary='Update leave type',
        description='Update an existing leave type (HR Admin only)'
    )
    def patch(self, request, *args, **kwargs):
        return super().patch(request, *args, **kwargs)

    @extend_schema(
        summary='Delete leave type',
        description='Delete a leave type (HR Admin only)'
    )
    def delete(self, request, *args, **kwargs):
        return super().delete(request, *args, **kwargs)


class HRLeaveBalanceListView(generics.ListAPIView):
    """
    List all leave balances in the organization (HR only).
    """
    permission_classes = [IsAuthenticated, IsManagerOrAdmin]
    serializer_class = HRLeaveBalanceDetailSerializer

    @extend_schema(
        summary='List all leave balances (HR)',
        description='Retrieve leave balances for all employees with computed fields'
    )
    def get_queryset(self):
        employee = self.request.user.employee_profile
        queryset = LeaveBalance.objects.filter(org=employee.org).select_related(
            'employee__user', 'leave_type'
        ).order_by('year', 'leave_type__name', 'employee__user__last_name')

        # Year filter
        year = self.request.query_params.get('year')
        if year:
            queryset = queryset.filter(year=int(year))
        else:
            # Default to current year
            from datetime import datetime
            queryset = queryset.filter(year=datetime.now().year)

        # Employee filter
        employee_id = self.request.query_params.get('employee_id')
        if employee_id:
            queryset = queryset.filter(employee_id=employee_id)

        # Leave type filter
        leave_type_id = self.request.query_params.get('leave_type_id')
        if leave_type_id:
            queryset = queryset.filter(leave_type_id=leave_type_id)

        return queryset


class HRLeaveBalanceDetailView(generics.RetrieveAPIView):
    """
    Retrieve detailed leave balance for a specific employee and type (HR only).
    """
    permission_classes = [IsAuthenticated, IsManagerOrAdmin]
    serializer_class = HRLeaveBalanceDetailSerializer
    lookup_field = 'id'

    @extend_schema(
        summary='Get leave balance details',
        description='Retrieve detailed leave balance with computed used/pending/available'
    )
    def get(self, request, id):
        """Get leave balance details by ID."""
        employee = request.user.employee_profile

        try:
            balance = LeaveBalance.objects.get(id=id, org=employee.org)
        except LeaveBalance.DoesNotExist:
            return Response(
                {'error': 'Leave balance not found'},
                status=status.HTTP_404_NOT_FOUND
            )

        serializer = HRLeaveBalanceDetailSerializer(balance)
        return Response(serializer.data)


class HRLeaveBalanceAdjustView(generics.GenericAPIView):
    """
    Adjust leave balance for an employee (HR Admin only).
    """
    permission_classes = [IsAuthenticated, IsOrgAdmin]
    serializer_class = HRLeaveBalanceAdjustSerializer

    @extend_schema(
        summary='Adjust leave balance',
        description='Adjust an employee leave balance (add or subtract days) - HR Admin only'
    )
    def post(self, request, id):
        """Adjust leave balance."""
        from audit.services import log_action

        hr_employee = request.user.employee_profile

        try:
            balance = LeaveBalance.objects.get(id=id, org=hr_employee.org)
        except LeaveBalance.DoesNotExist:
            return Response(
                {'error': 'Leave balance not found'},
                status=status.HTTP_404_NOT_FOUND
            )

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        amount = serializer.validated_data['amount']
        reason = serializer.validated_data['reason']

        # Store old balance for audit
        old_balance = balance.balance_days

        # Apply adjustment
        new_balance = balance.balance_days + Decimal(str(amount))

        # Ensure balance doesn't go negative
        if new_balance < 0:
            return Response(
                {'error': f'Adjustment would result in negative balance. Current: {balance.balance_days}, Adjustment: {amount}'},
                status=status.HTTP_400_BAD_REQUEST
            )

        balance.balance_days = new_balance
        balance.save()

        # Create audit log
        log_action(
            org=hr_employee.org,
            actor=hr_employee,
            action='adjust_leave_balance',
            entity_type='LeaveBalance',
            entity_id=balance.id,
            before={'balance_days': str(old_balance)},
            after={
                'balance_days': str(balance.balance_days),
                'adjustment': str(amount),
                'reason': reason
            }
        )

        # Return updated balance
        response_serializer = HRLeaveBalanceDetailSerializer(balance)
        return Response(response_serializer.data)


class HRLeaveRequestListView(generics.ListAPIView):
    """
    List all leave requests in the organization (HR view).
    """
    permission_classes = [IsAuthenticated, IsManagerOrAdmin]
    serializer_class = LeaveRequestSerializer

    @extend_schema(
        summary='List all leave requests (HR)',
        description='Retrieve all leave requests across the organization'
    )
    def get_queryset(self):
        employee = self.request.user.employee_profile
        queryset = LeaveRequest.objects.filter(org=employee.org).select_related(
            'employee__user', 'leave_type', 'approver__user'
        ).order_by('-start_date', '-id')

        # Status filter
        req_status = self.request.query_params.get('status')
        if req_status:
            queryset = queryset.filter(status=req_status)

        # Employee filter
        employee_id = self.request.query_params.get('employee_id')
        if employee_id:
            queryset = queryset.filter(employee_id=employee_id)

        # Leave type filter
        leave_type_id = self.request.query_params.get('leave_type_id')
        if leave_type_id:
            queryset = queryset.filter(leave_type_id=leave_type_id)

        # Date range filter
        start_date_from = self.request.query_params.get('start_date_from')
        start_date_to = self.request.query_params.get('start_date_to')
        if start_date_from:
            queryset = queryset.filter(start_date__gte=start_date_from)
        if start_date_to:
            queryset = queryset.filter(start_date__lte=start_date_to)

        return queryset
