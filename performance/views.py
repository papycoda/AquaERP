"""API views for the performance appraisal module."""

from __future__ import annotations

from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from django.utils import timezone
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import generics, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from audit.services import log_action
from core.models import EmployeeProfile
from core.permissions import IsManagerOrAdmin, get_request_employee
from performance.models import (
    AppraisalRecord,
    AppraisalResponse,
    AppraisalReviewerAssignment,
    AppraisalSignoff,
    DevelopmentPlan,
    PerformanceCycle,
    PerformanceTemplate,
    PerformanceTemplateItem,
    PerformanceTemplateScope,
    PerformanceTemplateSection,
    RatingScale,
    RatingScaleOption,
)
from performance.serializers import (
    AppraisalActionSerializer,
    AppraisalDetailSerializer,
    AppraisalRecordSerializer,
    AppraisalRecordSummarySerializer,
    AppraisalResponseSerializer,
    DevelopmentPlanSerializer,
    HRPerformanceDashboardSerializer,
    LaunchReviewPeriodSerializer,
    ManagerPerformanceDashboardSerializer,
    PerformancePersonReviewSerializer,
    PerformanceCycleSerializer,
    PerformanceTemplateItemSerializer,
    PerformanceTemplateScopeSerializer,
    PerformanceTemplateSectionSerializer,
    PerformanceTemplateSerializer,
    RatingScaleOptionSerializer,
    RatingScaleSerializer,
    ReviewerAssignmentSerializer,
    StartReviewSerializer,
)
from performance.services.access import (
    OFFICIAL_REVIEWER_ROLES,
    build_actor_context,
    can_view_appraisal,
    filter_appraisals_for_actor,
    get_current_assignment,
)
from performance.services.scoring import ScoringEngine
from performance.services.workflow import (
    AppraisalWorkflow,
    InvalidTransitionError,
    PermissionDeniedError,
)
from performance.services.template_resolution import TemplateResolver


def _actor_from_request(request) -> EmployeeProfile:
    actor = get_request_employee(request)
    if actor is None:
        raise PermissionDenied('Employee profile not found')
    return actor


def _build_template_snapshot(template: PerformanceTemplate) -> dict:
    return PerformanceTemplateSerializer(template).data


def _create_appraisal_for_employee(
    *,
    org,
    employee: EmployeeProfile,
    cycle: PerformanceCycle,
    template: PerformanceTemplate,
) -> tuple[AppraisalRecord, bool]:
    manager_snapshot = employee.manager
    appraisal, created = AppraisalRecord.objects.get_or_create(
        org=org,
        cycle=cycle,
        employee=employee,
        defaults={
            'employee_department_snapshot': employee.department,
            'employee_manager_snapshot': manager_snapshot,
            'template': template,
            'template_version': template.version,
            'template_snapshot': _build_template_snapshot(template),
            'status': AppraisalRecord.Status.ASSIGNED,
        },
    )

    if not created:
        return appraisal, False

    AppraisalReviewerAssignment.objects.get_or_create(
        org=org,
        appraisal=appraisal,
        reviewer=employee,
        defaults={
            'reviewer_role': AppraisalReviewerAssignment.ReviewerRole.SELF,
            'contribution_mode': AppraisalReviewerAssignment.ContributionMode.OFFICIAL,
            'score_weight': 1,
            'due_date': cycle.self_review_deadline,
        },
    )

    if manager_snapshot and manager_snapshot.id != employee.id:
        AppraisalReviewerAssignment.objects.get_or_create(
            org=org,
            appraisal=appraisal,
            reviewer=manager_snapshot,
            defaults={
                'reviewer_role': AppraisalReviewerAssignment.ReviewerRole.PRIMARY,
                'contribution_mode': AppraisalReviewerAssignment.ContributionMode.OFFICIAL,
                'score_weight': 1,
                'due_date': cycle.reviewer_deadline,
            },
        )

    return appraisal, True


def _serialize_person_review(person: EmployeeProfile, current_review=None, last_review=None) -> dict:
    if current_review is None:
        action = 'start_review'
        label = 'Start review'
    elif current_review.status in {
        AppraisalRecord.Status.ASSIGNED,
        AppraisalRecord.Status.SELF_REVIEW,
    }:
        action = 'waiting_on_employee'
        label = 'Waiting on employee'
    elif current_review.status == AppraisalRecord.Status.UNDER_REVIEW:
        action = 'continue_review'
        label = 'Continue review'
    elif current_review.status in {
        AppraisalRecord.Status.READY,
        AppraisalRecord.Status.PENDING_SIGNOFF,
    }:
        action = 'ready_to_publish'
        label = 'Ready to publish'
    elif current_review.status in {
        AppraisalRecord.Status.PUBLISHED,
        AppraisalRecord.Status.ACKNOWLEDGED,
    }:
        action = 'completed'
        label = 'Completed'
    else:
        action = 'view_review'
        label = 'View review'

    return {
        'id': person.id,
        'name': person.user.get_full_name() or person.user.email,
        'email': person.user.email,
        'role': person.role,
        'department_name': person.department.name if person.department else None,
        'manager_name': person.manager.user.get_full_name() if person.manager else None,
        'current_review': AppraisalRecordSummarySerializer(current_review).data
        if current_review
        else None,
        'last_review': AppraisalRecordSummarySerializer(last_review).data if last_review else None,
        'suggested_action': action,
        'suggested_action_label': label,
    }


def _set_assignment_in_progress(assignment: AppraisalReviewerAssignment) -> None:
    if assignment.status == AppraisalReviewerAssignment.Status.PENDING:
        assignment.status = AppraisalReviewerAssignment.Status.IN_PROGRESS
        assignment.save(update_fields=['status'])


