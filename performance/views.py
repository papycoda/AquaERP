"""
API Views for Performance Appraisal Module.

Provides DRF ViewSets for all performance-related models with proper permissions
and OpenAPI documentation via drf-spectacular.
"""
from django.utils import timezone
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from drf_spectacular.utils import extend_schema, extend_schema_view
from .models import (
    RatingScale, RatingScaleOption,
    PerformanceTemplate, PerformanceTemplateSection, PerformanceTemplateItem, PerformanceTemplateScope,
    PerformanceCycle,
    AppraisalRecord, AppraisalReviewerAssignment, AppraisalResponse,
    AppraisalSignoff, AppraisalSectionScore, DevelopmentPlan,
)
from .serializers import (
    RatingScaleSerializer, RatingScaleOptionSerializer,
    PerformanceTemplateSerializer, PerformanceTemplateSectionSerializer, PerformanceTemplateItemSerializer,
    PerformanceTemplateScopeSerializer, PerformanceCycleSerializer,
    AppraisalRecordSerializer, ReviewerAssignmentSerializer, AppraisalResponseSerializer,
    AppraisalSignoffSerializer, AppraisalSectionScoreSerializer, DevelopmentPlanSerializer,
)
from core.permissions import IsManagerOrAdmin, IsOrgAdmin
from .services.workflow import AppraisalWorkflow, InvalidTransitionError
from audit.services import log_action


@extend_schema_view(
    list=extend_schema(summary='List rating scales', description='Retrieve all rating scales for the organization'),
    retrieve=extend_schema(summary='Get rating scale', description='Retrieve a specific rating scale'),
    create=extend_schema(summary='Create rating scale', description='Create a new rating scale'),
    update=extend_schema(summary='Update rating scale', description='Update an existing rating scale'),
    destroy=extend_schema(summary='Delete rating scale', description='Delete a rating scale'),
)
@extend_schema(tags=['Performance - Rating Scales'])
class RatingScaleViewSet(viewsets.ModelViewSet):
    """
    ViewSet for managing rating scales used in performance reviews.
    Rating scales define the scoring options (e.g., 1-5 scale, Exceeds/Meets/Below).
    """
    queryset = RatingScale.objects.all()
    serializer_class = RatingScaleSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        """Filter rating scales by user's organization."""
        return super().get_queryset().filter(org=self.request.user.employee_profile.org)


@extend_schema_view(
    list=extend_schema(summary='List rating scale options', description='Retrieve all options for a rating scale'),
    retrieve=extend_schema(summary='Get rating scale option', description='Retrieve a specific rating scale option'),
    create=extend_schema(summary='Create rating scale option', description='Create a new rating scale option'),
    update=extend_schema(summary='Update rating scale option', description='Update an existing rating scale option'),
    destroy=extend_schema(summary='Delete rating scale option', description='Delete a rating scale option'),
)
@extend_schema(tags=['Performance - Rating Scales'])
class RatingScaleOptionViewSet(viewsets.ModelViewSet):
    """
    ViewSet for managing rating scale options (the discrete labels/values).
    """
    queryset = RatingScaleOption.objects.all()
    serializer_class = RatingScaleOptionSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        """Filter options by user's organization."""
        return super().get_queryset().filter(org=self.request.user.employee_profile.org)


@extend_schema_view(
    list=extend_schema(summary='List performance templates', description='Retrieve all performance templates'),
    retrieve=extend_schema(summary='Get performance template', description='Retrieve a specific performance template'),
    create=extend_schema(summary='Create performance template', description='Create a new performance template'),
    update=extend_schema(summary='Update performance template', description='Update an existing performance template'),
    destroy=extend_schema(summary='Delete performance template', description='Delete a performance template'),
)
@extend_schema(tags=['Performance - Templates'])
class PerformanceTemplateViewSet(viewsets.ModelViewSet):
    """
    ViewSet for managing performance review templates.
    Templates define the structure and content of performance reviews.
    """
    queryset = PerformanceTemplate.objects.select_related('activated_by__user').prefetch_related(
        'sections__items__rating_scale'
    ).all()
    serializer_class = PerformanceTemplateSerializer
    permission_classes = [IsManagerOrAdmin]

    def get_queryset(self):
        """Filter templates by user's organization."""
        return super().get_queryset().filter(org=self.request.user.employee_profile.org)

    @extend_schema(
        summary='Activate template',
        description='Activate a template version for use in performance cycles',
        responses={200: dict, 400: dict},
    )
    @action(detail=True, methods=['post'])
    def activate(self, request, pk=None):
        """
        Activate a template version.
        Only DRAFT templates can be activated.
        """
        template = self.get_object()
        employee = request.user.employee_profile

        # Validate template can be activated
        if template.status != template.Status.DRAFT:
            return Response(
                {'error': 'Only DRAFT templates can be activated'},
                status=status.HTTP_400_BAD_REQUEST
            )

        from_status = template.status
        template.status = template.Status.ACTIVE
        template.activated_at = timezone.now()
        template.activated_by = employee
        template.save()

        # Audit log
        log_action(
            org=template.org,
            actor=employee,
            action='template_activate',
            entity_type='PerformanceTemplate',
            entity_id=str(template.id),
            before={'status': from_status},
            after={'status': template.Status.ACTIVE, 'activated_at': template.activated_at.isoformat()},
        )

        return Response(
            {'status': 'activated', 'activated_at': template.activated_at.isoformat()},
            status=status.HTTP_200_OK
        )


