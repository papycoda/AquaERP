from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from drf_spectacular.utils import extend_schema
from .models import Holiday
from .serializers import HolidaySerializer, HolidayOverrideSerializer
from core.permissions import IsOrgAdmin, get_fresh_employee_profile


class HolidayListView(generics.ListAPIView):
    """
    List holidays for the org.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = HolidaySerializer
    @extend_schema(
        summary='List holidays',
        description='Retrieve holidays for the organization, optionally filtered by year'
    )
    def get_queryset(self):
        employee = get_fresh_employee_profile(self.request.user)
        if not employee:
            return Holiday.objects.none()
        queryset = Holiday.objects.filter(org=employee.org)

        year = self.request.query_params.get('year')
        if year:
            try:
                queryset = queryset.filter(date__year=int(year))
            except ValueError:
                pass

        return queryset.order_by('date')


class HolidayDetailView(generics.RetrieveAPIView):
    """
    Get specific holiday by ID.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = HolidaySerializer
    lookup_field = 'id'

    @extend_schema(
        summary='Get holiday details',
        description='Retrieve specific holiday by ID'
    )
    def get_queryset(self):
        employee = get_fresh_employee_profile(self.request.user)
        if not employee:
            return Holiday.objects.none()
        return Holiday.objects.filter(org=employee.org)


class HolidayOverrideView(generics.CreateAPIView):
    """
    Create or override holiday (admin only).
    """
    permission_classes = [IsAuthenticated, IsOrgAdmin]
    serializer_class = HolidayOverrideSerializer

    @extend_schema(
        summary='Create/override holiday',
        description='Create a new holiday or override existing (admin only)'
    )
    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        employee = get_fresh_employee_profile(request.user)
        if not employee:
            return Response(
                {'error': 'You are not authorized to override holidays'},
                status=status.HTTP_403_FORBIDDEN
            )
        org = employee.org

        # Check if holiday already exists
        existing = Holiday.objects.filter(
            org=org,
            date=serializer.validated_data['date'],
            name=serializer.validated_data['name'],
            country_code=serializer.validated_data.get('country_code', 'NG')
        ).first()

        if existing:
            # Update existing
            for key, value in serializer.validated_data.items():
                setattr(existing, key, value)
            existing.save()
            response_serializer = HolidaySerializer(existing)
            return Response(response_serializer.data)

        # Create new
        serializer.validated_data['org'] = org
        holiday = serializer.save()

        response_serializer = HolidaySerializer(holiday)
        return Response(response_serializer.data, status=status.HTTP_201_CREATED)
