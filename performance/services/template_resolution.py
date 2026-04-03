"""Template resolution service for performance appraisals."""

from typing import Dict, Optional, Tuple

from core.models import EmployeeProfile
from performance.models import PerformanceCycle, PerformanceTemplate


class TemplateResolver:
    """Resolves the correct template for an employee based on department, override, or fallback."""

    @classmethod
    def resolve(
        cls,
        org,
        employee: EmployeeProfile,
        cycle: PerformanceCycle,
        manual_template_id: Optional[str] = None,
    ) -> Optional[PerformanceTemplate]:
        """
        Resolve template for single employee.

        Resolution order:
        1. Manual override (manual_template_id)
        2. Department-specific template (highest priority active scope)
        3. Cycle default template (must be ACTIVE)
        4. Org-global fallback template (department=None scope)

        Args:
            org: Organization instance
            employee: EmployeeProfile instance
            cycle: PerformanceCycle instance
            manual_template_id: Optional UUID for manual override

        Returns:
            PerformanceTemplate instance

        Raises:
            ValueError: If no template found
        """

        # 1. Manual override
        if manual_template_id:
            template = PerformanceTemplate.objects.filter(
                id=manual_template_id,
                org=org,
                status=PerformanceTemplate.Status.ACTIVE
            ).first()
            if template:
                return template

        # 2. Department-specific template
        if employee.department:
            dept_template = cls._get_department_template(org, employee.department)
            if dept_template:
                return dept_template

        # 3. Cycle default (only if ACTIVE)
        if (
            cycle.default_template
            and cycle.default_template.status == PerformanceTemplate.Status.ACTIVE
        ):
            return cycle.default_template

        # 4. Org-global fallback
        global_template = (
            PerformanceTemplate.objects.filter(
                org=org,
                status=PerformanceTemplate.Status.ACTIVE,
                scopes__department__isnull=True,
            )
            .order_by("-scopes__priority")
            .first()
        )

        if global_template:
            return global_template

        raise ValueError(f"No template found for employee {employee.id}")

    @classmethod
    def _get_department_template(cls, org, department) -> Optional[PerformanceTemplate]:
        """
        Get highest-priority active template for department.

        Args:
            org: Organization instance
            department: Department instance

        Returns:
            PerformanceTemplate or None
        """
        from performance.models import PerformanceTemplateScope

        scopes = (
            PerformanceTemplateScope.objects.filter(
                org=org, department=department, is_active=True
            )
            .select_related("template")
            .order_by("-priority")
        )

        for scope in scopes:
            if scope.template.status == PerformanceTemplate.Status.ACTIVE:
                return scope.template

        return None

    @classmethod
    def resolve_bulk(
        cls, cycle: PerformanceCycle, employee_queryset
    ) -> Tuple[Dict[str, PerformanceTemplate], Optional[PerformanceTemplate]]:
        """
        Bulk resolve templates for many employees.

        Pre-fetches all templates and builds a department-to-template map
        for efficient bulk processing without N+1 queries.

        Args:
            cycle: PerformanceCycle instance
            employee_queryset: QuerySet of EmployeeProfile instances (unused, kept for API compatibility)

        Returns:
            Tuple of (dept_to_template_map, global_template)
            - dept_to_template_map: {department_id: PerformanceTemplate}
            - global_template: Fallback PerformanceTemplate or None
        """
        org = cycle.org

        # Fetch all active templates with scopes in one query
        templates = (
            PerformanceTemplate.objects.filter(
                org=org, status=PerformanceTemplate.Status.ACTIVE
            )
            .prefetch_related("scopes__department")
            .all()
        )

        # Build resolution map: department_id -> template
        dept_to_template: Dict[str, PerformanceTemplate] = {}
        global_template: Optional[PerformanceTemplate] = None

        # Check cycle default first (only if ACTIVE)
        if (
            cycle.default_template
            and cycle.default_template.status == PerformanceTemplate.Status.ACTIVE
        ):
            global_template = cycle.default_template

        for template in templates:
            for scope in template.scopes.filter(is_active=True):
                if scope.department:
                    current = dept_to_template.get(scope.department_id)
                    # Higher priority wins; if equal, first encountered wins
                    if current is None or scope.priority > cls._get_current_scope_priority(
                        current, scope.department_id
                    ):
                        dept_to_template[scope.department_id] = template
                else:
                    # Department=None scope is a global fallback (only if no cycle default)
                    if not global_template:
                        global_template = template

        return dept_to_template, global_template

    @classmethod
    def _get_current_scope_priority(cls, template: PerformanceTemplate, department_id: str) -> int:
        """
        Helper to get priority of a specific scope on the currently stored template.

        Args:
            template: The PerformanceTemplate currently stored in the map
            department_id: Department ID to look up

        Returns:
            Priority value of the scope, or 0 if not found
        """
        scope = template.scopes.filter(
            department_id=department_id,
            is_active=True,
        ).first()
        return scope.priority if scope else 0