@extend_schema_view(
    list=extend_schema(summary='List template sections', description='Retrieve all sections for templates'),
    retrieve=extend_schema(summary='Get template section', description='Retrieve a specific template section'),
    create=extend_schema(summary='Create template section', description='Create a new template section'),
    update=extend_schema(summary='Update template section', description='Update an existing template section'),
    destroy=extend_schema(summary='Delete template section', description='Delete a template section'),
)
@extend_schema(tags=['Performance - Templates'])
class PerformanceTemplateSectionViewSet(viewsets.ModelViewSet):
    """
    ViewSet for managing template sections.
    Sections organize items within a template.
    """
    queryset = PerformanceTemplateSection.objects.prefetch_related('items').all()
    serializer_class = PerformanceTemplateSectionSerializer
    permission_classes = [IsManagerOrAdmin]

    def get_queryset(self):
        """Filter sections by user's organization."""
        return super().get_queryset().filter(org=self.request.user.employee_profile.org)


@extend_schema_view(
    list=extend_schema(summary='List template items', description='Retrieve all items for template sections'),
    retrieve=extend_schema(summary='Get template item', description='Retrieve a specific template item'),
    create=extend_schema(summary='Create template item', description='Create a new template item'),
    update=extend_schema(summary='Update template item', description='Update an existing template item'),
    destroy=extend_schema(summary='Delete template item', description='Delete a template item'),
)
@extend_schema(tags=['Performance - Templates'])
class PerformanceTemplateItemViewSet(viewsets.ModelViewSet):
    """
    ViewSet for managing template items.
    Items are individual questions within sections.
    """
    queryset = PerformanceTemplateItem.objects.select_related('rating_scale').all()
    serializer_class = PerformanceTemplateItemSerializer
    permission_classes = [IsManagerOrAdmin]

    def get_queryset(self):
        """Filter items by user's organization."""
        return super().get_queryset().filter(org=self.request.user.employee_profile.org)


@extend_schema_view(
    list=extend_schema(summary='List template scopes', description='Retrieve all template scopes'),
    retrieve=extend_schema(summary='Get template scope', description='Retrieve a specific template scope'),
    create=extend_schema(summary='Create template scope', description='Create a new template scope'),
    update=extend_schema(summary='Update template scope', description='Update an existing template scope'),
    destroy=extend_schema(summary='Delete template scope', description='Delete a template scope'),
)
@extend_schema(tags=['Performance - Templates'])
class PerformanceTemplateScopeViewSet(viewsets.ModelViewSet):
    """
    ViewSet for managing template scopes.
    Scopes define where templates apply (e.g., specific departments).
    """
    queryset = PerformanceTemplateScope.objects.select_related('department').all()
    serializer_class = PerformanceTemplateScopeSerializer
    permission_classes = [IsManagerOrAdmin]

    def get_queryset(self):
        """Filter scopes by user's organization."""
        return super().get_queryset().filter(org=self.request.user.employee_profile.org)