def _mark_assignment_submitted(assignment: AppraisalReviewerAssignment) -> None:
    assignment.status = AppraisalReviewerAssignment.Status.SUBMITTED
    assignment.submitted_at = timezone.now()
    assignment.save(update_fields=['status', 'submitted_at'])


def _resolve_template_item(
    appraisal: AppraisalRecord,
    payload: dict,
) -> PerformanceTemplateItem:
    template_item_id = payload.get('template_item')
    template_item_key = payload.get('template_item_key')

    queryset = PerformanceTemplateItem.objects.filter(
        org=appraisal.org,
        section__template=appraisal.template,
    )

    if template_item_id:
        return queryset.get(id=template_item_id)

    return queryset.get(key=template_item_key)


def _resolve_template_items(
    appraisal: AppraisalRecord,
    response_payloads: list[dict],
) -> dict[tuple[str, str], PerformanceTemplateItem]:
    template_item_ids = {
        str(payload['template_item'])
        for payload in response_payloads
        if payload.get('template_item')
    }
    template_item_keys = {
        payload['template_item_key']
        for payload in response_payloads
        if payload.get('template_item_key')
    }

    if not template_item_ids and not template_item_keys:
        return {}

    queryset = PerformanceTemplateItem.objects.filter(
        org=appraisal.org,
        section__template=appraisal.template,
    )
    filters = Q()
    if template_item_ids:
        filters |= Q(id__in=template_item_ids)
    if template_item_keys:
        filters |= Q(key__in=template_item_keys)

    item_map: dict[tuple[str, str], PerformanceTemplateItem] = {}
    for item in queryset.filter(filters):
        item_map[(str(item.id), item.key)] = item
        item_map[(str(item.id), '')] = item
        item_map[('', item.key)] = item
    return item_map


def _template_item_from_map(
    item_map: dict[tuple[str, str], PerformanceTemplateItem],
    payload: dict,
) -> PerformanceTemplateItem | None:
    return item_map.get(
        (str(payload.get('template_item') or ''), payload.get('template_item_key') or '')
    )


def _upsert_responses(
    appraisal: AppraisalRecord,
    assignment: AppraisalReviewerAssignment,
    actor: EmployeeProfile,
    response_payloads: list[dict],
    submit: bool,
) -> None:
    template_item_map = _resolve_template_items(appraisal, response_payloads)
    resolved_items: list[PerformanceTemplateItem] = []

    for payload in response_payloads:
        template_item = _template_item_from_map(template_item_map, payload)
        if template_item is None:
            template_item = _resolve_template_item(appraisal, payload)
        resolved_items.append(template_item)

    existing_responses = {
        response.template_item_id: response
        for response in AppraisalResponse.objects.filter(
            org=appraisal.org,
            appraisal=appraisal,
            reviewer_assignment=assignment,
            template_item_id__in=[item.id for item in resolved_items],
        )
    }
    responses_to_create: list[AppraisalResponse] = []
    responses_to_update: list[AppraisalResponse] = []

    for payload, template_item in zip(response_payloads, resolved_items):
        response = existing_responses.get(template_item.id)
        if response is None:
            responses_to_create.append(
                AppraisalResponse(
                    org=appraisal.org,
                    appraisal=appraisal,
                    reviewer_assignment=assignment,
                    template_item=template_item,
                    actor=actor,
                    numeric_value=payload.get('numeric_value'),
                    text_value=payload.get('text_value') or '',
                    json_value=payload.get('json_value') or {},
                    is_submitted=submit,
                )
            )
            continue

        response.actor = actor
        response.numeric_value = payload.get('numeric_value')
        response.text_value = payload.get('text_value') or ''
        response.json_value = payload.get('json_value') or {}
        response.is_submitted = submit
        responses_to_update.append(response)

    if responses_to_create:
        AppraisalResponse.objects.bulk_create(responses_to_create)
    if responses_to_update:
        updated_at = timezone.now()
        for response in responses_to_update:
            response.updated_at = updated_at
        AppraisalResponse.objects.bulk_update(
            responses_to_update,
            ['actor', 'numeric_value', 'text_value', 'json_value', 'is_submitted', 'updated_at'],
        )

    if submit:
        AppraisalResponse.objects.filter(
            org=appraisal.org,
            appraisal=appraisal,
            reviewer_assignment=assignment,
        ).update(is_submitted=True)


def _serialize_status_counts(queryset) -> list[dict[str, object]]:
    return [
        {'status': row['status'], 'count': row['count']}
        for row in queryset.values('status').annotate(count=Count('id', distinct=True)).order_by('status')
    ]


def _create_or_update_signoff(
    appraisal: AppraisalRecord,
    actor: EmployeeProfile,
    signoff_role: str,
    action_value: str,
    comment: str = '',
    reviewer_assignment: AppraisalReviewerAssignment | None = None,
) -> None:
    AppraisalSignoff.objects.update_or_create(
        org=appraisal.org,
        appraisal=appraisal,
        signoff_role=signoff_role,
        defaults={
            'reviewer_assignment': reviewer_assignment,
            'actor': actor,
            'action': action_value,
            'comment': comment,
        },
    )


@extend_schema_view(
    list=extend_schema(summary='List rating scales'),
    retrieve=extend_schema(summary='Get rating scale'),
    create=extend_schema(summary='Create rating scale'),
    update=extend_schema(summary='Update rating scale'),
    destroy=extend_schema(summary='Delete rating scale'),
)
@extend_schema(tags=['Performance - Rating Scales'])
class RatingScaleViewSet(viewsets.ModelViewSet):
    queryset = RatingScale.objects.all()
    serializer_class = RatingScaleSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return super().get_queryset().filter(org=_actor_from_request(self.request).org)


