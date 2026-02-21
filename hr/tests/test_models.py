"""Tests for hr models."""
import pytest
from hr.models import UserProvisioning
from core.models import EmployeeProfile, User, Org, LegalEntity


@pytest.mark.django_db
def test_user_provisioning_status_pending():
    """Test that new UserProvisioning defaults to PENDING_HR."""
    org = Org.objects.create(name='Test Org Prov')
    legal_entity = LegalEntity.objects.create(org=org, name='Entity', code='PROV')

    # Create requester (IT staff)
    requester = User.objects.create_user(
        email='itprov@test.com',
        first_name='IT',
        last_name='Prov',
        password='pass123'
    )
    requester_profile = EmployeeProfile.objects.get(user=requester)
    requester_profile.org = org
    requester_profile.primary_legal_entity = legal_entity
    requester_profile.role = EmployeeProfile.Role.EMPLOYEE
    requester_profile.is_it_staff = True
    requester_profile.save()

    # Create employee profile
    employee = User.objects.create_user(
        email='newprov@test.com',
        first_name='New',
        last_name='Prov',
        password='pass123'
    )
    employee_profile = EmployeeProfile.objects.get(user=employee)
    employee_profile.org = org
    employee_profile.primary_legal_entity = legal_entity
    employee_profile.role = EmployeeProfile.Role.EMPLOYEE
    employee_profile.save()

    provisioning = UserProvisioning.objects.create(
        org=org,
        requested_by=requester_profile,
        employee_profile=employee_profile,
        status=UserProvisioning.Status.PENDING_HR
    )

    assert provisioning.status == UserProvisioning.Status.PENDING_HR
    assert str(provisioning) == f"{employee.email} - {provisioning.status}"


@pytest.mark.django_db
def test_user_provisioning_active_status():
    """Test that UserProvisioning can be set to ACTIVE."""
    org = Org.objects.create(name='Test Org Prov 2')
    legal_entity = LegalEntity.objects.create(org=org, name='Entity', code='PRV2')

    # Create HR admin
    requester = User.objects.create_user(
        email='hrprov@test.com',
        first_name='HR',
        last_name='Prov',
        password='pass123'
    )
    requester_profile = EmployeeProfile.objects.get(user=requester)
    requester_profile.org = org
    requester_profile.primary_legal_entity = legal_entity
    requester_profile.role = EmployeeProfile.Role.ADMIN
    requester_profile.is_it_staff = False
    requester_profile.save()

    # Create employee profile
    employee = User.objects.create_user(
        email='newprov2@test.com',
        first_name='New2',
        last_name='Prov',
        password='pass123'
    )
    employee_profile = EmployeeProfile.objects.get(user=employee)
    employee_profile.org = org
    employee_profile.primary_legal_entity = legal_entity
    employee_profile.role = EmployeeProfile.Role.EMPLOYEE
    employee_profile.save()

    provisioning = UserProvisioning.objects.create(
        org=org,
        requested_by=requester_profile,
        employee_profile=employee_profile,
        status=UserProvisioning.Status.ACTIVE,
        approved_by=requester_profile
    )

    assert provisioning.status == UserProvisioning.Status.ACTIVE
    assert provisioning.approved_by == requester_profile
