"""Views for HR module."""
from datetime import datetime

from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from drf_spectacular.utils import extend_schema
from decimal import Decimal
from django.db.models import Q, Sum
from django.contrib.auth import get_user_model

from core.models import EmployeeProfile, LegalEntity, Assignment
from core.permissions import IsOrgAdmin, IsManagerOrAdmin, IsITStaffOrManagerOrAdmin, get_fresh_employee_profile
from core.serializers import EmployeeProfileSerializer, LegalEntitySerializer
from leave.models import LeaveType, LeaveBalance, LeaveRequest
from leave.serializers import LeaveTypeSerializer, LeaveBalanceSerializer, LeaveRequestSerializer
from hr.models import UserProvisioning, WeeklyFlight

from .serializers import (
    HRPeopleSerializer,
    HRPeopleUpdateSerializer,
    HRLeaveTypeSerializer,
    HRLeaveBalanceSerializer,
    HRLeaveBalanceAdjustSerializer,
    HRAssignmentSerializer,
    HRAssignmentCreateSerializer,
    HRAssignmentUpdateSerializer,
    HREndAssignmentSerializer,
    HRAssignmentBulkCreateSerializer,
    HRAssignmentBulkResponseSerializer,
    UserProvisioningSerializer,
    CreateUserRequestSerializer,
    ProvisioningApproveSerializer,
    WeeklyFlightSerializer,
    WeeklyFlightListCreateSerializer,
    WeeklyFlightBulkSerializer,
    WeeklyFlightBulkResponseSerializer,
    EmployeeOffboardSerializer,
)
from .services import create_and_send_set_password_invite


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

        # Legal entity filter
        legal_entity = self.request.query_params.get('legal_entity')
        if legal_entity:
            queryset = queryset.filter(primary_legal_entity_id=legal_entity)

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
    List legal entities in the organization (HR/Manager/IT staff).

    IT staff needs this to select a company when creating provisioning requests.
    """
    permission_classes = [IsAuthenticated, IsITStaffOrManagerOrAdmin]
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


class StaffDirectoryListView(generics.ListAPIView):
    """
    Cross-organization staff directory for HR Admins.
    Shows employees across all legal entities within the organization.
    Similar to HRPeopleListView but restricted to HR Admins only.
    """
    permission_classes = [IsAuthenticated, IsOrgAdmin]
    serializer_class = HRPeopleSerializer

    @extend_schema(
        summary='Staff directory (cross-org)',
        description='List all employees across all legal entities (HR Admin only)'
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

        # Legal entity filter
        legal_entity = self.request.query_params.get('legal_entity')
        if legal_entity:
            queryset = queryset.filter(primary_legal_entity_id=legal_entity)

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

        return queryset


class StaffDirectoryDetailView(generics.RetrieveUpdateAPIView):
    """
    Staff directory detail view with editing (HR Admin only).
    """
    permission_classes = [IsAuthenticated, IsOrgAdmin]

    @extend_schema(
        summary='Get staff directory entry',
        description='Get detailed staff directory entry'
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
        summary='Update staff directory entry',
        description='Update employee profile (HR Admin only)'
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

    def get_queryset(self):
        """Restrict leave type detail operations to the requester's organization."""
        employee = self.request.user.employee_profile
        return LeaveType.objects.filter(org=employee.org).order_by('name', 'id')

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
    serializer_class = HRLeaveBalanceSerializer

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
            try:
                year_int = int(year)
            except (ValueError, TypeError):
                return Response(
                    {'error': 'Invalid year parameter. Must be an integer.'},
                    status=status.HTTP_400_BAD_REQUEST
                )
            queryset = queryset.filter(year=year_int)
        else:
            # Default to current year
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
    serializer_class = HRLeaveBalanceSerializer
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

        serializer = HRLeaveBalanceSerializer(balance)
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
        response_serializer = HRLeaveBalanceSerializer(balance)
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


