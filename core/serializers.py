from django.db import transaction
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from .models import Org, LegalEntity, Department, User, EmployeeProfile, Client, Project, Task, ClientSite, Assignment
from .permissions import get_fresh_employee_profile


class EmptySerializer(serializers.Serializer):
    """Serializer for endpoints without a request body."""


class MessageResponseSerializer(serializers.Serializer):
    message = serializers.CharField()


class ErrorResponseSerializer(serializers.Serializer):
    error = serializers.CharField()


class OrgSerializer(serializers.ModelSerializer):
    class Meta:
        model = Org
        fields = ['id', 'name', 'created_at', 'updated_at']
        read_only_fields = ['id', 'created_at', 'updated_at']


class LegalEntitySerializer(serializers.ModelSerializer):
    class Meta:
        model = LegalEntity
        fields = ['id', 'org', 'name', 'code', 'created_at', 'updated_at']
        read_only_fields = ['id', 'created_at', 'updated_at']


class DepartmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Department
        fields = ['id', 'org', 'legal_entity', 'name']
        read_only_fields = ['id']


class UserSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(source='get_full_name', read_only=True)

    class Meta:
        model = User
        fields = ['id', 'email', 'first_name', 'last_name', 'full_name', 'birth_date', 'is_active']
        read_only_fields = ['id']
        extra_kwargs = {
            'password': {'write_only': True}
        }


class UserRegistrationSerializer(serializers.ModelSerializer):
    password2 = serializers.CharField(write_only=True)

    class Meta:
        model = User
        fields = ['email', 'first_name', 'last_name', 'password', 'password2']

    def validate(self, attrs):
        if attrs['password'] != attrs['password2']:
            raise serializers.ValidationError("Passwords do not match")
        return attrs

    def create(self, validated_data):
        validated_data.pop('password2')
        user = User.objects.create_user(**validated_data)
        return user


class SetPasswordSerializer(serializers.Serializer):
    """Serializer for setting password using a one-time invite token."""

    token = serializers.CharField(required=True)
    password = serializers.CharField(required=True, write_only=True, trim_whitespace=False)
    password2 = serializers.CharField(required=True, write_only=True, trim_whitespace=False)

    def validate(self, attrs):
        if attrs['password'] != attrs['password2']:
            raise serializers.ValidationError({'password2': 'Passwords do not match'})

        try:
            validate_password(attrs['password'])
        except DjangoValidationError as exc:
            raise serializers.ValidationError({'password': list(exc.messages)})

        return attrs


class TeamMemberStatusSerializer(serializers.Serializer):
    id = serializers.CharField()
    name = serializers.CharField()
    avatar_url = serializers.CharField(allow_null=True)
    status = serializers.CharField()
    clocked_in_at = serializers.DateTimeField(allow_null=True)
    clocked_out_at = serializers.DateTimeField(allow_null=True)
    minutes_worked = serializers.IntegerField()
    on_break = serializers.BooleanField()
    has_unsubmitted_timesheet = serializers.BooleanField()
    pending_leave_requests = serializers.IntegerField()


class TeamStatusSummarySerializer(serializers.Serializer):
    total_team_members = serializers.IntegerField()
    present_today = serializers.IntegerField()
    absent_today = serializers.IntegerField()
    on_leave = serializers.IntegerField()
    unsubmitted_timesheets = serializers.IntegerField()


class ManagerTeamStatusSerializer(serializers.Serializer):
    date = serializers.DateField()
    team_members = TeamMemberStatusSerializer(many=True)
    summary = TeamStatusSummarySerializer()


class EmployeeProfileSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)
    user_id = serializers.UUIDField(write_only=True)
    manager_name = serializers.CharField(source='manager.user.get_full_name', read_only=True)
    legal_entity_name = serializers.CharField(source='primary_legal_entity.name', read_only=True)
    department_name = serializers.CharField(source='department.name', read_only=True)

    class Meta:
        model = EmployeeProfile
        fields = [
            'id', 'org', 'user', 'user_id', 'primary_legal_entity', 'legal_entity_name',
            'department', 'department_name', 'manager', 'manager_name', 'role',
            'is_it_staff', 'is_active', 'onboarding_status', 'exit_date', 'exit_reason',
            'property_retrieved', 'property_notes', 'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']


class CurrentUserEmployeeProfileSerializer(serializers.ModelSerializer):
    user_id = serializers.UUIDField(read_only=True)
    manager_name = serializers.CharField(source='manager.user.get_full_name', read_only=True)
    legal_entity_name = serializers.CharField(source='primary_legal_entity.name', read_only=True)
    department_name = serializers.CharField(source='department.name', read_only=True)

    class Meta:
        model = EmployeeProfile
        fields = [
            'id', 'org', 'user_id', 'primary_legal_entity', 'legal_entity_name',
            'department', 'department_name', 'manager', 'manager_name', 'role',
            'is_it_staff', 'is_active', 'onboarding_status', 'exit_date', 'exit_reason',
            'property_retrieved', 'property_notes', 'created_at', 'updated_at'
        ]
        read_only_fields = fields