@extend_schema_view(
    list=extend_schema(summary='List rating scale options'),
    retrieve=extend_schema(summary='Get rating scale option'),
    create=extend_schema(summary='Create rating scale option'),
    update=extend_schema(summary='Update rating scale option'),
    destroy=extend_schema(summary='Delete rating scale option'),
)
@extend_schema(tags=['Performance - Rating Scales'])
class RatingScaleOptionViewSet(viewsets.ModelViewSet):
    queryset = RatingScaleOption.objects.all()
    serializer_class = RatingScaleOptionSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return super().get_queryset().filter(org=_actor_from_request(self.request).org)


@extend_schema_view(
    list=extend_schema(summary='List performance templates'),
    retrieve=extend_schema(summary='Get performance template'),
    create=extend_schema(summary='Create performance template'),
    update=extend_schema(summary='Update performance template'),
    destroy=extend_schema(summary='Delete performance template'),
)
@extend_schema(tags=['Performance - Templates'])
class PerformanceTemplateViewSet(viewsets.ModelViewSet):
    queryset = PerformanceTemplate.objects.select_related('activated_by__user').prefetch_related(
        'sections__items__rating_scale__options',
        'scopes__department',
    )
    serializer_class = PerformanceTemplateSerializer
    permission_classes = [IsManagerOrAdmin]

    def get_queryset(self):
        return super().get_queryset().filter(org=_actor_from_request(self.request).org)

    @extend_schema(summary='Activate template', responses={200: dict, 400: dict})
    @action(detail=True, methods=['post'])
    def activate(self, request, pk=None):
        template = self.get_object()
        actor = _actor_from_request(request)

        if template.status != template.Status.DRAFT:
            return Response(
                {'error': 'Only DRAFT templates can be activated'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        from_status = template.status
        template.status = template.Status.ACTIVE
        template.activated_at = timezone.now()
        template.activated_by = actor
        template.save()

        log_action(
            org=template.org,
            actor=actor,
            action='template_activate',
            entity_type='PerformanceTemplate',
            entity_id=str(template.id),
            before={'status': from_status},
            after={'status': template.Status.ACTIVE},
        )

        return Response(
            {'status': 'activated', 'activated_at': template.activated_at.isoformat()},
            status=status.HTTP_200_OK,
        )


@extend_schema_view(
    list=extend_schema(summary='List template sections'),
    retrieve=extend_schema(summary='Get template section'),
    create=extend_schema(summary='Create template section'),
    update=extend_schema(summary='Update template section'),
    destroy=extend_schema(summary='Delete template section'),
)
@extend_schema(tags=['Performance - Templates'])
class PerformanceTemplateSectionViewSet(viewsets.ModelViewSet):
    queryset = PerformanceTemplateSection.objects.prefetch_related('items__rating_scale__options')
    serializer_class = PerformanceTemplateSectionSerializer
    permission_classes = [IsManagerOrAdmin]

    def get_queryset(self):
        return super().get_queryset().filter(org=_actor_from_request(self.request).org)


@extend_schema_view(
    list=extend_schema(summary='List template items'),
    retrieve=extend_schema(summary='Get template item'),
    create=extend_schema(summary='Create template item'),
    update=extend_schema(summary='Update template item'),
    destroy=extend_schema(summary='Delete template item'),
)
@extend_schema(tags=['Performance - Templates'])
class PerformanceTemplateItemViewSet(viewsets.ModelViewSet):
    queryset = PerformanceTemplateItem.objects.select_related('rating_scale')
    serializer_class = PerformanceTemplateItemSerializer
    permission_classes = [IsManagerOrAdmin]

    def get_queryset(self):
        return super().get_queryset().filter(org=_actor_from_request(self.request).org)


@extend_schema_view(
    list=extend_schema(summary='List template scopes'),
    retrieve=extend_schema(summary='Get template scope'),
    create=extend_schema(summary='Create template scope'),
    update=extend_schema(summary='Update template scope'),
    destroy=extend_schema(summary='Delete template scope'),
)
@extend_schema(tags=['Performance - Templates'])
class PerformanceTemplateScopeViewSet(viewsets.ModelViewSet):
    queryset = PerformanceTemplateScope.objects.select_related('department', 'template')
    serializer_class = PerformanceTemplateScopeSerializer
    permission_classes = [IsManagerOrAdmin]

    def get_queryset(self):
        return super().get_queryset().filter(org=_actor_from_request(self.request).org)


@extend_schema_view(
    list=extend_schema(summary='List performance cycles'),
    retrieve=extend_schema(summary='Get performance cycle'),
    create=extend_schema(summary='Create performance cycle'),
    update=extend_schema(summary='Update performance cycle'),
    destroy=extend_schema(summary='Delete performance cycle'),
)
@extend_schema(tags=['Performance - Cycles'])
class PerformanceCycleViewSet(viewsets.ModelViewSet):
    queryset = PerformanceCycle.objects.select_related('default_template')
    serializer_class = PerformanceCycleSerializer
    permission_classes = [IsManagerOrAdmin]

    def get_queryset(self):
        return super().get_queryset().filter(org=_actor_from_request(self.request).org)

    def _employees_for_population(self, actor: EmployeeProfile, population: dict) -> tuple[list[EmployeeProfile], list[dict]]:
        queryset = EmployeeProfile.objects.select_related(
            'user',
            'department',
            'manager__user',
            'primary_legal_entity',
        ).filter(org=actor.org, is_active=True)
        blockers: list[dict] = []
        mode = (population or {}).get('type') or 'all'

        if mode == 'department':
            department_id = population.get('department')
            queryset = queryset.filter(department_id=department_id)
        elif mode == 'legal_entity':
            legal_entity_id = population.get('legal_entity')
            queryset = queryset.filter(primary_legal_entity_id=legal_entity_id)
        elif mode == 'manager_team':
            manager_id = population.get('manager') or actor.id
            queryset = queryset.filter(manager_id=manager_id)
        elif mode == 'selected':
            employee_ids = population.get('employee_ids') or []
            queryset = queryset.filter(id__in=employee_ids)

        employees = list(queryset.order_by('user__first_name', 'user__last_name'))
        for employee in employees:
            if not employee.manager or employee.manager_id == employee.id:
                blockers.append({
                    'employee': str(employee.id),
                    'employee_name': employee.user.get_full_name() or employee.user.email,
                    'reason': 'Missing manager',
                })
        return employees, blockers

    @extend_schema(
        summary='Launch review period',
        request=LaunchReviewPeriodSerializer,
        responses={200: dict, 201: dict, 400: dict},
    )
    @action(detail=False, methods=['post'], url_path='launch')
    def launch(self, request):
        actor = _actor_from_request(request)
        if actor.role != EmployeeProfile.Role.ADMIN:
            raise PermissionDenied('Only admins can launch review periods')

        serializer = LaunchReviewPeriodSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        payload = serializer.validated_data

        deadline_order = [
            payload['start_date'],
            payload['self_review_deadline'],
            payload['reviewer_deadline'],
            payload['signoff_deadline'],
            payload['lock_date'],
        ]
        if deadline_order != sorted(deadline_order):
            return Response(
                {'error': 'Review period dates must be in chronological order'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        default_template = None
        if payload.get('default_template'):
            default_template = PerformanceTemplate.objects.filter(
                org=actor.org,
                id=payload['default_template'],
                status=PerformanceTemplate.Status.ACTIVE,
            ).first()
            if default_template is None:
                return Response(
                    {'error': 'Selected review form is not active or does not exist'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        employees, blockers = self._employees_for_population(actor, payload.get('population') or {})
        if default_template is None:
            active_template_exists = PerformanceTemplate.objects.filter(
                org=actor.org,
                status=PerformanceTemplate.Status.ACTIVE,
            ).exists()
            if not active_template_exists:
                blockers.append({'reason': 'No active review form is available'})

        preview = {
            'selected_count': len(employees),
            'blockers': blockers,
            'preview_only': payload['preview_only'],
        }
        if payload['preview_only'] or blockers:
            return Response(preview, status=status.HTTP_200_OK)

        try:
            with transaction.atomic():
                cycle = PerformanceCycle.objects.create(
                    org=actor.org,
                    name=payload['name'],
                    code=payload['code'],
                    frequency=payload['frequency'],
                    period_label=payload['period_label'],
                    start_date=payload['start_date'],
                    self_review_deadline=payload['self_review_deadline'],
                    reviewer_deadline=payload['reviewer_deadline'],
                    signoff_deadline=payload['signoff_deadline'],
                    lock_date=payload['lock_date'],
                    default_template=default_template,
                    status=PerformanceCycle.Status.OPEN_SELF_REVIEW,
                )
                created_count = 0
                existing_count = 0
                for employee in employees:
                    template = default_template or TemplateResolver.resolve(actor.org, employee, cycle)
                    _appraisal, created = _create_appraisal_for_employee(
                        org=actor.org,
                        employee=employee,
                        cycle=cycle,
                        template=template,
                    )
                    created_count += 1 if created else 0
                    existing_count += 0 if created else 1
        except IntegrityError:
            return Response(
                {'error': 'A review period with this code already exists'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except ValueError as exc:
            return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        return Response(
            {
                'status': 'launched',
                'cycle': PerformanceCycleSerializer(cycle).data,
                'created_count': created_count,
                'existing_count': existing_count,
                'selected_count': len(employees),
                'blockers': [],
            },
            status=status.HTTP_201_CREATED,
        )


@extend_schema_view(
    list=extend_schema(summary='List appraisals'),
    retrieve=extend_schema(summary='Get appraisal detail'),
    create=extend_schema(summary='Create appraisal record'),
    update=extend_schema(summary='Update appraisal record'),
    destroy=extend_schema(summary='Delete appraisal record'),
)
@extend_schema(tags=['Performance - Appraisals'])
class AppraisalRecordViewSet(viewsets.ModelViewSet):
    queryset = AppraisalRecord.objects.select_related(
        'employee__user',
        'cycle',
        'template',
        'employee_department_snapshot',
    )
    serializer_class = AppraisalRecordSerializer
    permission_classes = [IsAuthenticated]

    def get_permissions(self):
        if self.action in {'create', 'update', 'partial_update', 'destroy'}:
            return [IsManagerOrAdmin()]
        return [permission() for permission in self.permission_classes]

    def get_serializer_class(self):
        if self.action == 'retrieve':
            return AppraisalDetailSerializer
        return AppraisalRecordSerializer

    def _base_queryset(self):
        return AppraisalRecord.objects.select_related(
            'employee__user',
            'cycle',
            'template',
            'employee_department_snapshot',
        )

    def _detail_queryset(self):
        return self._base_queryset().prefetch_related(
            'reviewer_assignments__reviewer__user',
            'responses__reviewer_assignment',
            'responses__template_item',
            'section_scores__template_section',
            'signoffs__actor__user',
            'development_plans__owner__user',
        )

    def _action_queryset(self):
        return self._base_queryset().prefetch_related('reviewer_assignments')

    def get_queryset(self):
        actor = _actor_from_request(self.request)
        if self.action == 'retrieve':
            queryset = self._detail_queryset()
        elif self.action in {
            'save_draft',
            'save_draft_legacy',
            'submit_self',
            'submit',
            'submit_primary',
            'publish',
            'acknowledge',
        }:
            queryset = self._action_queryset()
        else:
            queryset = self._base_queryset().prefetch_related('reviewer_assignments__reviewer__user')
        queryset = filter_appraisals_for_actor(
            queryset,
            actor,
            scope=self.request.query_params.get('scope'),
        )

        cycle_id = self.request.query_params.get('cycle_id')
        if cycle_id:
            queryset = queryset.filter(cycle_id=cycle_id)

        status_param = self.request.query_params.get('status')
        if status_param:
            queryset = queryset.filter(status=status_param)

        reviewer_role = self.request.query_params.get('reviewer_role')
        if reviewer_role:
            queryset = queryset.filter(reviewer_assignments__reviewer_role=reviewer_role)

        search = (self.request.query_params.get('search') or '').strip()
        if search:
            queryset = queryset.filter(
                Q(employee__user__first_name__icontains=search)
                | Q(employee__user__last_name__icontains=search)
                | Q(cycle__name__icontains=search)
                | Q(cycle__period_label__icontains=search)
                | Q(template__name__icontains=search)
            )

        return queryset.distinct().order_by('-updated_at')

    def perform_create(self, serializer):
        actor = _actor_from_request(self.request)
        employee = serializer.validated_data['employee']
        cycle = serializer.validated_data['cycle']
        template = serializer.validated_data['template']

        if any(item.org_id != actor.org_id for item in [employee, cycle, template]):
            raise PermissionDenied('Cross-tenant appraisal creation is not allowed')

        serializer.instance, _created = _create_appraisal_for_employee(
            org=actor.org,
            employee=employee,
            cycle=cycle,
            template=template,
        )

    @extend_schema(summary='Start review for one employee', request=StartReviewSerializer, responses={201: AppraisalRecordSerializer, 400: dict})
    @action(detail=False, methods=['post'], url_path='start')
    def start(self, request):
        actor = _actor_from_request(request)
        serializer = StartReviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        payload = serializer.validated_data

        employee = EmployeeProfile.objects.select_related('manager', 'department', 'user').filter(
            org=actor.org,
            id=payload['employee'],
            is_active=True,
        ).first()
        if employee is None:
            return Response({'error': 'Employee not found'}, status=status.HTTP_404_NOT_FOUND)
        if actor.role == EmployeeProfile.Role.MANAGER and employee.manager_id != actor.id:
            raise PermissionDenied('Managers can only start reviews for their direct reports')
        if actor.role not in {EmployeeProfile.Role.MANAGER, EmployeeProfile.Role.ADMIN}:
            raise PermissionDenied('Only managers and admins can start reviews')

        cycle = PerformanceCycle.objects.filter(org=actor.org, id=payload['cycle']).first()
        if cycle is None:
            return Response({'error': 'Review period not found'}, status=status.HTTP_404_NOT_FOUND)

        if payload.get('template'):
            template = PerformanceTemplate.objects.filter(
                org=actor.org,
                id=payload['template'],
                status=PerformanceTemplate.Status.ACTIVE,
            ).first()
            if template is None:
                return Response(
                    {'error': 'Selected review form is not active or does not exist'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        else:
            try:
                template = TemplateResolver.resolve(actor.org, employee, cycle)
            except ValueError as exc:
                return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        appraisal, created = _create_appraisal_for_employee(
            org=actor.org,
            employee=employee,
            cycle=cycle,
            template=template,
        )
        if not created:
            return Response(
                {
                    'error': 'This employee already has a review for the selected review period',
                    'appraisal': AppraisalRecordSerializer(appraisal).data,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        return Response(AppraisalRecordSerializer(appraisal).data, status=status.HTTP_201_CREATED)

    def _get_action_payload(self, request) -> dict:
        serializer = AppraisalActionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return serializer.validated_data

    def _get_action_assignment(
        self,
        appraisal: AppraisalRecord,
        actor: EmployeeProfile,
    ) -> tuple[dict[str, object], AppraisalReviewerAssignment | None]:
        actor_context = build_actor_context(appraisal, actor)
        return actor_context, get_current_assignment(appraisal, actor)

    def _assert_action_allowed(
        self,
        actor_context: dict[str, object],
        action_flag: str,
    ) -> Response | None:
        if not actor_context.get('can_view'):
            return Response(
                {'error': 'You do not have access to this appraisal'},
                status=status.HTTP_403_FORBIDDEN,
            )

        if not actor_context.get(action_flag):
            return Response(
                {'error': 'You are not allowed to perform this action on this appraisal'},
                status=status.HTTP_403_FORBIDDEN,
            )

        return None

    def _save_draft_impl(self, request, pk=None):
        appraisal = self.get_object()
        actor = _actor_from_request(request)
        payload = self._get_action_payload(request)
        actor_context, assignment = self._get_action_assignment(appraisal, actor)

        denied = self._assert_action_allowed(actor_context, 'can_save_draft')
        if denied:
            return denied
        if assignment is None:
            return Response({'error': 'No editable assignment found'}, status=status.HTTP_400_BAD_REQUEST)

        _upsert_responses(
            appraisal,
            assignment,
            actor,
            payload.get('responses', []),
            submit=False,
        )
        _set_assignment_in_progress(assignment)

        if appraisal.employee_id == actor.id and appraisal.status == AppraisalRecord.Status.ASSIGNED:
            appraisal.status = AppraisalRecord.Status.SELF_REVIEW
            appraisal.save(update_fields=['status'])

        log_action(
            org=appraisal.org,
            actor=actor,
            action='appraisal_save_draft',
            entity_type='AppraisalRecord',
            entity_id=str(appraisal.id),
            after={'assignment_id': str(assignment.id)},
        )

        return Response(
            {'status': 'draft_saved', 'message': 'Draft saved'},
            status=status.HTTP_200_OK,
        )

    @extend_schema(summary='Save appraisal draft', request=AppraisalActionSerializer)
    @action(detail=True, methods=['post'], url_path='save-draft')
    def save_draft(self, request, pk=None):
        return self._save_draft_impl(request, pk)

    @extend_schema(exclude=True)
    @action(detail=True, methods=['post'], url_path='save_draft')
    def save_draft_legacy(self, request, pk=None):
        return self._save_draft_impl(request, pk)

    def _submit_self_impl(self, request, pk=None):
        appraisal = self.get_object()
        actor = _actor_from_request(request)
        payload = self._get_action_payload(request)
        actor_context, assignment = self._get_action_assignment(appraisal, actor)

        denied = self._assert_action_allowed(actor_context, 'can_submit_self')
        if denied:
            return denied
        if assignment is None:
            return Response({'error': 'No self-assessment assignment found'}, status=status.HTTP_400_BAD_REQUEST)

        _upsert_responses(
            appraisal,
            assignment,
            actor,
            payload.get('responses', []),
            submit=True,
        )
        _mark_assignment_submitted(assignment)

        try:
            AppraisalWorkflow.transition(
                appraisal=appraisal,
                to_status=AppraisalRecord.Status.UNDER_REVIEW,
                actor=actor,
                comment='Employee submitted self-review',
            )
        except (InvalidTransitionError, PermissionDeniedError) as exc:
            return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        return Response(
            {'status': 'submitted', 'message': 'Self review submitted'},
            status=status.HTTP_200_OK,
        )

    @extend_schema(summary='Submit self review', request=AppraisalActionSerializer)
    @action(detail=True, methods=['post'], url_path='submit-self')
    def submit_self(self, request, pk=None):
        return self._submit_self_impl(request, pk)

    @extend_schema(summary='Submit self review (legacy)', request=AppraisalActionSerializer)
    @action(detail=True, methods=['post'], url_path='submit')
    def submit(self, request, pk=None):
        return self._submit_self_impl(request, pk)

    @extend_schema(summary='Submit primary reviewer appraisal', request=AppraisalActionSerializer)
    @action(detail=True, methods=['post'], url_path='submit-primary')
    def submit_primary(self, request, pk=None):
        appraisal = self.get_object()
        actor = _actor_from_request(request)
        payload = self._get_action_payload(request)
        actor_context, assignment = self._get_action_assignment(appraisal, actor)

        denied = self._assert_action_allowed(actor_context, 'can_submit_review')
        if denied:
            return denied
        if assignment is None:
            return Response({'error': 'No review assignment found'}, status=status.HTTP_400_BAD_REQUEST)
        if assignment.reviewer_role != AppraisalReviewerAssignment.ReviewerRole.PRIMARY:
            return Response(
                {'error': 'Only the primary reviewer can submit the official appraisal review'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        _upsert_responses(
            appraisal,
            assignment,
            actor,
            payload.get('responses', []),
            submit=True,
        )
        _mark_assignment_submitted(assignment)
        ScoringEngine.calculate_official_score(appraisal)

        try:
            AppraisalWorkflow.transition(
                appraisal=appraisal,
                to_status=AppraisalRecord.Status.READY,
                actor=actor,
                comment='Primary reviewer submitted official review',
            )
        except (InvalidTransitionError, PermissionDeniedError) as exc:
            return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        return Response(
            {'status': 'submitted', 'message': 'Manager review submitted'},
            status=status.HTTP_200_OK,
        )

    @extend_schema(summary='Publish appraisal', request=AppraisalActionSerializer)
    @action(detail=True, methods=['post'], url_path='publish')
    def publish(self, request, pk=None):
        appraisal = self.get_object()
        actor = _actor_from_request(request)
        payload = self._get_action_payload(request)
        actor_context, assignment = self._get_action_assignment(appraisal, actor)

        denied = self._assert_action_allowed(actor_context, 'can_publish')
        if denied:
            return denied

        try:
            AppraisalWorkflow.transition(
                appraisal=appraisal,
                to_status=AppraisalRecord.Status.PUBLISHED,
                actor=actor,
                comment=payload.get('note') or 'Appraisal published',
            )
        except (InvalidTransitionError, PermissionDeniedError) as exc:
            return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        appraisal.published_at = timezone.now()
        appraisal.save(update_fields=['published_at'])
        _create_or_update_signoff(
            appraisal=appraisal,
            actor=actor,
            signoff_role=AppraisalSignoff.SignoffRole.HR,
            action_value=AppraisalSignoff.Action.APPROVE,
            comment=payload.get('note') or '',
            reviewer_assignment=assignment,
        )

        return Response(
            {'status': 'published', 'message': 'Appraisal published'},
            status=status.HTTP_200_OK,
        )

    @extend_schema(summary='Acknowledge appraisal', request=AppraisalActionSerializer)
    @action(detail=True, methods=['post'], url_path='acknowledge')
    def acknowledge(self, request, pk=None):
        appraisal = self.get_object()
        actor = _actor_from_request(request)
        payload = self._get_action_payload(request)
        actor_context, _assignment = self._get_action_assignment(appraisal, actor)

        denied = self._assert_action_allowed(actor_context, 'can_acknowledge')
        if denied:
            return denied

        try:
            AppraisalWorkflow.transition(
                appraisal=appraisal,
                to_status=AppraisalRecord.Status.ACKNOWLEDGED,
                actor=actor,
                comment=payload.get('comment') or 'Appraisal acknowledged',
            )
        except (InvalidTransitionError, PermissionDeniedError) as exc:
            return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        appraisal.acknowledged_at = timezone.now()
        appraisal.save(update_fields=['acknowledged_at'])
        _create_or_update_signoff(
            appraisal=appraisal,
            actor=actor,
            signoff_role=AppraisalSignoff.SignoffRole.EMPLOYEE,
            action_value=AppraisalSignoff.Action.ACKNOWLEDGE,
            comment=payload.get('comment') or '',
        )

        return Response(
            {'status': 'acknowledged', 'message': 'Appraisal acknowledged'},
            status=status.HTTP_200_OK,
        )


@extend_schema_view(
    list=extend_schema(summary='List reviewer assignments'),
    retrieve=extend_schema(summary='Get reviewer assignment'),
    create=extend_schema(summary='Create reviewer assignment'),
    update=extend_schema(summary='Update reviewer assignment'),
    destroy=extend_schema(summary='Delete reviewer assignment'),
)
@extend_schema(tags=['Performance - Appraisals'])
class AppraisalReviewerAssignmentViewSet(viewsets.ModelViewSet):
    queryset = AppraisalReviewerAssignment.objects.select_related('reviewer__user', 'appraisal')
    serializer_class = ReviewerAssignmentSerializer
    permission_classes = [IsManagerOrAdmin]

    def get_queryset(self):
        return super().get_queryset().filter(org=_actor_from_request(self.request).org)


@extend_schema_view(
    list=extend_schema(summary='List appraisal responses'),
    retrieve=extend_schema(summary='Get appraisal response'),
    create=extend_schema(summary='Create appraisal response'),
    update=extend_schema(summary='Update appraisal response'),
    destroy=extend_schema(summary='Delete appraisal response'),
)
@extend_schema(tags=['Performance - Appraisals'])
class AppraisalResponseViewSet(viewsets.ModelViewSet):
    queryset = AppraisalResponse.objects.select_related(
        'template_item',
        'reviewer_assignment__reviewer__user',
        'actor__user',
    )
    serializer_class = AppraisalResponseSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        actor = _actor_from_request(self.request)
        queryset = super().get_queryset().filter(org=actor.org)
        if actor.role == EmployeeProfile.Role.ADMIN:
            return queryset
        return queryset.filter(
            Q(appraisal__employee=actor)
            | Q(appraisal__reviewer_assignments__reviewer=actor)
        ).distinct()


@extend_schema_view(
    list=extend_schema(summary='List development plans'),
    retrieve=extend_schema(summary='Get development plan'),
    create=extend_schema(summary='Create development plan'),
    update=extend_schema(summary='Update development plan'),
    destroy=extend_schema(summary='Delete development plan'),
)
@extend_schema(tags=['Performance - Development Plans'])
class DevelopmentPlanViewSet(viewsets.ModelViewSet):
    queryset = DevelopmentPlan.objects.select_related('appraisal', 'owner__user')
    serializer_class = DevelopmentPlanSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        actor = _actor_from_request(self.request)
        queryset = super().get_queryset().filter(org=actor.org)
        reviewer_filter = Q(
            appraisal__reviewer_assignments__reviewer=actor,
            appraisal__reviewer_assignments__reviewer_role__in=OFFICIAL_REVIEWER_ROLES,
        )

        if actor.role == actor.Role.ADMIN:
            return queryset

        if actor.role == actor.Role.MANAGER:
            return queryset.filter(Q(owner=actor) | reviewer_filter).distinct()

        return queryset.filter(owner=actor)


@extend_schema(tags=['Performance - Development Plans'])
class AppraisalDevelopmentPlanListView(generics.ListCreateAPIView):
    serializer_class = DevelopmentPlanSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = None

    def _get_appraisal(self) -> AppraisalRecord:
        actor = _actor_from_request(self.request)
        appraisal = generics.get_object_or_404(
            AppraisalRecord.objects.select_related('employee__user').prefetch_related(
                'reviewer_assignments',
            ),
            id=self.kwargs['appraisal_id'],
            org=actor.org,
        )
        if not can_view_appraisal(appraisal, actor):
            raise PermissionDenied('You do not have access to this appraisal')
        return appraisal

    def get_queryset(self):
        if getattr(self, 'swagger_fake_view', False):
            return DevelopmentPlan.objects.none()
        appraisal = self._get_appraisal()
        return DevelopmentPlan.objects.filter(
            org=appraisal.org,
            appraisal=appraisal,
        ).select_related('owner__user')

    def perform_create(self, serializer):
        actor = _actor_from_request(self.request)
        appraisal = self._get_appraisal()
        actor_context = build_actor_context(appraisal, actor)

        if not (actor_context.get('is_subject') or actor_context.get('can_manage_workflow')):
            raise PermissionDenied('You cannot create development plans for this appraisal')

        serializer.save(org=actor.org, appraisal=appraisal)


@extend_schema(tags=['Performance - People'])
class PerformancePeopleView(generics.GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = PerformancePersonReviewSerializer
    queryset = EmployeeProfile.objects.none()

    @extend_schema(responses={200: PerformancePersonReviewSerializer(many=True)})
    def get(self, request):
        actor = _actor_from_request(request)
        if actor.role == EmployeeProfile.Role.MANAGER:
            people = EmployeeProfile.objects.select_related(
                'user',
                'department',
                'manager__user',
            ).filter(org=actor.org, manager=actor, is_active=True)
        elif actor.role == EmployeeProfile.Role.ADMIN:
            people = EmployeeProfile.objects.select_related(
                'user',
                'department',
                'manager__user',
            ).filter(org=actor.org, is_active=True)
        else:
            people = EmployeeProfile.objects.none()

        people = list(people.order_by('user__first_name', 'user__last_name'))
        person_ids = [person.id for person in people]
        reviews = list(
            AppraisalRecord.objects.select_related(
                'employee__user',
                'employee_department_snapshot',
                'cycle',
                'template',
            )
            .prefetch_related('reviewer_assignments__reviewer__user')
            .filter(org=actor.org, employee_id__in=person_ids)
            .order_by('-cycle__start_date', '-updated_at')
        )

        current_by_employee = {}
        last_by_employee = {}
        active_statuses = {
            AppraisalRecord.Status.ASSIGNED,
            AppraisalRecord.Status.SELF_REVIEW,
            AppraisalRecord.Status.UNDER_REVIEW,
            AppraisalRecord.Status.READY,
            AppraisalRecord.Status.PENDING_SIGNOFF,
        }
        for review in reviews:
            last_by_employee.setdefault(review.employee_id, review)
            if review.status in active_statuses:
                current_by_employee.setdefault(review.employee_id, review)

        data = [
            _serialize_person_review(
                person,
                current_review=current_by_employee.get(person.id),
                last_review=last_by_employee.get(person.id),
            )
            for person in people
        ]
        return Response(PerformancePersonReviewSerializer(data, many=True).data)


@extend_schema(tags=['Performance - Reporting'])
class HRPerformanceDashboardView(generics.GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = HRPerformanceDashboardSerializer

    @extend_schema(responses={200: HRPerformanceDashboardSerializer})
    def get(self, request):
        actor = _actor_from_request(request)
        if actor.role != actor.Role.ADMIN:
            return Response(
                {'error': 'Only admins can access the HR dashboard'},
                status=status.HTTP_403_FORBIDDEN,
            )

        cycle_id = request.query_params.get('cycle_id')
        appraisals = AppraisalRecord.objects.select_related(
            'employee__user',
            'cycle',
            'template',
            'employee_department_snapshot',
        ).filter(org=actor.org)
        if cycle_id:
            appraisals = appraisals.filter(cycle_id=cycle_id)

        cycles = PerformanceCycle.objects.filter(org=actor.org).order_by('-start_date')

        payload = {
            'summary': {
                **appraisals.aggregate(
                    total_appraisals=Count('id', distinct=True),
                    awaiting_self_review=Count(
                        'id',
                        filter=Q(status=AppraisalRecord.Status.SELF_REVIEW),
                        distinct=True,
                    ),
                    awaiting_manager_review=Count(
                        'id',
                        filter=Q(status=AppraisalRecord.Status.UNDER_REVIEW),
                        distinct=True,
                    ),
                    pending_signoff=Count(
                        'id',
                        filter=Q(status=AppraisalRecord.Status.PENDING_SIGNOFF),
                        distinct=True,
                    ),
                    published=Count(
                        'id',
                        filter=Q(status=AppraisalRecord.Status.PUBLISHED),
                        distinct=True,
                    ),
                    acknowledged=Count(
                        'id',
                        filter=Q(status=AppraisalRecord.Status.ACKNOWLEDGED),
                        distinct=True,
                    ),
                ),
            },
            'by_status': _serialize_status_counts(appraisals),
            'cycles': PerformanceCycleSerializer(cycles, many=True).data,
            'recent_appraisals': AppraisalRecordSummarySerializer(
                appraisals.order_by('-updated_at')[:5],
                many=True,
            ).data,
        }
        return Response(payload)


@extend_schema(tags=['Performance - Reporting'])
class ManagerPerformanceDashboardView(generics.GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = ManagerPerformanceDashboardSerializer

    @extend_schema(responses={200: ManagerPerformanceDashboardSerializer})
    def get(self, request):
        actor = _actor_from_request(request)
        cycle_id = request.query_params.get('cycle_id')

        appraisals = filter_appraisals_for_actor(
            AppraisalRecord.objects.select_related(
                'employee__user',
                'cycle',
                'template',
                'employee_department_snapshot',
            ),
            actor,
            scope='manager',
        )
        if cycle_id:
            appraisals = appraisals.filter(cycle_id=cycle_id)

        today = timezone.localdate()
        payload = {
            'summary': {
                **appraisals.aggregate(
                    assigned_reviews=Count('id', distinct=True),
                    submitted_reviews=Count(
                        'id',
                        filter=Q(
                            reviewer_assignments__reviewer=actor,
                            reviewer_assignments__reviewer_role=AppraisalReviewerAssignment.ReviewerRole.PRIMARY,
                            reviewer_assignments__status=AppraisalReviewerAssignment.Status.SUBMITTED,
                        ),
                        distinct=True,
                    ),
                    overdue_reviews=Count(
                        'id',
                        filter=Q(
                            reviewer_assignments__reviewer=actor,
                            reviewer_assignments__reviewer_role=AppraisalReviewerAssignment.ReviewerRole.PRIMARY,
                            reviewer_assignments__status__in=[
                                AppraisalReviewerAssignment.Status.PENDING,
                                AppraisalReviewerAssignment.Status.IN_PROGRESS,
                            ],
                            reviewer_assignments__due_date__lt=today,
                        ),
                        distinct=True,
                    ),
                    published_team_reviews=Count(
                        'id',
                        filter=Q(status=AppraisalRecord.Status.PUBLISHED),
                        distinct=True,
                    ),
                ),
            },
            'by_status': _serialize_status_counts(appraisals),
            'appraisals': AppraisalRecordSummarySerializer(
                appraisals.order_by('-updated_at'),
                many=True,
            ).data,
        }
        return Response(payload)