class HRAssignmentListView(generics.ListCreateAPIView):
    """
    List and create assignments (HR/Manager only).
    GET: List assignments with filters
    POST: Create a new assignment
    """
    permission_classes = [IsAuthenticated, IsManagerOrAdmin]

    @extend_schema(
        summary='List assignments (HR)',
        description='Retrieve assignments with optional filters'
    )
    def get_serializer_class(self):
        """Return appropriate serializer based on request method."""
        if self.request.method == 'POST':
            return HRAssignmentCreateSerializer
        return HRAssignmentSerializer

    def get_queryset(self):
        """Filter assignments by org and query parameters."""
        employee = self.request.user.employee_profile
        queryset = Assignment.objects.filter(org=employee.org).select_related(
            'employee__user', 'legal_entity', 'client', 'project', 'site'
        ).order_by('-created_at', '-id')

        # Employee filter
        employee_id = self.request.query_params.get('employee_id')
        if employee_id:
            queryset = queryset.filter(employee_id=employee_id)

        # Client filter
        client_id = self.request.query_params.get('client_id')
        if client_id:
            queryset = queryset.filter(client_id=client_id)

        # Project filter
        project_id = self.request.query_params.get('project_id')
        if project_id:
            queryset = queryset.filter(project_id=project_id)

        # Active status filter
        is_active = self.request.query_params.get('is_active')
        if is_active is not None:
            queryset = queryset.filter(is_active=is_active.lower() == 'true')

        # Search filter (by project name)
        search = self.request.query_params.get('search', '').strip()
        if search:
            queryset = queryset.filter(project__name__icontains=search)

        return queryset

    @extend_schema(
        summary='Create assignment',
        description='Create a new assignment (HR/Manager only)'
    )
    def post(self, request, *args, **kwargs):
        """Create a new assignment and return HRAssignmentSerializer data."""
        serializer = HRAssignmentCreateSerializer(
            data=request.data,
            context={'request': request}
        )
        serializer.is_valid(raise_exception=True)
        assignment = serializer.save()

        # Return the full assignment data
        response_serializer = HRAssignmentSerializer(assignment)
        return Response(response_serializer.data, status=status.HTTP_201_CREATED)


class HRAssignmentDetailView(generics.RetrieveUpdateDestroyAPIView):
    """
    Retrieve, update or delete a specific assignment (HR Admin only).
    """
    permission_classes = [IsAuthenticated, IsOrgAdmin]
    serializer_class = HRAssignmentSerializer
    lookup_field = 'id'

    @extend_schema(
        summary='Get assignment details',
        description='Retrieve details of a specific assignment'
    )
    def get(self, request, *args, **kwargs):
        return super().get(request, *args, **kwargs)

    @extend_schema(
        summary='Update assignment',
        description='Update an existing assignment (HR Admin only)'
    )
    def patch(self, request, *args, **kwargs):
        return super().patch(request, *args, **kwargs)

    @extend_schema(
        summary='Delete assignment',
        description='Delete an assignment (HR Admin only)'
    )
    def delete(self, request, *args, **kwargs):
        return super().delete(request, *args, **kwargs)

    def get_serializer_class(self):
        """Return appropriate serializer based on request method."""
        if self.request.method in ['PUT', 'PATCH']:
            return HRAssignmentUpdateSerializer
        return HRAssignmentSerializer

    def get_queryset(self):
        """Filter assignments by org."""
        employee = self.request.user.employee_profile
        return Assignment.objects.filter(org=employee.org).order_by('-created_at')


class HREndAssignmentView(generics.GenericAPIView):
    """
    End an active assignment (HR Admin only).
    Sets is_active=False and creates an audit log.
    """
    permission_classes = [IsAuthenticated, IsOrgAdmin]
    serializer_class = HREndAssignmentSerializer

    @extend_schema(
        summary='End assignment',
        description='End an active assignment by setting is_active=False (HR Admin only)'
    )
    def post(self, request, id):
        """End an assignment and create audit log."""
        from audit.services import log_action

        hr_employee = request.user.employee_profile

        try:
            assignment = Assignment.objects.get(id=id, org=hr_employee.org)
        except Assignment.DoesNotExist:
            return Response(
                {'error': 'Assignment not found'},
                status=status.HTTP_404_NOT_FOUND
            )

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        # Store old state for audit
        old_state = {
            'is_active': assignment.is_active,
            'end_date': str(assignment.end_date) if assignment.end_date else None
        }

        # Update end_date if provided
        end_date = serializer.validated_data.get('end_date')
        if end_date:
            assignment.end_date = end_date

        # Set is_active to False
        assignment.is_active = False
        assignment.save()

        # Create audit log
        log_action(
            org=hr_employee.org,
            actor=hr_employee,
            action='end_assignment',
            entity_type='Assignment',
            entity_id=assignment.id,
            before=old_state,
            after={
                'is_active': False,
                'end_date': str(assignment.end_date) if assignment.end_date else None,
                'reason': serializer.validated_data.get('reason', '')
            }
        )

        # Return updated assignment
        response_serializer = HRAssignmentSerializer(assignment)
        return Response(response_serializer.data)