class CurrentUserSerializer(serializers.ModelSerializer):
    employee_profile = CurrentUserEmployeeProfileSerializer(read_only=True)

    class Meta:
        model = User
        fields = ['id', 'email', 'first_name', 'last_name', 'employee_profile']


class ClientSerializer(serializers.ModelSerializer):
    class Meta:
        model = Client
        fields = ['id', 'org', 'name', 'created_at', 'updated_at']
        read_only_fields = ['id', 'created_at', 'updated_at']


class ClientCreateUpdateSerializer(serializers.ModelSerializer):
    initial_project_name = serializers.CharField(
        write_only=True,
        required=False,
        allow_blank=True,
    )
    initial_site_name = serializers.CharField(
        write_only=True,
        required=False,
        allow_blank=True,
    )
    initial_site_address = serializers.CharField(
        write_only=True,
        required=False,
        allow_blank=True,
        allow_null=True,
    )
    initial_site_lat = serializers.DecimalField(
        max_digits=10,
        decimal_places=7,
        write_only=True,
        required=False,
        allow_null=True,
    )
    initial_site_lng = serializers.DecimalField(
        max_digits=10,
        decimal_places=7,
        write_only=True,
        required=False,
        allow_null=True,
    )
    initial_site_radius_m = serializers.IntegerField(
        write_only=True,
        required=False,
        min_value=1,
        max_value=5000,
    )

    class Meta:
        model = Client
        fields = [
            'name',
            'initial_project_name',
            'initial_site_name',
            'initial_site_address',
            'initial_site_lat',
            'initial_site_lng',
            'initial_site_radius_m',
        ]

    def validate_name(self, value):
        request = self.context.get('request')
        if not request:
            raise serializers.ValidationError('Request context is required.')

        employee = get_fresh_employee_profile(request.user)
        if not employee:
            raise serializers.ValidationError('Employee profile not found.')

        normalized = value.strip()
        if not normalized:
            raise serializers.ValidationError('Client name is required.')

        queryset = Client.objects.filter(org=employee.org, name__iexact=normalized)
        if self.instance:
            queryset = queryset.exclude(id=self.instance.id)

        if queryset.exists():
            raise serializers.ValidationError('A client with this name already exists.')

        return normalized

    def validate(self, attrs):
        attrs = super().validate(attrs)

        initial_site_name = (attrs.get('initial_site_name') or '').strip()
        has_site_details_without_name = any(
            attrs.get(field) is not None and attrs.get(field) != ''
            for field in ['initial_site_address', 'initial_site_lat', 'initial_site_lng', 'initial_site_radius_m']
        )
        if not initial_site_name and has_site_details_without_name:
            raise serializers.ValidationError(
                {'initial_site_name': 'Site name is required when providing site details.'}
            )

        attrs['initial_project_name'] = (attrs.get('initial_project_name') or '').strip()
        attrs['initial_site_name'] = initial_site_name
        return attrs

    def create(self, validated_data):
        initial_project_name = validated_data.pop('initial_project_name', '')
        initial_site_name = validated_data.pop('initial_site_name', '')
        initial_site_address = validated_data.pop('initial_site_address', None)
        initial_site_lat = validated_data.pop('initial_site_lat', None)
        initial_site_lng = validated_data.pop('initial_site_lng', None)
        initial_site_radius_m = validated_data.pop('initial_site_radius_m', 150)

        with transaction.atomic():
            client = Client.objects.create(**validated_data)

            created_project = None
            if initial_project_name:
                created_project = Project.objects.create(
                    org=client.org,
                    client=client,
                    name=initial_project_name,
                )

            created_site = None
            if initial_site_name:
                created_site = ClientSite.objects.create(
                    org=client.org,
                    client=client,
                    name=initial_site_name,
                    address=initial_site_address,
                    lat=initial_site_lat,
                    lng=initial_site_lng,
                    radius_m=initial_site_radius_m,
                )

        client._created_project_id = str(created_project.id) if created_project else None
        client._created_site_id = str(created_site.id) if created_site else None
        return client


class ProjectSerializer(serializers.ModelSerializer):
    client_name = serializers.CharField(source='client.name', read_only=True)

    class Meta:
        model = Project
        fields = ['id', 'org', 'client', 'client_name', 'name', 'created_at', 'updated_at']
        read_only_fields = ['id', 'created_at', 'updated_at']