@extend_schema_view(
    list=extend_schema(summary='List performance cycles', description='Retrieve all performance cycles'),
    retrieve=extend_schema(summary='Get performance cycle', description='Retrieve a specific performance cycle'),
    create=extend_schema(summary='Create performance cycle', description='Create a new performance cycle'),
    update=extend_schema(summary='Update performance cycle', description='Update an existing performance cycle'),
    destroy=extend_schema(summary='Delete performance cycle', description='Delete a performance cycle'),
)
@extend_schema(tags=['Performance - Cycles'])
class PerformanceCycleViewSet(viewsets.ModelViewSet):
    """
    ViewSet for managing performance review cycles.
    Cycles define the timing and process for performance reviews.
    """
    queryset = PerformanceCycle.objects.select_related('default_template').all()
    serializer_class = PerformanceCycleSerializer
    permission_classes = [IsManagerOrAdmin]

    def get_queryset(self):
        """Filter cycles by user's organization."""
        return super().get_queryset().filter(org=self.request.user.employee_profile.org)


@extend_schema_view(
    list=extend_schema(summary='List appraisals', description='Retrieve performance appraisal records'),
    retrieve=extend_schema(summary='Get appraisal', description='Retrieve a specific appraisal record'),
    create=extend_schema(summary='Create appraisal', description='Create a new appraisal record'),
    update=extend_schema(summary='Update appraisal', description='Update an existing appraisal record'),
    destroy=extend_schema(summary='Delete appraisal', description='Delete an appraisal record'),
)
@extend_schema(tags=['Performance - Appraisals'])
class AppraisalRecordViewSet(viewsets.ModelViewSet):
    """
    ViewSet for managing performance appraisal records.
    Appraisals represent individual employee reviews within a cycle.
    """
    queryset = AppraisalRecord.objects.select_related(
        'employee__user', 'cycle', 'template'
    ).prefetch_related('reviewer_assignments__reviewer__user', 'responses').all()
    serializer_class = AppraisalRecordSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        """
        Filter appraisals based on user role.
        - Employees see their own appraisals
        - Managers see their team's appraisals
        - Admins see all appraisals for their org
        """
        employee = self.request.user.employee_profile
        queryset = super().get_queryset().filter(org=employee.org)

        # Employees only see their own appraisals
        if employee.role == employee.Role.EMPLOYEE:
            return queryset.filter(employee=employee)

        # Managers see their team's appraisals
        if employee.role == employee.Role.MANAGER:
            return queryset.filter(employee__manager=employee)

        # Admins see all appraisals
        return queryset

    @extend_schema(
        summary='Save draft responses',
        description='Save draft responses for an appraisal without submitting',
        request=AppraisalResponseSerializer,
        responses={200: dict},
    )
    @action(detail=True, methods=['post'])
    def save_draft(self, request, pk=None):
        """
        Save draft responses for an appraisal.
        Allows users to save progress without submitting.

        V1: Basic implementation that validates access and logs the action.
        Full response processing (creating/updating AppraisalResponse records)
        will be implemented in V2 once the response data model is finalized.
        """
        appraisal = self.get_object()
        employee = request.user.employee_profile

        # Verify user has access to this appraisal
        is_employee = appraisal.employee == employee
        is_reviewer = appraisal.reviewer_assignments.filter(reviewer=employee).exists()

        if not (is_employee or is_reviewer):
            return Response(
                {'error': 'You do not have permission to save responses for this appraisal'},
                status=status.HTTP_403_FORBIDDEN
            )

        # V1: Log the draft save action for audit trail
        # Full response processing will be added in V2
        log_action(
            org=appraisal.org,
            actor=employee,
            action='appraisal_save_draft',
            entity_type='AppraisalRecord',
            entity_id=str(appraisal.id),
            before={'status': appraisal.status},
            after={
                'status': appraisal.status,
                'actor_type': 'employee' if is_employee else 'reviewer',
            },
        )

        # V1 TODO: Process request.data and create/update AppraisalResponse records
        # Expected payload format:
        # {
        #   "responses": [
        #     {"item_id": uuid, "rating_value": 3, "comment": "..."},
        #     ...
        #   ],
        #   "section_scores": [
        #     {"section_id": uuid, "score": 4.2},
        #     ...
        #   ]
        # }
        # For V1, we acknowledge the save without processing responses

        return Response(
            {
                'status': 'draft_saved',
                'appraisal_id': str(appraisal.id),
                'message': 'Draft acknowledged. Full response processing coming in V2.'
            },
            status=status.HTTP_200_OK
        )

    @extend_schema(
        summary='Submit appraisal',
        description='Submit an appraisal for review with workflow validation',
        responses={200: dict, 400: dict, 403: dict},
    )
    @action(detail=True, methods=['post'])
    def submit(self, request, pk=None):
        """
        Submit an appraisal for review.
        Uses AppraisalWorkflow for status transition validation and audit logging.
        """
        appraisal = self.get_object()
        employee = request.user.employee_profile

        # Verify user owns this appraisal
        if appraisal.employee != employee:
            return Response(
                {'error': 'You can only submit your own appraisal'},
                status=status.HTTP_403_FORBIDDEN
            )

        # Use workflow service for validated transition
        try:
            AppraisalWorkflow.transition(
                appraisal=appraisal,
                to_status=AppraisalRecord.Status.UNDER_REVIEW,
                actor=employee,
                comment='Employee submitted appraisal for review',
            )
        except InvalidTransitionError as e:
            return Response(
                {'error': f'Cannot submit appraisal: {str(e)}'},
                status=status.HTTP_400_BAD_REQUEST
            )

        return Response(
            {'status': 'submitted', 'appraisal_id': str(appraisal.id)},
            status=status.HTTP_200_OK
        )