class HRAssignmentBulkCreateView(generics.GenericAPIView):
    """
    Bulk create assignments for multiple employees (HR Admin only).
    Creates the same assignment for multiple employees in a single transaction.
    """
    permission_classes = [IsAuthenticated, IsOrgAdmin]
    serializer_class = HRAssignmentBulkCreateSerializer

    @extend_schema(
        summary='Bulk create assignments',
        description='Create the same assignment for multiple employees (HR Admin only)',
        responses={201: HRAssignmentBulkResponseSerializer}
    )
    def post(self, request, *args, **kwargs):
        """Bulk create assignments with transaction support."""
        from django.db import transaction
        from core.models import Client, Project, ClientSite

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        data = serializer.validated_data
        org = request.user.employee_profile.org

        # Validate client and project exist
        try:
            client = Client.objects.get(id=data['client_id'], org=org)
        except Client.DoesNotExist:
            return Response(
                {'error': 'Client not found'},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            project = Project.objects.get(id=data['project_id'], org=org, client=client)
        except Project.DoesNotExist:
            return Response(
                {'error': 'Project not found or does not belong to the specified client'},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Validate site if provided
        site = None
        if data.get('site_id'):
            try:
                site = ClientSite.objects.get(id=data['site_id'], org=org, client=client)
            except ClientSite.DoesNotExist:
                return Response(
                    {'error': 'Site not found or does not belong to the specified client'},
                    status=status.HTTP_400_BAD_REQUEST
                )

        employee_ids = data['employee_ids']
        created_ids = []

        try:
            with transaction.atomic():
                for employee_id in employee_ids:
                    assignment = Assignment.objects.create(
                        org=org,
                        employee_id=employee_id,
                        legal_entity_id=request.user.employee_profile.primary_legal_entity_id,
                        client=client,
                        project=project,
                        site=site,
                        work_area=data.get('work_area'),
                        start_date=data.get('start_date'),
                        end_date=data.get('end_date'),
                        policy=data.get('policy', Assignment.Policy.CAPTURE_ONLY),
                        is_active=True
                    )
                    created_ids.append(assignment.id)

        except Exception as e:
            return Response(
                {'error': f'Failed to create assignments: {str(e)}'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

        # Return created assignment IDs
        response_serializer = HRAssignmentBulkResponseSerializer({
            'created': created_ids,
            'failed': []
        })
        return Response(
            response_serializer.data,
            status=status.HTTP_201_CREATED
        )


class ProvisioningCreateView(generics.GenericAPIView):
    """
    Create a new user provisioning request (HR/IT staff).
    - HR users: Creates active user directly
    - IT users: Creates pending user requiring HR approval
    """
    permission_classes = [IsAuthenticated, IsITStaffOrManagerOrAdmin]
    serializer_class = CreateUserRequestSerializer

    @extend_schema(
        summary='Create user provisioning request',
        description='Create a new user (HR creates active, IT creates pending approval)',
        responses={201: UserProvisioningSerializer}
    )
    def post(self, request, *args, **kwargs):
        """Create user and provisioning record."""
        import secrets
        from audit.services import log_action
        from django.utils import timezone
        from hr.models import UserProvisioning
        from core.models import LegalEntity, Department

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        data = serializer.validated_data
        requester = get_fresh_employee_profile(request.user)
        org = requester.org

        # Determine status based on requester role
        is_it = requester.is_it_staff

        # Create User with random password (user will set via email link)
        User = get_user_model()
        random_password = secrets.token_urlsafe(16)
        user = User.objects.create_user(
            email=data['email'],
            first_name=data['first_name'],
            last_name=data['last_name'],
            birth_date=data.get('birth_date'),
            password=random_password,
            is_active=False,
        )

        # EmployeeProfile is auto-created by signal, get it and update
        legal_entity = LegalEntity.objects.get(id=data['legal_entity_id'])
        department = None
        if data.get('department_id'):
            department = Department.objects.get(id=data['department_id'])

        employee_profile = EmployeeProfile.objects.get(user=user)
        employee_profile.org = org
        employee_profile.primary_legal_entity = legal_entity
        employee_profile.department = department
        employee_profile.role = data.get('role', EmployeeProfile.Role.EMPLOYEE)
        employee_profile.is_it_staff = data.get('is_it_staff', False)
        employee_profile.is_active = False
        employee_profile.save()

        # Determine provisioning status
        if is_it:
            provisioning_status = UserProvisioning.Status.PENDING_HR
        else:
            provisioning_status = UserProvisioning.Status.ACTIVE

        # Create provisioning record
        provisioning = UserProvisioning.objects.create(
            org=org,
            requested_by=requester,
            employee_profile=employee_profile,
            status=provisioning_status,
            notes=data.get('notes', ''),
            approved_by=None if is_it else requester,
            approved_at=timezone.now() if not is_it else None
        )

        # Audit log
        log_action(
            org=org,
            actor=requester,
            action='create_user_provisioning',
            entity_type='UserProvisioning',
            entity_id=provisioning.id,
            before={},
            after={
                'email': user.email,
                'birth_date': user.birth_date.isoformat() if user.birth_date else None,
                'role': employee_profile.role,
                'status': provisioning_status,
                'created_by_it': is_it
            }
        )

        invite_sent = False
        invite_error = None
        if not is_it:
            try:
                create_and_send_set_password_invite(
                    user=user,
                    created_by=requester
                )
                invite_sent = True
            except Exception:
                invite_error = 'Account approved, but invite email failed. Use resend invite.'

        response_serializer = UserProvisioningSerializer(provisioning)
        response_data = response_serializer.data
        if not is_it:
            response_data['invite_sent'] = invite_sent
            if invite_error:
                response_data['invite_error'] = invite_error

        return Response(
            response_data,
            status=status.HTTP_201_CREATED
        )


class ProvisioningPendingListView(generics.ListAPIView):
    """
    List pending provisioning requests for HR approval.
    """
    permission_classes = [IsAuthenticated, IsOrgAdmin]
    serializer_class = UserProvisioningSerializer

    @extend_schema(
        summary='List pending provisioning requests',
        description='List all pending HR approval requests'
    )
    def get_queryset(self):
        employee = self.request.user.employee_profile
        from hr.models import UserProvisioning

        queryset = UserProvisioning.objects.filter(org=employee.org)

        status_filter = (self.request.query_params.get('status') or '').strip().upper()
        valid_statuses = {choice[0] for choice in UserProvisioning.Status.choices}
        if status_filter in valid_statuses:
            queryset = queryset.filter(status=status_filter)
        elif status_filter != 'ALL':
            queryset = queryset.filter(status=UserProvisioning.Status.PENDING_HR)

        return queryset.select_related(
            'requested_by__user',
            'employee_profile__user'
        ).order_by('-created_at')


class ProvisioningMyRequestsView(generics.ListAPIView):
    """
    List provisioning requests created by the current requester.

    This lets IT staff track status changes for users they created without
    granting access to the full HR approval queue.
    """
    permission_classes = [IsAuthenticated, IsITStaffOrManagerOrAdmin]
    serializer_class = UserProvisioningSerializer

    @extend_schema(
        summary='List my provisioning requests',
        description='List provisioning requests created by the current user'
    )
    def get_queryset(self):
        requester = get_fresh_employee_profile(self.request.user)
        queryset = UserProvisioning.objects.filter(
            org=requester.org,
            requested_by=requester
        )

        status_filter = self.request.query_params.get('status')
        valid_statuses = {choice[0] for choice in UserProvisioning.Status.choices}
        if status_filter in valid_statuses:
            queryset = queryset.filter(status=status_filter)

        return queryset.select_related(
            'requested_by__user',
            'employee_profile__user'
        ).order_by('-created_at', '-id')


class ProvisioningResendInviteView(generics.GenericAPIView):
    """Resend password setup invite for an approved provisioning request."""

    permission_classes = [IsAuthenticated, IsOrgAdmin]
    serializer_class = ProvisioningApproveSerializer

    @extend_schema(
        summary='Resend provisioning invite',
        description='Resend password setup invite for an approved user'
    )
    def post(self, request, id):
        from audit.services import log_action
        from hr.models import UserProvisioning

        hr_employee = request.user.employee_profile

        try:
            provisioning = UserProvisioning.objects.select_related('employee_profile__user').get(
                id=id,
                org=hr_employee.org,
                status=UserProvisioning.Status.ACTIVE
            )
        except UserProvisioning.DoesNotExist:
            return Response(
                {'error': 'Approved provisioning request not found'},
                status=status.HTTP_404_NOT_FOUND
            )

        try:
            create_and_send_set_password_invite(
                user=provisioning.employee_profile.user,
                created_by=hr_employee
            )
            invite_sent = True
            invite_error = None
        except Exception:
            invite_sent = False
            invite_error = 'Invite email failed to send. Please verify SMTP configuration.'

        log_action(
            org=hr_employee.org,
            actor=hr_employee,
            action='resend_user_provisioning_invite',
            entity_type='UserProvisioning',
            entity_id=provisioning.id,
            before={},
            after={
                'status': provisioning.status,
                'invite_sent': invite_sent
            }
        )

        if not invite_sent:
            return Response(
                {'error': invite_error},
                status=status.HTTP_503_SERVICE_UNAVAILABLE
            )

        return Response({'message': 'Invite sent successfully'})


class ProvisioningApproveView(generics.GenericAPIView):
    """
    Approve a provisioning request (HR Admin only).
    """
    permission_classes = [IsAuthenticated, IsOrgAdmin]
    serializer_class = ProvisioningApproveSerializer

    @extend_schema(
        summary='Approve provisioning request',
        description='Approve a pending user provisioning request'
    )
    def post(self, request, id):
        """Approve a provisioning request."""
        from audit.services import log_action
        from django.utils import timezone
        from hr.models import UserProvisioning

        hr_employee = request.user.employee_profile

        try:
            provisioning = UserProvisioning.objects.get(
                id=id,
                org=hr_employee.org,
                status=UserProvisioning.Status.PENDING_HR
            )
        except UserProvisioning.DoesNotExist:
            return Response(
                {'error': 'Pending provisioning request not found'},
                status=status.HTTP_404_NOT_FOUND
            )

        # Update status
        provisioning.status = UserProvisioning.Status.ACTIVE
        provisioning.approved_by = hr_employee
        provisioning.approved_at = timezone.now()
        provisioning.save()

        # Keep account inactive until user sets password via invite link.
        user = provisioning.employee_profile.user
        user.is_active = False
        user.save(update_fields=['is_active'])

        provisioning.employee_profile.is_active = False
        provisioning.employee_profile.save(update_fields=['is_active'])

        invite_sent = False
        invite_error = None
        try:
            create_and_send_set_password_invite(
                user=user,
                created_by=hr_employee
            )
            invite_sent = True
        except Exception:
            invite_error = 'Approval succeeded, but invite email failed. Use resend invite.'

        # Audit log
        log_action(
            org=hr_employee.org,
            actor=hr_employee,
            action='approve_user_provisioning',
            entity_type='UserProvisioning',
            entity_id=provisioning.id,
            before={'status': UserProvisioning.Status.PENDING_HR},
            after={
                'status': UserProvisioning.Status.ACTIVE,
                'invite_sent': invite_sent
            }
        )

        response_serializer = UserProvisioningSerializer(provisioning)
        response_data = response_serializer.data
        response_data['invite_sent'] = invite_sent
        if invite_error:
            response_data['invite_error'] = invite_error
        return Response(response_data)


class ProvisioningRejectView(generics.GenericAPIView):
    """
    Reject a provisioning request (HR Admin only).
    """
    permission_classes = [IsAuthenticated, IsOrgAdmin]
    serializer_class = ProvisioningApproveSerializer

    @extend_schema(
        summary='Reject provisioning request',
        description='Reject a pending user provisioning request'
    )
    def post(self, request, id):
        """Reject a provisioning request."""
        from audit.services import log_action
        from django.utils import timezone
        from hr.models import UserProvisioning

        hr_employee = request.user.employee_profile

        try:
            provisioning = UserProvisioning.objects.get(
                id=id,
                org=hr_employee.org,
                status=UserProvisioning.Status.PENDING_HR
            )
        except UserProvisioning.DoesNotExist:
            return Response(
                {'error': 'Pending provisioning request not found'},
                status=status.HTTP_404_NOT_FOUND
            )

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        # Update status
        old_status = provisioning.status
        provisioning.status = UserProvisioning.Status.REJECTED
        provisioning.notes += f"\n\nRejection reason: {serializer.validated_data.get('notes', 'No reason provided')}"
        provisioning.save()

        # Deactivate employee
        provisioning.employee_profile.is_active = False
        provisioning.employee_profile.save()

        # Audit log
        log_action(
            org=hr_employee.org,
            actor=hr_employee,
            action='reject_user_provisioning',
            entity_type='UserProvisioning',
            entity_id=provisioning.id,
            before={'status': old_status},
            after={'status': UserProvisioning.Status.REJECTED}
        )

        response_serializer = UserProvisioningSerializer(provisioning)
        return Response(response_serializer.data)


class WeeklyFlightListView(generics.ListCreateAPIView):
    """
    List and create weekly flight bookings.
    GET: List flights for a specific week
    POST: Create a new flight entry (not typically used - use bulk endpoint)
    """
    permission_classes = [IsAuthenticated, IsOrgAdmin]
    serializer_class = WeeklyFlightSerializer

    @extend_schema(
        summary='List weekly flights',
        description='Retrieve all flight bookings for a specific week'
    )
    def get_serializer_class(self):
        """Return appropriate serializer based on request method."""
        if self.request.method == 'POST':
            return WeeklyFlightListCreateSerializer
        return WeeklyFlightSerializer

    def get_queryset(self):
        """Filter flights by org and week_start."""
        employee = self.request.user.employee_profile
        queryset = WeeklyFlight.objects.filter(org=employee.org).select_related(
            'employee__user'
        ).order_by('employee__user__first_name', 'employee__user__last_name', 'destination')

        # Filter by week_start
        week_start = self.request.query_params.get('week_start')
        if week_start:
            queryset = queryset.filter(week_start=week_start)

        return queryset

    @extend_schema(
        summary='Create weekly flight',
        description='Create a single weekly flight booking'
    )
    def post(self, request, *args, **kwargs):
        """Create a new flight booking for the requester org."""
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        employee = serializer.validated_data['employee']
        flight = serializer.save(
            org=request.user.employee_profile.org,
            employee_name=employee.user.get_full_name(),
        )

        response_serializer = WeeklyFlightSerializer(flight)
        return Response(response_serializer.data, status=status.HTTP_201_CREATED)


class WeeklyFlightDetailView(generics.RetrieveUpdateDestroyAPIView):
    """
    Retrieve, update or delete a specific flight booking.
    """
    permission_classes = [IsAuthenticated, IsOrgAdmin]
    serializer_class = WeeklyFlightSerializer
    lookup_field = 'id'

    def get_queryset(self):
        """Restrict flight detail operations to the requester's organization."""
        employee = self.request.user.employee_profile
        return WeeklyFlight.objects.filter(org=employee.org).select_related('employee__user')

    @extend_schema(
        summary='Get flight details',
        description='Retrieve details of a specific flight booking'
    )
    def get(self, request, *args, **kwargs):
        return super().get(request, *args, **kwargs)

    @extend_schema(
        summary='Update flight',
        description='Update an existing flight booking'
    )
    def patch(self, request, *args, **kwargs):
        return super().patch(request, *args, **kwargs)

    @extend_schema(
        summary='Delete flight',
        description='Delete a flight booking'
    )
    def delete(self, request, *args, **kwargs):
        return super().delete(request, *args, **kwargs)


class WeeklyFlightBulkView(generics.GenericAPIView):
    """
    Bulk save weekly flight bookings for a specific week.
    Replaces all flights for the week with the provided list.
    """
    permission_classes = [IsAuthenticated, IsOrgAdmin]
    serializer_class = WeeklyFlightBulkSerializer

    @extend_schema(
        summary='Bulk save weekly flights',
        description='Save all flight bookings for a specific week (replaces existing)',
        responses={201: WeeklyFlightBulkResponseSerializer}
    )
    def post(self, request, *args, **kwargs):
        """Bulk save flights for a week."""
        from django.db import transaction
        from audit.services import log_action

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        data = serializer.validated_data
        org = request.user.employee_profile.org
        week_start = data['week_start']
        flights_data = data['flights']

        try:
            with transaction.atomic():
                # Delete existing flights for this week/org
                deleted_count = WeeklyFlight.objects.filter(
                    org=org,
                    week_start=week_start
                ).delete()[0]

                # Create new flights
                created_flights = []
                for flight_data in flights_data:
                    flight = WeeklyFlight.objects.create(
                        org=org,
                        week_start=week_start,
                        employee=flight_data['employee'],
                        employee_name=flight_data['employee'].user.get_full_name(),
                        destination=flight_data['destination'],
                        cost=flight_data['cost']
                    )
                    created_flights.append(flight)

                # Audit log
                # Audit logs require a non-null UUID entity_id. For bulk operations,
                # use the first created flight when available, otherwise fall back to org.
                log_entity_type = 'WeeklyFlight' if created_flights else 'Org'
                log_entity_id = created_flights[0].id if created_flights else org.id
                log_action(
                    org=org,
                    actor=request.user.employee_profile,
                    action='bulk_save_weekly_flights',
                    entity_type=log_entity_type,
                    entity_id=log_entity_id,
                    before={'deleted_count': deleted_count},
                    after={
                        'week_start': str(week_start),
                        'created_count': len(created_flights),
                        'created_ids': [str(f.id) for f in created_flights],
                    }
                )

        except Exception as e:
            return Response(
                {'error': f'Failed to save flights: {str(e)}'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

        # Return the saved flights. Pass model instances directly to avoid
        # double-serializing nested relation fields.
        return Response(
            WeeklyFlightBulkResponseSerializer({
                'week_start': week_start,
                'flights': created_flights,
            }).data,
            status=status.HTTP_201_CREATED
        )


class EmployeeOffboardView(generics.GenericAPIView):
    """
    Offboard an employee (HR Admin only).
    Records exit information and marks employee as inactive.
    """
    permission_classes = [IsAuthenticated, IsOrgAdmin]
    serializer_class = EmployeeOffboardSerializer

    @extend_schema(
        summary='Offboard employee',
        description='Record employee exit information and mark as inactive'
    )
    def post(self, request, id):
        """Offboard an employee by recording exit details."""
        from audit.services import log_action

        hr_employee = request.user.employee_profile

        try:
            person = EmployeeProfile.objects.get(id=id, org=hr_employee.org)
        except EmployeeProfile.DoesNotExist:
            return Response(
                {'error': 'Employee not found'},
                status=status.HTTP_404_NOT_FOUND
            )

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        data = serializer.validated_data

        # Store old state for audit
        old_state = {
            'is_active': person.is_active,
            'exit_date': str(person.exit_date) if person.exit_date else None,
            'exit_reason': person.exit_reason
        }

        # Update employee profile with exit information
        person.exit_date = data['exit_date']
        person.exit_reason = data.get('exit_reason_other') if data.get('exit_reason') == 'OTHER' else data.get('exit_reason')
        person.property_retrieved = data['property_retrieved']
        person.property_notes = data.get('property_notes', '')
        person.is_active = False
        person.save()

        # Audit log
        log_action(
            org=hr_employee.org,
            actor=hr_employee,
            action='offboard_employee',
            entity_type='EmployeeProfile',
            entity_id=person.id,
            before=old_state,
            after={
                'is_active': False,
                'exit_date': str(person.exit_date),
                'exit_reason': person.exit_reason,
                'property_retrieved': person.property_retrieved
            }
        )

        # Return updated employee
        response_serializer = HRPeopleSerializer(person)
        return Response(response_serializer.data)
