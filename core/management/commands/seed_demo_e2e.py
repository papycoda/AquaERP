from __future__ import annotations

from datetime import date
from decimal import Decimal
import json

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from attendance.models import AttendanceEvent
from core.auth_provisioning import ensure_user_employee_profile
from core.models import (
    Assignment,
    Client,
    ClientSite,
    Department,
    EmployeeProfile,
    LegalEntity,
    Org,
    Project,
    User,
)
from exceptions.models import ExceptionFlag
from leave.models import LeaveBalance, LeaveRequest, LeaveType
from notifications.models import Notification
from performance.models import (
    AppraisalRecord,
    AppraisalResponse,
    AppraisalReviewerAssignment,
    AppraisalSectionScore,
    AppraisalSignoff,
    PerformanceCycle,
    PerformanceTemplate,
    PerformanceTemplateItem,
    PerformanceTemplateScope,
    PerformanceTemplateSection,
    RatingScale,
    RatingScaleOption,
)
from performance.serializers import PerformanceTemplateSerializer
from timesheets.models import Timesheet


class Command(BaseCommand):
    help = 'Seed deterministic local demo data for live browser E2E validation.'

    password = 'StrongPass123!'
    org_name = 'AquaERP E2E Demo Org'

    @transaction.atomic
    def handle(self, *args, **options):
        org = self._upsert_org()
        legal_entity = self._upsert_legal_entity(org)
        operations = self._upsert_department(org, legal_entity, 'Operations')
        people_ops = self._upsert_department(org, legal_entity, 'People Operations')

        admin = self._upsert_user(
            org=org,
            legal_entity=legal_entity,
            department=people_ops,
            email='admin@demo.aquaerp.local',
            first_name='Ada',
            last_name='Admin',
            role=EmployeeProfile.Role.ADMIN,
            is_it_staff=True,
        )
        manager = self._upsert_user(
            org=org,
            legal_entity=legal_entity,
            department=operations,
            email='manager@demo.aquaerp.local',
            first_name='Manny',
            last_name='Manager',
            role=EmployeeProfile.Role.MANAGER,
            manager=admin,
        )
        employee = self._upsert_user(
            org=org,
            legal_entity=legal_entity,
            department=operations,
            email='employee@demo.aquaerp.local',
            first_name='Eve',
            last_name='Employee',
            role=EmployeeProfile.Role.EMPLOYEE,
            manager=manager,
        )

        client = self._upsert_client(org)
        project = self._upsert_project(org, client)
        site = self._upsert_site(org, client)
        self._upsert_assignment(org, employee, legal_entity, client, project, site)
        self._reset_runtime_state(org, employee, manager, admin)
        self._upsert_leave_data(org, employee, manager)

        rating_scale = self._upsert_rating_scale(org)
        template = self._upsert_template(org, rating_scale, operations, admin)
        cycle = self._upsert_cycle(org, template)
        appraisal = self._reset_appraisal(org, cycle, template, employee, manager)

        self.stdout.write(self.style.SUCCESS('Demo E2E data is ready.'))
        self.stdout.write('Users:')
        self.stdout.write(f'  employee: employee@demo.aquaerp.local / {self.password}')
        self.stdout.write(f'  manager:  manager@demo.aquaerp.local / {self.password}')
        self.stdout.write(f'  admin:    admin@demo.aquaerp.local / {self.password}')
        self.stdout.write(f'Appraisal: {appraisal.id}')

    def _reset_runtime_state(
        self,
        org: Org,
        employee: EmployeeProfile,
        manager: EmployeeProfile,
        admin: EmployeeProfile,
    ) -> None:
        AttendanceEvent.objects.filter(org=org, employee=employee).delete()
        Timesheet.objects.filter(org=org, employee=employee).delete()
        ExceptionFlag.objects.filter(org=org, employee=employee).delete()
        Notification.objects.filter(org=org, recipient__in=[employee.user, manager.user, admin.user]).delete()
        LeaveRequest.objects.filter(org=org, employee=employee).delete()

    def _upsert_org(self) -> Org:
        org, _created = Org.objects.get_or_create(name=self.org_name)
        return org

    def _upsert_legal_entity(self, org: Org) -> LegalEntity:
        legal_entity, _created = LegalEntity.objects.update_or_create(
            org=org,
            code='AQUA-NG',
            defaults={'name': 'AquaERP Nigeria'},
        )
        return legal_entity

    def _upsert_department(self, org: Org, legal_entity: LegalEntity, name: str) -> Department:
        department, _created = Department.objects.update_or_create(
            org=org,
            legal_entity=legal_entity,
            name=name,
            defaults={},
        )
        return department

    def _upsert_user(
        self,
        *,
        org: Org,
        legal_entity: LegalEntity,
        department: Department,
        email: str,
        first_name: str,
        last_name: str,
        role: str,
        manager: EmployeeProfile | None = None,
        is_it_staff: bool = False,
    ) -> EmployeeProfile:
        user, created = User.objects.get_or_create(
            email=email,
            defaults={
                'first_name': first_name,
                'last_name': last_name,
                'is_active': True,
            },
        )
        if not created:
            user.first_name = first_name
            user.last_name = last_name
            user.is_active = True
        user.set_password(self.password)
        user.save()

        profile = ensure_user_employee_profile(user)
        profile.org = org
        profile.primary_legal_entity = legal_entity
        profile.department = department
        profile.manager = manager
        profile.role = role
        profile.is_it_staff = is_it_staff
        profile.is_active = True
        profile.save()
        return profile

    def _upsert_client(self, org: Org) -> Client:
        client, _created = Client.objects.update_or_create(
            org=org,
            name='Bluewater Logistics',
            defaults={},
        )
        return client

    def _upsert_project(self, org: Org, client: Client) -> Project:
        project, _created = Project.objects.update_or_create(
            org=org,
            client=client,
            name='Port Inventory Audit',
            defaults={},
        )
        return project

    def _upsert_site(self, org: Org, client: Client) -> ClientSite:
        site, _created = ClientSite.objects.update_or_create(
            org=org,
            client=client,
            name='Tin Can Hub',
            defaults={
                'address': 'Terminal B, Lagos',
                'lat': Decimal('6.4300000'),
                'lng': Decimal('3.3600000'),
                'radius_m': 120,
            },
        )
        return site

    def _upsert_assignment(
        self,
        org: Org,
        employee: EmployeeProfile,
        legal_entity: LegalEntity,
        client: Client,
        project: Project,
        site: ClientSite,
    ) -> Assignment:
        assignment, _created = Assignment.objects.update_or_create(
            org=org,
            employee=employee,
            project=project,
            defaults={
                'legal_entity': legal_entity,
                'client': client,
                'site': site,
                'policy': Assignment.Policy.STRICT_SITE,
                'start_date': date(2026, 4, 1),
                'end_date': None,
                'is_active': True,
            },
        )
        return assignment

    def _upsert_leave_data(
        self,
        org: Org,
        employee: EmployeeProfile,
        manager: EmployeeProfile,
    ) -> None:
        annual_leave, _created = LeaveType.objects.update_or_create(
            org=org,
            name='Annual Leave',
            defaults={'default_allowance_days': 20},
        )
        LeaveBalance.objects.update_or_create(
            org=org,
            employee=employee,
            leave_type=annual_leave,
            year=2026,
            defaults={'balance_days': Decimal('15.00')},
        )
        LeaveRequest.objects.update_or_create(
            org=org,
            employee=employee,
            leave_type=annual_leave,
            start_date=date(2026, 4, 21),
            end_date=date(2026, 4, 22),
            defaults={
                'working_days': Decimal('2.00'),
                'status': LeaveRequest.Status.PENDING,
                'approver': manager,
                'reason': 'Demo leave request for UI validation',
                'rejection_reason': '',
                'decided_at': None,
            },
        )

    def _upsert_rating_scale(self, org: Org) -> RatingScale:
        scale, _created = RatingScale.objects.update_or_create(
            org=org,
            code='DEMO-1-5',
            defaults={
                'name': 'Demo 1-5 Scale',
                'min_value': Decimal('1.00'),
                'max_value': Decimal('5.00'),
                'normalized_to': Decimal('100.00'),
                'is_default': True,
                'is_active': True,
            },
        )
        options = [
            (Decimal('1.00'), 'Poor', 'Below expectations'),
            (Decimal('2.00'), 'Fair', 'Needs improvement'),
            (Decimal('3.00'), 'Good', 'Meets expectations'),
            (Decimal('4.00'), 'Very Good', 'Exceeds expectations'),
            (Decimal('5.00'), 'Excellent', 'Outstanding performance'),
        ]
        option_ids = []
        for index, (value, label, description) in enumerate(options, start=1):
            option, _created = RatingScaleOption.objects.update_or_create(
                org=org,
                rating_scale=scale,
                value=value,
                defaults={
                    'label': label,
                    'description': description,
                    'sort_order': index,
                },
            )
            option_ids.append(option.id)
        RatingScaleOption.objects.filter(org=org, rating_scale=scale).exclude(
            id__in=option_ids
        ).delete()
        return scale

    def _upsert_template(
        self,
        org: Org,
        rating_scale: RatingScale,
        department: Department,
        actor: EmployeeProfile,
    ) -> PerformanceTemplate:
        template, _created = PerformanceTemplate.objects.get_or_create(
            org=org,
            code='DEMO-H1-2026',
            version=1,
            defaults={
                'name': 'Demo Operations H1 Review',
                'status': PerformanceTemplate.Status.ACTIVE,
                'scoring_model': 'PRIMARY_ONLY',
                'scoring_params': {},
                'normalization_target': Decimal('100.00'),
                'signoff_policy': {'requires_hr_publish': True},
                'activated_at': timezone.now(),
                'activated_by': actor,
            },
        )
        if template.status != PerformanceTemplate.Status.ACTIVE:
            template.status = PerformanceTemplate.Status.ACTIVE
            template.activated_at = timezone.now()
            template.activated_by = actor
            template.save(update_fields=['status', 'activated_at', 'activated_by'])

        section, _created = PerformanceTemplateSection.objects.update_or_create(
            org=org,
            template=template,
            key='core',
            defaults={
                'title': 'Core Performance',
                'section_type': PerformanceTemplateSection.SectionType.RATING,
                'weight': Decimal('1.00'),
                'sort_order': 1,
                'is_scored': True,
                'is_required': True,
            },
        )
        rating_item, _created = PerformanceTemplateItem.objects.update_or_create(
            org=org,
            section=section,
            key='quality-of-work',
            defaults={
                'label': 'Quality of Work',
                'description': 'Rate overall delivery quality for this cycle.',
                'item_type': PerformanceTemplateItem.ItemType.RATING,
                'weight': Decimal('1.00'),
                'rating_scale': rating_scale,
                'is_required': True,
                'affects_score': True,
                'sort_order': 1,
                'metadata': {},
            },
        )
        summary_item, _created = PerformanceTemplateItem.objects.update_or_create(
            org=org,
            section=section,
            key='overall-summary',
            defaults={
                'label': 'Overall Summary',
                'description': 'Capture the key accomplishments, blockers, and review notes.',
                'item_type': PerformanceTemplateItem.ItemType.TEXT,
                'weight': Decimal('1.00'),
                'rating_scale': None,
                'is_required': True,
                'affects_score': False,
                'sort_order': 2,
                'metadata': {},
            },
        )
        scope, _created = PerformanceTemplateScope.objects.update_or_create(
            org=org,
            template=template,
            department=department,
            defaults={'priority': 100, 'is_active': True},
        )
        PerformanceTemplateItem.objects.filter(org=org, section=section).exclude(
            id__in=[rating_item.id, summary_item.id]
        ).delete()
        PerformanceTemplateSection.objects.filter(org=org, template=template).exclude(
            id=section.id
        ).delete()
        PerformanceTemplateScope.objects.filter(org=org, template=template).exclude(
            id=scope.id
        ).delete()
        return template

    def _upsert_cycle(self, org: Org, template: PerformanceTemplate) -> PerformanceCycle:
        cycle, _created = PerformanceCycle.objects.update_or_create(
            org=org,
            code='DEMO-H1-2026',
            defaults={
                'name': 'Demo H1 2026 Performance Cycle',
                'frequency': 'HALF_YEARLY',
                'period_label': 'H1 2026',
                'start_date': date(2026, 4, 1),
                'self_review_deadline': date(2026, 4, 15),
                'reviewer_deadline': date(2026, 4, 22),
                'signoff_deadline': date(2026, 4, 29),
                'lock_date': date(2026, 5, 6),
                'status': PerformanceCycle.Status.OPEN_SELF_REVIEW,
                'default_template': template,
            },
        )
        return cycle

    def _reset_appraisal(
        self,
        org: Org,
        cycle: PerformanceCycle,
        template: PerformanceTemplate,
        employee: EmployeeProfile,
        manager: EmployeeProfile,
    ) -> AppraisalRecord:
        template_snapshot = json.loads(
            json.dumps(PerformanceTemplateSerializer(template).data, default=str)
        )
        appraisal, _created = AppraisalRecord.objects.get_or_create(
            org=org,
            cycle=cycle,
            employee=employee,
            defaults={
                'employee_department_snapshot': employee.department,
                'employee_manager_snapshot': manager,
                'template': template,
                'template_version': template.version,
                'template_snapshot': template_snapshot,
                'status': AppraisalRecord.Status.ASSIGNED,
            },
        )

        appraisal.employee_department_snapshot = employee.department
        appraisal.employee_manager_snapshot = manager
        appraisal.template = template
        appraisal.template_version = template.version
        appraisal.template_snapshot = template_snapshot
        appraisal.status = AppraisalRecord.Status.ASSIGNED
        appraisal.official_score = None
        appraisal.official_rating_label = ''
        appraisal.self_score = None
        appraisal.variance_score = None
        appraisal.published_at = None
        appraisal.acknowledged_at = None
        appraisal.save()

        AppraisalResponse.objects.filter(org=org, appraisal=appraisal).delete()
        AppraisalSectionScore.objects.filter(org=org, appraisal=appraisal).delete()
        AppraisalSignoff.objects.filter(org=org, appraisal=appraisal).delete()

        self_assignment, _created = AppraisalReviewerAssignment.objects.update_or_create(
            org=org,
            appraisal=appraisal,
            reviewer=employee,
            defaults={
                'reviewer_role': AppraisalReviewerAssignment.ReviewerRole.SELF,
                'contribution_mode': AppraisalReviewerAssignment.ContributionMode.OFFICIAL,
                'score_weight': Decimal('1.00'),
                'status': AppraisalReviewerAssignment.Status.PENDING,
                'due_date': cycle.self_review_deadline,
                'submitted_at': None,
            },
        )
        primary_assignment, _created = AppraisalReviewerAssignment.objects.update_or_create(
            org=org,
            appraisal=appraisal,
            reviewer=manager,
            defaults={
                'reviewer_role': AppraisalReviewerAssignment.ReviewerRole.PRIMARY,
                'contribution_mode': AppraisalReviewerAssignment.ContributionMode.OFFICIAL,
                'score_weight': Decimal('1.00'),
                'status': AppraisalReviewerAssignment.Status.PENDING,
                'due_date': cycle.reviewer_deadline,
                'submitted_at': None,
            },
        )

        AppraisalReviewerAssignment.objects.filter(org=org, appraisal=appraisal).exclude(
            id__in=[self_assignment.id, primary_assignment.id]
        ).delete()
        return appraisal
