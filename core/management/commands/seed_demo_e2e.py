from __future__ import annotations

from datetime import date, timedelta
from decimal import Decimal
import json
import os

from django.core.management.base import BaseCommand, CommandError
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

    org_name = 'AquaERP E2E Demo Org'

    @transaction.atomic
    def handle(self, *args, **options):
        self.demo_password = self._get_demo_password()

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
        review_people = [
            employee,
            self._upsert_user(
                org=org,
                legal_entity=legal_entity,
                department=operations,
                email='amit.kumar@demo.aquaerp.local',
                first_name='Amit',
                last_name='Kumar',
                role=EmployeeProfile.Role.EMPLOYEE,
                manager=manager,
            ),
            self._upsert_user(
                org=org,
                legal_entity=legal_entity,
                department=operations,
                email='sneha.iyer@demo.aquaerp.local',
                first_name='Sneha',
                last_name='Iyer',
                role=EmployeeProfile.Role.EMPLOYEE,
                manager=manager,
            ),
            self._upsert_user(
                org=org,
                legal_entity=legal_entity,
                department=operations,
                email='vikram.reddy@demo.aquaerp.local',
                first_name='Vikram',
                last_name='Reddy',
                role=EmployeeProfile.Role.EMPLOYEE,
                manager=manager,
            ),
            self._upsert_user(
                org=org,
                legal_entity=legal_entity,
                department=people_ops,
                email='meera.nair@demo.aquaerp.local',
                first_name='Meera',
                last_name='Nair',
                role=EmployeeProfile.Role.EMPLOYEE,
                manager=manager,
            ),
            self._upsert_user(
                org=org,
                legal_entity=legal_entity,
                department=operations,
                email='rahul.singh@demo.aquaerp.local',
                first_name='Rahul',
                last_name='Singh',
                role=EmployeeProfile.Role.EMPLOYEE,
                manager=manager,
            ),
        ]

        client = self._upsert_client(org)
        project = self._upsert_project(org, client)
        site = self._upsert_site(org, client)
        for review_person in review_people:
            self._upsert_assignment(org, review_person, legal_entity, client, project, site)
        self._reset_runtime_state(org, employee, manager, admin)
        self._upsert_leave_data(org, employee, manager)

        rating_scale = self._upsert_rating_scale(org)
        template = self._upsert_template(org, rating_scale, operations, admin)
        cycle = self._upsert_cycle(org, template)
        appraisals = self._reset_demo_appraisals(org, cycle, template, review_people, manager, admin)
        appraisals.extend(self._reset_employee_review_history(org, template, employee, manager, admin))

        self.stdout.write(self.style.SUCCESS('Demo E2E data is ready.'))
        self.stdout.write('Demo employee, manager, and admin users are ready.')
        self.stdout.write(f'Appraisals: {len(appraisals)} seeded')

    @staticmethod
    def _get_demo_password() -> str:
        password = os.environ.get('AQUAERP_DEMO_PASSWORD')
        if not password or len(password) < 16:
            raise CommandError(
                'Set AQUAERP_DEMO_PASSWORD to a unique value of at least 16 characters.'
            )
        return password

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
        user.set_password(self.demo_password)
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

    def _reset_demo_appraisals(
        self,
        org: Org,
        cycle: PerformanceCycle,
        template: PerformanceTemplate,
        employees: list[EmployeeProfile],
        manager: EmployeeProfile,
        admin: EmployeeProfile,
    ) -> list[AppraisalRecord]:
        specs = [
            {
                'employee': employees[0],
                'status': AppraisalRecord.Status.SELF_REVIEW,
                'self_status': AppraisalReviewerAssignment.Status.IN_PROGRESS,
                'primary_status': AppraisalReviewerAssignment.Status.PENDING,
                'self_score': Decimal('4.00'),
                'self_note': 'Drafted highlights for attendance reliability and daily handoff quality.',
            },
            {
                'employee': employees[1],
                'status': AppraisalRecord.Status.SELF_REVIEW,
                'self_status': AppraisalReviewerAssignment.Status.IN_PROGRESS,
                'primary_status': AppraisalReviewerAssignment.Status.PENDING,
                'self_score': Decimal('4.00'),
                'self_note': 'Delivered the reconciliation backlog and documented handoff risks.',
            },
            {
                'employee': employees[2],
                'status': AppraisalRecord.Status.UNDER_REVIEW,
                'self_status': AppraisalReviewerAssignment.Status.SUBMITTED,
                'primary_status': AppraisalReviewerAssignment.Status.IN_PROGRESS,
                'self_score': Decimal('4.00'),
                'self_note': 'Shipped the monthly close workflow and improved cycle communication.',
                'manager_score': Decimal('4.00'),
                'manager_note': 'Strong delivery. Manager feedback is being finalized.',
            },
            {
                'employee': employees[3],
                'status': AppraisalRecord.Status.READY,
                'self_status': AppraisalReviewerAssignment.Status.SUBMITTED,
                'primary_status': AppraisalReviewerAssignment.Status.SUBMITTED,
                'self_score': Decimal('3.00'),
                'self_note': 'Met core targets and escalated blockers early.',
                'manager_score': Decimal('4.00'),
                'manager_note': 'Consistent sales operations support with clear follow-through.',
            },
            {
                'employee': employees[4],
                'status': AppraisalRecord.Status.PUBLISHED,
                'self_status': AppraisalReviewerAssignment.Status.SUBMITTED,
                'primary_status': AppraisalReviewerAssignment.Status.SUBMITTED,
                'self_score': Decimal('5.00'),
                'self_note': 'Improved HR record quality and closed policy documentation gaps.',
                'manager_score': Decimal('5.00'),
                'manager_note': 'Excellent ownership of HR admin workflows and employee support.',
                'published_at': timezone.now() - timedelta(days=2),
                'publisher': admin,
            },
            {
                'employee': employees[5],
                'status': AppraisalRecord.Status.ACKNOWLEDGED,
                'self_status': AppraisalReviewerAssignment.Status.SUBMITTED,
                'primary_status': AppraisalReviewerAssignment.Status.SUBMITTED,
                'self_score': Decimal('4.00'),
                'self_note': 'Stabilized the operations roster and reduced manual follow-ups.',
                'manager_score': Decimal('4.00'),
                'manager_note': 'Reliable operations lead with practical next-cycle goals.',
                'published_at': timezone.now() - timedelta(days=7),
                'acknowledged_at': timezone.now() - timedelta(days=5),
                'publisher': admin,
            },
        ]

        appraisals = []
        for spec in specs:
            appraisal = self._reset_appraisal(
                org=org,
                cycle=cycle,
                template=template,
                employee=spec['employee'],
                manager=manager,
                status=spec['status'],
                self_status=spec['self_status'],
                primary_status=spec['primary_status'],
                self_score=spec.get('self_score'),
                self_note=spec.get('self_note', ''),
                manager_score=spec.get('manager_score'),
                manager_note=spec.get('manager_note', ''),
                published_at=spec.get('published_at'),
                acknowledged_at=spec.get('acknowledged_at'),
                publisher=spec.get('publisher'),
            )
            appraisals.append(appraisal)
        return appraisals

    def _reset_employee_review_history(
        self,
        org: Org,
        template: PerformanceTemplate,
        employee: EmployeeProfile,
        manager: EmployeeProfile,
        admin: EmployeeProfile,
    ) -> list[AppraisalRecord]:
        history_specs = [
            {
                'cycle': self._upsert_named_cycle(
                    org,
                    template,
                    code='DEMO-H1-2025',
                    name='Demo H1 2025 Performance Cycle',
                    period_label='H1 2025 Cycle',
                    start_date=date(2025, 4, 1),
                    self_review_deadline=date(2025, 4, 15),
                    reviewer_deadline=date(2025, 4, 22),
                    signoff_deadline=date(2025, 4, 29),
                    lock_date=date(2025, 5, 6),
                ),
                'score': Decimal('4.20'),
                'rating': 'Very Good',
                'self_note': 'Maintained steady execution while learning the new timesheet workflow.',
                'manager_note': 'Good progress with clear next steps for exception follow-up.',
            },
            {
                'cycle': self._upsert_named_cycle(
                    org,
                    template,
                    code='DEMO-H2-2025',
                    name='Demo H2 2025 Performance Cycle',
                    period_label='H2 2025 Cycle',
                    start_date=date(2025, 10, 1),
                    self_review_deadline=date(2025, 10, 15),
                    reviewer_deadline=date(2025, 10, 22),
                    signoff_deadline=date(2025, 10, 29),
                    lock_date=date(2025, 11, 5),
                ),
                'score': Decimal('4.30'),
                'rating': 'Very Good',
                'self_note': 'Improved schedule discipline and closed all assigned handoffs.',
                'manager_note': 'Reliable delivery and stronger ownership of site updates.',
            },
        ]

        appraisals = []
        for spec in history_specs:
            appraisal = self._reset_appraisal(
                org=org,
                cycle=spec['cycle'],
                template=template,
                employee=employee,
                manager=manager,
                status=AppraisalRecord.Status.ACKNOWLEDGED,
                self_status=AppraisalReviewerAssignment.Status.SUBMITTED,
                primary_status=AppraisalReviewerAssignment.Status.SUBMITTED,
                self_score=spec['score'],
                self_note=spec['self_note'],
                manager_score=spec['score'],
                manager_note=spec['manager_note'],
                published_at=timezone.now() - timedelta(days=30),
                acknowledged_at=timezone.now() - timedelta(days=28),
                publisher=admin,
            )
            appraisal.official_rating_label = spec['rating']
            appraisal.save(update_fields=['official_rating_label'])
            appraisals.append(appraisal)
        return appraisals

    def _upsert_named_cycle(
        self,
        org: Org,
        template: PerformanceTemplate,
        *,
        code: str,
        name: str,
        period_label: str,
        start_date: date,
        self_review_deadline: date,
        reviewer_deadline: date,
        signoff_deadline: date,
        lock_date: date,
    ) -> PerformanceCycle:
        cycle, _created = PerformanceCycle.objects.update_or_create(
            org=org,
            code=code,
            defaults={
                'name': name,
                'frequency': 'HALF_YEARLY',
                'period_label': period_label,
                'start_date': start_date,
                'self_review_deadline': self_review_deadline,
                'reviewer_deadline': reviewer_deadline,
                'signoff_deadline': signoff_deadline,
                'lock_date': lock_date,
                'status': PerformanceCycle.Status.CLOSED,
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
        *,
        status: str = AppraisalRecord.Status.ASSIGNED,
        self_status: str = AppraisalReviewerAssignment.Status.PENDING,
        primary_status: str = AppraisalReviewerAssignment.Status.PENDING,
        self_score: Decimal | None = None,
        self_note: str = '',
        manager_score: Decimal | None = None,
        manager_note: str = '',
        published_at=None,
        acknowledged_at=None,
        publisher: EmployeeProfile | None = None,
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
        appraisal.status = status
        appraisal.official_score = None
        appraisal.official_rating_label = ''
        appraisal.self_score = None
        appraisal.variance_score = None
        appraisal.published_at = published_at
        appraisal.acknowledged_at = acknowledged_at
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
                'status': self_status,
                'due_date': cycle.self_review_deadline,
                'submitted_at': timezone.now() - timedelta(days=9)
                if self_status == AppraisalReviewerAssignment.Status.SUBMITTED
                else None,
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
                'status': primary_status,
                'due_date': cycle.reviewer_deadline,
                'submitted_at': timezone.now() - timedelta(days=4)
                if primary_status == AppraisalReviewerAssignment.Status.SUBMITTED
                else None,
            },
        )

        AppraisalReviewerAssignment.objects.filter(org=org, appraisal=appraisal).exclude(
            id__in=[self_assignment.id, primary_assignment.id]
        ).delete()

        self._seed_appraisal_responses(
            org=org,
            appraisal=appraisal,
            template=template,
            self_assignment=self_assignment,
            primary_assignment=primary_assignment,
            self_score=self_score,
            self_note=self_note,
            manager_score=manager_score,
            manager_note=manager_note,
        )

        if manager_score is not None:
            appraisal.official_score = manager_score
            appraisal.official_rating_label = self._rating_label(manager_score)
            appraisal.self_score = self_score
            appraisal.variance_score = manager_score - self_score if self_score is not None else None
            appraisal.save(
                update_fields=[
                    'official_score',
                    'official_rating_label',
                    'self_score',
                    'variance_score',
                ]
            )
        elif self_score is not None:
            appraisal.self_score = self_score
            appraisal.save(update_fields=['self_score'])

        if published_at and publisher:
            AppraisalSignoff.objects.update_or_create(
                org=org,
                appraisal=appraisal,
                signoff_role=AppraisalSignoff.SignoffRole.HR,
                defaults={
                    'reviewer_assignment': primary_assignment,
                    'actor': publisher,
                    'action': AppraisalSignoff.Action.APPROVE,
                    'comment': 'Published for demo review history',
                },
            )
        if acknowledged_at:
            AppraisalSignoff.objects.update_or_create(
                org=org,
                appraisal=appraisal,
                signoff_role=AppraisalSignoff.SignoffRole.EMPLOYEE,
                defaults={
                    'reviewer_assignment': self_assignment,
                    'actor': employee,
                    'action': AppraisalSignoff.Action.ACKNOWLEDGE,
                    'comment': 'Acknowledged in demo data',
                },
            )
        return appraisal

    def _seed_appraisal_responses(
        self,
        *,
        org: Org,
        appraisal: AppraisalRecord,
        template: PerformanceTemplate,
        self_assignment: AppraisalReviewerAssignment,
        primary_assignment: AppraisalReviewerAssignment,
        self_score: Decimal | None,
        self_note: str,
        manager_score: Decimal | None,
        manager_note: str,
    ) -> None:
        items = list(
            PerformanceTemplateItem.objects.filter(
                org=org,
                section__template=template,
            ).select_related('section')
        )
        rating_item = next((item for item in items if item.item_type == item.ItemType.RATING), None)
        summary_item = next((item for item in items if item.item_type == item.ItemType.TEXT), None)

        def upsert_response(
            assignment: AppraisalReviewerAssignment,
            score: Decimal | None,
            note: str,
            submitted: bool,
        ) -> None:
            if rating_item and score is not None:
                AppraisalResponse.objects.update_or_create(
                    org=org,
                    appraisal=appraisal,
                    reviewer_assignment=assignment,
                    template_item=rating_item,
                    defaults={
                        'actor': assignment.reviewer,
                        'numeric_value': score,
                        'text_value': '',
                        'json_value': {},
                        'is_submitted': submitted,
                    },
                )
            if summary_item and note:
                AppraisalResponse.objects.update_or_create(
                    org=org,
                    appraisal=appraisal,
                    reviewer_assignment=assignment,
                    template_item=summary_item,
                    defaults={
                        'actor': assignment.reviewer,
                        'numeric_value': None,
                        'text_value': note,
                        'json_value': {},
                        'is_submitted': submitted,
                    },
                )

        upsert_response(
            self_assignment,
            self_score,
            self_note,
            self_assignment.status == AppraisalReviewerAssignment.Status.SUBMITTED,
        )
        upsert_response(
            primary_assignment,
            manager_score,
            manager_note,
            primary_assignment.status == AppraisalReviewerAssignment.Status.SUBMITTED,
        )

    def _rating_label(self, score: Decimal) -> str:
        if score >= Decimal('5.00'):
            return 'Excellent'
        if score >= Decimal('4.00'):
            return 'Very Good'
        if score >= Decimal('3.00'):
            return 'Good'
        if score >= Decimal('2.00'):
            return 'Fair'
        return 'Poor'
