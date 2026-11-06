from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from drf_spectacular.utils import extend_schema
from .models import ExceptionFlag
from .serializers import ExceptionFlagSerializer, ExceptionResolveSerializer
from .services import list_manager_exceptions, resolve_exception
from core.permissions import IsManagerOrAdmin
from core.mixins import EmployeeRequiredMixin


class ExceptionListView(EmployeeRequiredMixin, generics.ListAPIView):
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
        if getattr(self, 'swagger_fake_view', False):
            return ExceptionFlag.objects.none()

        # self.employee is guaranteed to be non-None due to EmployeeRequiredMixin
        # Managers can see their team's exceptions
        if self.employee.role == self.employee.Role.MANAGER or self.employee.role == self.employee.Role.ADMIN:
            queryset = list_manager_exceptions(self.employee)
        else:
            # Employees see only their own exceptions
            queryset = ExceptionFlag.objects.filter(
                org=self.employee.org,
                employee=self.employee
            )

        # Filter by status if provided
        status_param = self.request.query_params.get('status')
        if status_param:
            queryset = queryset.filter(status=status_param)

        return queryset.select_related('employee__user', 'manager__user', 'resolved_by__user').order_by('-id')


class ExceptionDetailView(EmployeeRequiredMixin, generics.RetrieveAPIView):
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
        # self.employee is guaranteed to be non-None due to EmployeeRequiredMixin
        try:
            flag = ExceptionFlag.objects.get(id=id, org=self.employee.org)
        except ExceptionFlag.DoesNotExist:
            return Response(
                {'error': 'Exception not found'},
                status=status.HTTP_404_NOT_FOUND
            )

        is_self = flag.employee == self.employee
        is_manager = flag.employee.manager == self.employee
        is_admin = self.employee.role == self.employee.Role.ADMIN
        if not (is_self or is_manager or is_admin):
            return Response(
                {'error': 'You are not authorized to view this exception'},
                status=status.HTTP_403_FORBIDDEN
            )

        serializer = ExceptionFlagSerializer(flag)
        return Response(serializer.data)


class ExceptionResolveView(EmployeeRequiredMixin, generics.GenericAPIView):
    """
    Resolve exception (manager only).
    """
    permission_classes = [IsAuthenticated, IsManagerOrAdmin]
    serializer_class = ExceptionResolveSerializer

    @extend_schema(
        summary='Resolve exception',
        description='Resolve an open exception (manager only)',
        request=ExceptionResolveSerializer,
        responses={200: ExceptionFlagSerializer},
    )
    def post(self, request, id):
        serializer = ExceptionResolveSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        # self.employee is guaranteed to be non-None due to EmployeeRequiredMixin
        resolver = self.employee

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