@extend_schema_view(
    list=extend_schema(summary='List reviewer assignments', description='Retrieve reviewer assignments'),
    retrieve=extend_schema(summary='Get reviewer assignment', description='Retrieve a specific reviewer assignment'),
    create=extend_schema(summary='Create reviewer assignment', description='Create a new reviewer assignment'),
    update=extend_schema(summary='Update reviewer assignment', description='Update an existing reviewer assignment'),
    destroy=extend_schema(summary='Delete reviewer assignment', description='Delete a reviewer assignment'),
)
@extend_schema(tags=['Performance - Appraisals'])
class AppraisalReviewerAssignmentViewSet(viewsets.ModelViewSet):
    """
    ViewSet for managing reviewer assignments.
    Reviewers are assigned to provide feedback on appraisals.
    """
    queryset = AppraisalReviewerAssignment.objects.select_related('reviewer__user', 'appraisal').all()
    serializer_class = ReviewerAssignmentSerializer
    permission_classes = [IsManagerOrAdmin]

    def get_queryset(self):
        """Filter assignments by user's organization."""
        return super().get_queryset().filter(org=self.request.user.employee_profile.org)


@extend_schema_view(
    list=extend_schema(summary='List appraisal responses', description='Retrieve appraisal responses'),
    retrieve=extend_schema(summary='Get appraisal response', description='Retrieve a specific appraisal response'),
    create=extend_schema(summary='Create appraisal response', description='Create a new appraisal response'),
    update=extend_schema(summary='Update appraisal response', description='Update an existing appraisal response'),
    destroy=extend_schema(summary='Delete appraisal response', description='Delete an appraisal response'),
)
@extend_schema(tags=['Performance - Appraisals'])
class AppraisalResponseViewSet(viewsets.ModelViewSet):
    """
    ViewSet for managing appraisal responses.
    Responses contain the actual feedback data.
    """
    queryset = AppraisalResponse.objects.select_related(
        'template_item', 'reviewer_assignment__reviewer__user', 'actor__user'
    ).all()
    serializer_class = AppraisalResponseSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        """Filter responses by user's organization."""
        return super().get_queryset().filter(org=self.request.user.employee_profile.org)


@extend_schema_view(
    list=extend_schema(summary='List development plans', description='Retrieve development plans'),
    retrieve=extend_schema(summary='Get development plan', description='Retrieve a specific development plan'),
    create=extend_schema(summary='Create development plan', description='Create a new development plan'),
    update=extend_schema(summary='Update development plan', description='Update an existing development plan'),
    destroy=extend_schema(summary='Delete development plan', description='Delete a development plan'),
)
@extend_schema(tags=['Performance - Development Plans'])
class DevelopmentPlanViewSet(viewsets.ModelViewSet):
    """
    ViewSet for managing development plans.
    Development plans contain action items from performance reviews.
    """
    queryset = DevelopmentPlan.objects.select_related(
        'appraisal', 'owner__user'
    ).all()
    serializer_class = DevelopmentPlanSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        """
        Filter development plans based on user role.
        - Employees see their own plans
        - Managers see their team's plans
        - Admins see all plans for their org
        """
        employee = self.request.user.employee_profile
        queryset = super().get_queryset().filter(org=employee.org)

        # Employees only see their own development plans
        if employee.role == employee.Role.EMPLOYEE:
            return queryset.filter(owner=employee)

        # Managers see their team's development plans
        if employee.role == employee.Role.MANAGER:
            return queryset.filter(owner__manager=employee)

        # Admins see all development plans
        return queryset
