import uuid
from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.db import models

from .managers import TenantManager


class UserManager(BaseUserManager):
    """Custom user manager for email-based authentication."""
    use_in_migrations = True

    def _create_user(self, email, password, **extra_fields):
        if not email:
            raise ValueError('The Email field must be set')
        email = self.normalize_email(email)
        user = self.model(email=email, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_user(self, email, password=None, **extra_fields):
        extra_fields.setdefault('is_staff', False)
        extra_fields.setdefault('is_superuser', False)
        return self._create_user(email, password, **extra_fields)

    def create_superuser(self, email, password, **extra_fields):
        extra_fields.setdefault('is_staff', True)
        extra_fields.setdefault('is_superuser', True)

        if extra_fields.get('is_staff') is not True:
            raise ValueError('Superuser must have is_staff=True.')
        if extra_fields.get('is_superuser') is not True:
            raise ValueError('Superuser must have is_superuser=True.')

        return self._create_user(email, password, **extra_fields)


class AbstractBaseModel(models.Model):
    """Base model for all models in the system."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    org = models.ForeignKey('core.Org', on_delete=models.CASCADE, related_name='%(class)s_set')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    # TenantManager provides automatic org filtering for multi-tenancy
    objects = TenantManager()
    # all_objects bypasses tenant filtering (used by tests, migrations, admin operations)
    all_objects = models.Manager()

    class Meta:
        abstract = True


class Org(models.Model):
    """Organization/Company in the multi-tenant system."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=255)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name

    class Meta:
        db_table = 'orgs'


class LegalEntity(AbstractBaseModel):
    """Legal entity within an organization (e.g., subsidiary, branch)."""
    name = models.CharField(max_length=255)
    code = models.CharField(max_length=50)

    def __str__(self):
        return f"{self.code} - {self.name}"

    class Meta:
        db_table = 'legal_entities'
        unique_together = [['org', 'code']]


class Department(AbstractBaseModel):
    """Department within a legal entity."""
    legal_entity = models.ForeignKey(LegalEntity, on_delete=models.CASCADE, related_name='departments')
    name = models.CharField(max_length=255)

    def __str__(self):
        return self.name

    class Meta:
        db_table = 'departments'


class User(AbstractUser):
    """Custom User model using email as the username."""
    username = None
    email = models.EmailField(unique=True)
    birth_date = models.DateField(null=True, blank=True)
    objects = UserManager()

    USERNAME_FIELD = 'email'
    REQUIRED_FIELDS = ['first_name', 'last_name']

    def __str__(self):
        return self.email

    class Meta:
        db_table = 'users'


class EmployeeProfile(AbstractBaseModel):
    """Employee profile linked to a User."""
    class Role(models.TextChoices):
        EMPLOYEE = 'EMPLOYEE', 'Employee'
        MANAGER = 'MANAGER', 'Manager'
        ADMIN = 'ADMIN', 'Admin'

    class OnboardingStatus(models.TextChoices):
        PENDING = 'PENDING', 'Pending'
        IN_PROGRESS = 'IN_PROGRESS', 'In Progress'
        COMPLETE = 'COMPLETE', 'Complete'

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='employee_profile')
    primary_legal_entity = models.ForeignKey(LegalEntity, on_delete=models.PROTECT, related_name='employees')
    department = models.ForeignKey(
        Department,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='employees'
    )
    manager = models.ForeignKey(
        'self',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='direct_reports'
    )
    role = models.CharField(max_length=20, choices=Role.choices, default=Role.EMPLOYEE)
    is_it_staff = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    # Onboarding/Exit fields
    onboarding_status = models.CharField(
        max_length=20,
        choices=OnboardingStatus.choices,
        null=True,
        blank=True,
        help_text="Current onboarding status for new hires"
    )
    exit_date = models.DateField(
        null=True,
        blank=True,
        help_text="Date when employee exited/will exit the company"
    )
    exit_reason = models.CharField(
        max_length=50,
        null=True,
        blank=True,
        help_text="Reason for exit (resignation, termination, etc.)"
    )
    property_retrieved = models.BooleanField(
        null=True,
        blank=True,
        help_text="Whether company property was retrieved upon exit"
    )
    property_notes = models.TextField(
        blank=True,
        help_text="Notes about property retrieval (laptop, badge, etc.)"
    )

    def __str__(self):
        return f"{self.user.get_full_name()} ({self.role})"

    class Meta:
        db_table = 'employee_profiles'
        verbose_name_plural = 'Employee Profiles'


class Client(AbstractBaseModel):
    """Client organization that the company provides services to."""
    name = models.CharField(max_length=255)

    def __str__(self):
        return self.name

    class Meta:
        db_table = 'clients'


class Project(AbstractBaseModel):
    """Project for a client."""
    client = models.ForeignKey(Client, on_delete=models.CASCADE, related_name='projects')
    name = models.CharField(max_length=255)

    def __str__(self):
        return self.name

    class Meta:
        db_table = 'projects'


class Task(AbstractBaseModel):
    """Task within a project (optional)."""
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name='tasks')
    name = models.CharField(max_length=255)

    def __str__(self):
        return self.name

    class Meta:
        db_table = 'tasks'


class ClientSite(AbstractBaseModel):
    """Physical site/location for a client."""
    client = models.ForeignKey(Client, on_delete=models.CASCADE, related_name='sites')
    name = models.CharField(max_length=255)
    address = models.TextField(null=True, blank=True)
    lat = models.DecimalField(max_digits=10, decimal_places=7, null=True, blank=True)
    lng = models.DecimalField(max_digits=10, decimal_places=7, null=True, blank=True)
    radius_m = models.IntegerField(default=150)  # Default 150m geofence radius

    def __str__(self):
        return self.name

    class Meta:
        db_table = 'client_sites'


class Assignment(AbstractBaseModel):
    """Assignment of an employee to a client/project/site."""
    class Policy(models.TextChoices):
        CAPTURE_ONLY = 'CAPTURE_ONLY', 'Capture Only'
        STRICT_SITE = 'STRICT_SITE', 'Strict Site'
        ADHOC = 'ADHOC', 'Ad-hoc'

    employee = models.ForeignKey(EmployeeProfile, on_delete=models.CASCADE, related_name='assignments')
    legal_entity = models.ForeignKey(LegalEntity, on_delete=models.PROTECT, related_name='assignments')
    client = models.ForeignKey(Client, on_delete=models.CASCADE, related_name='assignments')
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name='assignments')
    site = models.ForeignKey(ClientSite, on_delete=models.SET_NULL, null=True, blank=True, related_name='assignments')
    policy = models.CharField(max_length=20, choices=Policy.choices, default=Policy.CAPTURE_ONLY)
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    is_active = models.BooleanField(default=True)

    # Work location tracking
    work_area = models.CharField(max_length=255, null=True, blank=True)
    check_in_lat = models.DecimalField(max_digits=10, decimal_places=7, null=True, blank=True)
    check_in_lng = models.DecimalField(max_digits=10, decimal_places=7, null=True, blank=True)
    check_in_time = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return f"{self.employee.user.get_full_name()} - {self.project.name}"

    class Meta:
        db_table = 'assignments'
        verbose_name_plural = 'Assignments'
