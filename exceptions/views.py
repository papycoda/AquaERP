from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from drf_spectacular.utils import extend_schema
from .models import ExceptionFlag
from .serializers import ExceptionFlagSerializer, ExceptionResolveSerializer
from .services import list_manager_exceptions, resolve_exception
from core.permissions import IsManagerOrAdmin, get_fresh_employee_profile


class ExceptionListView(generics.ListAPIView):
    """
    List exceptions (own or team's if manager).
    """
    permission_classes = [IsAuthenticated]
    serializer_class = ExceptionFlagSerializer
    pagination_class = None

    @extend_schema(
        summary='List exceptions',
        description='Retrieve exceptions (own or team if manager), optionally filtered by status'
    )
    def get_queryset(self):
        employee = get_fresh_employee_profile(self.request.user)
        if not employee:
            return ExceptionFlag.objects.none()

        # Managers can see their team's exceptions
        if employee.role == employee.Role.MANAGER or employee.role == employee.Role.ADMIN:
            queryset = list_manager_exceptions(employee)
        else:
            # Employees see only their own exceptions
            queryset = ExceptionFlag.objects.filter(
                org=employee.org,
                employee=employee
            )

        # Filter by status if provided
        status_param = self.request.query_params.get('status')
        if status_param:
            queryset = queryset.filter(status=status_param)

        return queryset.select_related('employee__user', 'manager__user', 'resolved_by__user').order_by('-id')


class ExceptionDetailView(generics.RetrieveAPIView):
    """
    Get specific exception by ID.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = ExceptionFlagSerializer
    lookup_field = 'id'

    @extend_schema(
        summary='Get exception details',
        description='Retrieve specific exception by ID'
    )
    def get(self, request, id):
        employee = get_fresh_employee_profile(request.user)
        if not employee:
            return Response(
                {'error': 'You are not authorized to view this exception'},
                status=status.HTTP_403_FORBIDDEN
            )
        try:
            flag = ExceptionFlag.objects.get(id=id, org=employee.org)
        except ExceptionFlag.DoesNotExist:
            return Response(
                {'error': 'Exception not found'},
                status=status.HTTP_404_NOT_FOUND
            )

        is_self = flag.employee == employee
        is_manager = flag.employee.manager == employee
        is_admin = employee.role == employee.Role.ADMIN
        if not (is_self or is_manager or is_admin):
            return Response(
                {'error': 'You are not authorized to view this exception'},
                status=status.HTTP_403_FORBIDDEN
            )

        serializer = ExceptionFlagSerializer(flag)
        return Response(serializer.data)


class ExceptionResolveView(generics.GenericAPIView):
    """
    Resolve exception (manager only).
    """
    permission_classes = [IsAuthenticated, IsManagerOrAdmin]

    @extend_schema(
        summary='Resolve exception',
        description='Resolve an open exception (manager only)'
    )
    def post(self, request, id):
        serializer = ExceptionResolveSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        resolver = get_fresh_employee_profile(request.user)
        if not resolver:
            return Response(
                {'error': 'You are not authorized to resolve this exception'},
                status=status.HTTP_403_FORBIDDEN
            )

        try:
            flag = ExceptionFlag.objects.get(id=id, org=resolver.org)
        except ExceptionFlag.DoesNotExist:
            return Response(
                {'error': 'Exception not found'},
                status=status.HTTP_404_NOT_FOUND
            )

        if flag.status != ExceptionFlag.Status.OPEN:
            return Response(
                {'error': 'Only open exceptions can be resolved'},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Check if resolver is manager of employee
        if flag.employee.manager != resolver:
            return Response(
                {'error': 'You are not authorized to resolve this exception'},
                status=status.HTTP_403_FORBIDDEN
            )

        flag = resolve_exception(
            flag=flag,
            resolver=resolver,
            note=serializer.validated_data.get('note')
        )

        response_serializer = ExceptionFlagSerializer(flag)
        return Response(response_serializer.data)
