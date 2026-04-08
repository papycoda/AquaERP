from rest_framework import permissions

from .models import EmployeeProfile

_UNSET = object()


def get_fresh_employee_profile(user):
    """
    Fetch a fresh EmployeeProfile from DB to avoid stale cached user.employee_profile
    instances held on long-lived User objects (common in tests with force_authenticate).

    Returns None if user is not authenticated or has no EmployeeProfile.
    Superusers without a profile also return None - they should have a profile created
    or use admin interface for employee operations.
    """
    if not user or not user.is_authenticated:
        return None

    try:
        return EmployeeProfile.objects.select_related('org', 'manager', 'user').get(user_id=user.id)
    except EmployeeProfile.DoesNotExist:
        return None


def get_request_employee(request):
    """
    Resolve and cache the current employee profile on the request object.

    The same request can pass through middleware, DRF permission checks, view
    mixins, and serializers. Caching here avoids repeating the profile lookup
    at each layer while still fetching a fresh profile per request.
    """
    if request is None:
        return None

    raw_request = getattr(request, '_request', request)

    cached = getattr(request, '_cached_employee_profile', _UNSET)
    if cached is _UNSET:
        cached = getattr(raw_request, '_cached_employee_profile', _UNSET)
    if cached is not _UNSET:
        return cached

    user = getattr(request, 'user', None)
    employee = get_fresh_employee_profile(user)

    for target in {request, raw_request}:
        setattr(target, '_cached_employee_profile', employee)
        setattr(target, 'employee', employee)
        setattr(target, 'org', employee.org if employee else None)

    return employee


class IsOrgMember(permissions.BasePermission):
    """
    Permission to check if user belongs to the same org as the object.
    """

    def has_object_permission(self, request, view, obj):
        if not request.user or not request.user.is_authenticated:
            return False

        employee = get_request_employee(request)
        if not employee:
            return False

        return obj.org == employee.org


class IsEmployeeSelfOrManagerOrAdmin(permissions.BasePermission):
    """
    Permission to allow access if user is:
    - The employee themselves
    - The employee's manager
    - An org admin
    """

    def has_object_permission(self, request, view, obj):
        if not request.user or not request.user.is_authenticated:
            return False

        current_employee = get_request_employee(request)
        if not current_employee:
            return False

        # Admins have access
        if current_employee.role == current_employee.Role.ADMIN:
            return True

        # Check if it's the employee themselves
        if hasattr(obj, 'employee'):
            target_employee = obj.employee
        elif hasattr(obj, 'user'):
            target_employee = getattr(obj.user, 'employee_profile', None)
        else:
            target_employee = obj

        if not target_employee:
            return False

        # Self access
        if target_employee == current_employee:
            return True

        # Manager access
        if target_employee.manager == current_employee:
            return True

        return False


class IsManagerOfEmployee(permissions.BasePermission):
    """
    Permission to check if requestor is the manager of the employee.
    """

    def has_object_permission(self, request, view, obj):
        if not request.user or not request.user.is_authenticated:
            return False

        current_employee = get_request_employee(request)
        if not current_employee:
            return False

        if current_employee.role not in [current_employee.Role.MANAGER, current_employee.Role.ADMIN]:
            return False

        # Get target employee
        if hasattr(obj, 'employee'):
            target_employee = obj.employee
        elif hasattr(obj, 'user'):
            target_employee = getattr(obj.user, 'employee_profile', None)
        else:
            target_employee = obj

        if not target_employee:
            return False

        return target_employee.manager == current_employee


class IsManagerOrAdmin(permissions.BasePermission):
    """
    Permission to restrict access to MANAGER/ADMIN roles.
    """

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False

        employee = get_request_employee(request)
        if not employee:
            return False

        return employee.role in [employee.Role.MANAGER, employee.Role.ADMIN]


class IsOrgAdmin(permissions.BasePermission):
    """
    Permission to check if user is an org admin.
    """

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False

        employee = get_request_employee(request)
        if not employee:
            return False

        return employee.role == employee.Role.ADMIN


class IsITStaff(permissions.BasePermission):
    """
    Permission to check if user is IT staff (is_it_staff=True).
    Used for user provisioning workflows where IT can create users pending HR approval.
    """

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False

        employee = get_request_employee(request)
        if not employee:
            return False

        return getattr(employee, 'is_it_staff', False)


class IsITStaffOrManagerOrAdmin(permissions.BasePermission):
    """
    Permission to allow access if user is:
    - IT staff (is_it_staff=True), OR
    - Manager or Admin role

    Used for user provisioning workflow where both IT and HR can create users.
    """

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False

        employee = get_request_employee(request)
        if not employee:
            return False

        # Check for IT staff flag OR manager/admin role
        is_it = getattr(employee, 'is_it_staff', False)
        is_manager_or_admin = employee.role in [employee.Role.MANAGER, employee.Role.ADMIN]

        return is_it or is_manager_or_admin
