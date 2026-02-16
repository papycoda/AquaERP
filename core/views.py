from rest_framework import generics, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.authtoken.models import Token
from rest_framework.throttling import AnonRateThrottle
from drf_spectacular.utils import extend_schema
from django.contrib.auth import authenticate
from .models import Client, Project, ClientSite, Assignment
from .auth_provisioning import ensure_user_employee_profile
from .serializers import (
    UserSerializer, CurrentUserSerializer, AssignmentDetailSerializer,
    ClientSerializer, ProjectSerializer, ClientSiteSerializer
)


class LoginRateThrottle(AnonRateThrottle):
    scope = 'login'


class AuthLoginView(generics.GenericAPIView):
    """
    Login endpoint to authenticate user and return token.
    """
    permission_classes = [AllowAny]
    serializer_class = UserSerializer
    throttle_classes = [LoginRateThrottle]

    @extend_schema(
        summary='User login',
        description='Authenticate with email and password, returns auth token'
    )
    def post(self, request):
        email = request.data.get('email')
        password = request.data.get('password')

        if not email or not password:
            return Response(
                {'error': 'Email and password are required'},
                status=status.HTTP_400_BAD_REQUEST
            )

        user = authenticate(request, username=email, password=password)

        if not user:
            return Response(
                {'error': 'Invalid credentials'},
                status=status.HTTP_401_UNAUTHORIZED
            )

        if not user.is_active:
            return Response(
                {'error': 'User account is disabled'},
                status=status.HTTP_403_FORBIDDEN
            )

        ensure_user_employee_profile(user)

        token, created = Token.objects.get_or_create(user=user)
        serializer = CurrentUserSerializer(user)

        return Response({
            'token': token.key,
            'user': serializer.data
        })


class AuthLogoutView(generics.GenericAPIView):
    """
    Logout endpoint to delete token.
    """
    permission_classes = [IsAuthenticated]

    @extend_schema(
        summary='User logout',
        description='Delete the current auth token'
    )
    def post(self, request):
        try:
            request.user.auth_token.delete()
        except Token.DoesNotExist:
            pass

        return Response({'message': 'Logged out successfully'})


class CurrentUserView(generics.RetrieveAPIView):
    """
    Get current user details.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = CurrentUserSerializer

    @extend_schema(
        summary='Get current user',
        description='Retrieve current authenticated user details'
    )
    def get(self, request):
        ensure_user_employee_profile(request.user)
        serializer = self.get_serializer(request.user)
        return Response(serializer.data)


class ActiveAssignmentListView(generics.ListAPIView):
    """
    List active assignments for current employee.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = AssignmentDetailSerializer
    pagination_class = None

    @extend_schema(
        summary='Get active assignments',
        description='Retrieve all active assignments for current employee'
    )
    def get_queryset(self):
        employee = self.request.user.employee_profile
        return Assignment.objects.filter(
            org=employee.org,
            employee=employee,
            is_active=True
        ).select_related('employee__user', 'project', 'client', 'site', 'legal_entity').order_by('id')


class ClientListView(generics.ListAPIView):
    """
    List all clients for the org.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = ClientSerializer
    pagination_class = None

    @extend_schema(
        summary='List clients',
        description='Retrieve all clients for the organization'
    )
    def get_queryset(self):
        employee = self.request.user.employee_profile
        return Client.objects.filter(org=employee.org).order_by('name', 'id')


class ProjectListView(generics.ListAPIView):
    """
    List projects, optionally filtered by client.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = ProjectSerializer
    pagination_class = None

    @extend_schema(
        summary='List projects',
        description='Retrieve projects, optionally filtered by client_id'
    )
    def get_queryset(self):
        employee = self.request.user.employee_profile
        queryset = Project.objects.filter(org=employee.org)

        client_id = self.request.query_params.get('client_id')
        if client_id:
            queryset = queryset.filter(client_id=client_id)

        return queryset.select_related('client').order_by('name', 'id')


class ClientSiteListView(generics.ListAPIView):
    """
    List client sites, optionally filtered by client.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = ClientSiteSerializer
    pagination_class = None

    @extend_schema(
        summary='List client sites',
        description='Retrieve client sites, optionally filtered by client_id'
    )
    def get_queryset(self):
        employee = self.request.user.employee_profile
        queryset = ClientSite.objects.filter(org=employee.org)

        client_id = self.request.query_params.get('client_id')
        if client_id:
            queryset = queryset.filter(client_id=client_id)

        return queryset.select_related('client').order_by('name', 'id')
