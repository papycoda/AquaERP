from django.db import transaction

from .models import Assignment, Client, Department, EmployeeProfile, LegalEntity, Org, Project, User


MAIN_LEGAL_ENTITY_CODE = "MAIN"
DEFAULT_ORG_NAME = "Default Organization"
DEFAULT_LEGAL_ENTITY_NAME = "Main Entity"
DEFAULT_DEPARTMENT_NAME = "Administration"
DEFAULT_CLIENT_NAME = "Internal"
DEFAULT_PROJECT_NAME = "Jobs"


def _get_or_create_default_context() -> tuple[Org, LegalEntity, Department]:
    """
    Resolve the main org/legal entity/department context for profile provisioning.
    """
    legal_entity = (
        LegalEntity.objects.select_related("org")
        .filter(code__iexact=MAIN_LEGAL_ENTITY_CODE)
        .order_by("created_at", "id")
        .first()
    )
    if legal_entity is None:
        legal_entity = LegalEntity.objects.select_related("org").order_by("created_at", "id").first()
    if legal_entity is None:
        org = Org.objects.create(name=DEFAULT_ORG_NAME)
        legal_entity = LegalEntity.objects.create(
            org=org,
            name=DEFAULT_LEGAL_ENTITY_NAME,
            code=MAIN_LEGAL_ENTITY_CODE,
        )
    else:
        org = legal_entity.org
        if legal_entity.code.upper() != MAIN_LEGAL_ENTITY_CODE:
            existing_main = (
                LegalEntity.objects.filter(org=org, code__iexact=MAIN_LEGAL_ENTITY_CODE)
                .order_by("created_at", "id")
                .first()
            )
            if existing_main is not None:
                legal_entity = existing_main
            else:
                legal_entity = LegalEntity.objects.create(
                    org=org,
                    name=DEFAULT_LEGAL_ENTITY_NAME,
                    code=MAIN_LEGAL_ENTITY_CODE,
                )

    department = Department.objects.filter(org=org, legal_entity=legal_entity).order_by(
        "created_at", "id"
    ).first()
    if department is None:
        department = Department.objects.create(
            org=org,
            legal_entity=legal_entity,
            name=DEFAULT_DEPARTMENT_NAME,
        )

    return org, legal_entity, department


def _ensure_default_jobs_assignment(profile: EmployeeProfile) -> Assignment:
    """
    Ensure the employee has an active default assignment to the Jobs project.
    """
    client = (
        Client.objects.filter(org=profile.org, name__iexact=DEFAULT_CLIENT_NAME)
        .order_by("created_at", "id")
        .first()
    )
    if client is None:
        client = Client.objects.create(org=profile.org, name=DEFAULT_CLIENT_NAME)

    project = (
        Project.objects.filter(org=profile.org, client=client, name__iexact=DEFAULT_PROJECT_NAME)
        .order_by("created_at", "id")
        .first()
    )
    if project is None:
        project = Project.objects.create(org=profile.org, client=client, name=DEFAULT_PROJECT_NAME)

    assignment = (
        Assignment.objects.filter(
            org=profile.org,
            employee=profile,
            legal_entity=profile.primary_legal_entity,
            client=client,
            project=project,
            is_active=True,
        )
        .order_by("created_at", "id")
        .first()
    )
    if assignment is None:
        assignment = Assignment.objects.create(
            org=profile.org,
            employee=profile,
            legal_entity=profile.primary_legal_entity,
            client=client,
            project=project,
            policy=Assignment.Policy.CAPTURE_ONLY,
            is_active=True,
        )

    return assignment


@transaction.atomic
def ensure_user_employee_profile(user: User) -> EmployeeProfile:
    """
    Ensure every user has an EmployeeProfile and default Jobs assignment.
    """
    existing_profile = EmployeeProfile.objects.filter(user=user).select_related(
        "org", "primary_legal_entity"
    ).first()
    if existing_profile:
        if existing_profile.org_id != existing_profile.primary_legal_entity.org_id:
            existing_profile.org = existing_profile.primary_legal_entity.org
            existing_profile.save(update_fields=["org", "updated_at"])
        _ensure_default_jobs_assignment(existing_profile)
        return existing_profile

    org, legal_entity, department = _get_or_create_default_context()
    role = EmployeeProfile.Role.ADMIN if user.is_superuser else EmployeeProfile.Role.EMPLOYEE

    profile = EmployeeProfile.objects.create(
        org=org,
        user=user,
        primary_legal_entity=legal_entity,
        department=department,
        role=role,
        is_active=True,
    )
    _ensure_default_jobs_assignment(profile)
    return profile


@transaction.atomic
def ensure_superuser_employee_profile(user: User) -> EmployeeProfile | None:
    """
    Ensure Django superusers have a valid EmployeeProfile for API role/scoping logic.
    Returns the profile when present/created, otherwise None.
    """
    if not user.is_superuser:
        return None

    profile = ensure_user_employee_profile(user)
    if profile.role != EmployeeProfile.Role.ADMIN:
        profile.role = EmployeeProfile.Role.ADMIN
        profile.save(update_fields=["role", "updated_at"])
    return profile