class ProjectCreateUpdateSerializer(serializers.ModelSerializer):
    client_id = serializers.UUIDField(write_only=True, required=False)

    class Meta:
        model = Project
        fields = ['client_id', 'name']

    def validate(self, attrs):
        request = self.context.get('request')
        if not request:
            raise serializers.ValidationError('Request context is required.')

        employee = get_fresh_employee_profile(request.user)
        if not employee:
            raise serializers.ValidationError('Employee profile not found.')

        client_id = attrs.pop('client_id', None)
        client = None
        if client_id:
            try:
                client = Client.objects.get(id=client_id, org=employee.org)
            except Client.DoesNotExist:
                raise serializers.ValidationError(
                    {'client_id': 'Client not found in your organization.'}
                )
        elif self.instance:
            client = self.instance.client
        else:
            raise serializers.ValidationError({'client_id': 'This field is required.'})

        name = attrs.get('name', self.instance.name if self.instance else '')
        normalized_name = name.strip()
        if not normalized_name:
            raise serializers.ValidationError({'name': 'Project name is required.'})

        duplicates = Project.objects.filter(
            org=employee.org,
            client=client,
            name__iexact=normalized_name,
        )
        if self.instance:
            duplicates = duplicates.exclude(id=self.instance.id)
        if duplicates.exists():
            raise serializers.ValidationError(
                {'name': 'A project with this name already exists for the selected client.'}
            )

        attrs['client'] = client
        attrs['name'] = normalized_name
        return attrs


class TaskSerializer(serializers.ModelSerializer):
    project_name = serializers.CharField(source='project.name', read_only=True)

    class Meta:
        model = Task
        fields = ['id', 'org', 'project', 'project_name', 'name']
        read_only_fields = ['id']


class ClientSiteSerializer(serializers.ModelSerializer):
    client_name = serializers.CharField(source='client.name', read_only=True)

    class Meta:
        model = ClientSite
        fields = [
            'id', 'org', 'client', 'client_name', 'name', 'address',
            'lat', 'lng', 'radius_m', 'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']


class ClientSiteCreateUpdateSerializer(serializers.ModelSerializer):
    client_id = serializers.UUIDField(write_only=True, required=False)

    class Meta:
        model = ClientSite
        fields = ['client_id', 'name', 'address', 'lat', 'lng', 'radius_m']

    def validate(self, attrs):
        request = self.context.get('request')
        if not request:
            raise serializers.ValidationError('Request context is required.')

        employee = get_fresh_employee_profile(request.user)
        if not employee:
            raise serializers.ValidationError('Employee profile not found.')

        client_id = attrs.pop('client_id', None)
        client = None
        if client_id:
            try:
                client = Client.objects.get(id=client_id, org=employee.org)
            except Client.DoesNotExist:
                raise serializers.ValidationError({'client_id': 'Client not found in your organization.'})
        elif self.instance:
            client = self.instance.client
        else:
            raise serializers.ValidationError({'client_id': 'This field is required.'})

        name = attrs.get('name', self.instance.name if self.instance else '')
        normalized_name = name.strip()
        if not normalized_name:
            raise serializers.ValidationError({'name': 'Site name is required.'})
        attrs['name'] = normalized_name

        radius_m = attrs.get('radius_m')
        if radius_m is None:
            radius_m = self.instance.radius_m if self.instance else 150
        if radius_m <= 0 or radius_m > 5000:
            raise serializers.ValidationError({'radius_m': 'Radius must be between 1 and 5000 meters.'})

        duplicates = ClientSite.objects.filter(
            org=employee.org,
            client=client,
            name__iexact=normalized_name,
        )
        if self.instance:
            duplicates = duplicates.exclude(id=self.instance.id)
        if duplicates.exists():
            raise serializers.ValidationError(
                {'name': 'A site with this name already exists for the selected client.'}
            )

        attrs['client'] = client
        return attrs


class AssignmentSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.user.get_full_name', read_only=True)
    project_name = serializers.CharField(source='project.name', read_only=True)
    client_name = serializers.CharField(source='client.name', read_only=True)
    site_name = serializers.CharField(source='site.name', read_only=True)

    class Meta:
        model = Assignment
        fields = [
            'id', 'org', 'employee', 'employee_name', 'legal_entity', 'client', 'client_name',
            'project', 'project_name', 'site', 'site_name', 'policy', 'start_date',
            'end_date', 'is_active', 'work_area', 'check_in_lat', 'check_in_lng',
            'check_in_time', 'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']


class AssignmentDetailSerializer(AssignmentSerializer):
    legal_entity_name = serializers.CharField(source='legal_entity.name', read_only=True)

    class Meta(AssignmentSerializer.Meta):
        fields = AssignmentSerializer.Meta.fields + ['legal_entity_name']
