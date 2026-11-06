from datetime import date, timedelta

from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework import status
from rest_framework.test import APITestCase

from core.models import Department, EmployeeProfile, LegalEntity, Org, User
from performance.models import (
    AppraisalRecord,
    AppraisalReviewerAssignment,
    AppraisalResponse,
    AppraisalSectionScore,
    PerformanceCycle,
    PerformanceTemplate,
    PerformanceTemplateItem,
    PerformanceTemplateSection,
)
from performance.services.scoring import ScoringEngine


class PerformanceApiTests(APITestCase):
    def setUp(self):
        self.org = Org.objects.create(name='Org A')
        self.entity = LegalEntity.objects.create(
            org=self.org,
            name='Entity A',
            code='ENT-A',
        )
        self.department = Department.objects.create(
            org=self.org,
            legal_entity=self.entity,
            name='Engineering',
        )

        self.admin_user, self.admin = self._create_profile(
            'admin@example.com',
            'Ada',
            'Admin',
            role=EmployeeProfile.Role.ADMIN,
        )
        self.manager_user, self.manager = self._create_profile(
            'manager@example.com',
            'Grace',
            'Manager',
            role=EmployeeProfile.Role.MANAGER,
        )
        self.other_manager_user, self.other_manager = self._create_profile(
            'other.manager@example.com',
            'Bola',
            'Supervisor',
            role=EmployeeProfile.Role.MANAGER,
        )
        self.employee_user, self.employee = self._create_profile(
            'employee@example.com',
            'Amina',
            'Yusuf',
            manager=self.manager,
        )

        self.cycle = PerformanceCycle.objects.create(
            org=self.org,
            name='H1 2026',
            code='H1-2026',
            frequency='SEMI_ANNUAL',
            period_label='H1 2026',
            start_date=date(2026, 1, 1),
            self_review_deadline=date(2026, 6, 10),
            reviewer_deadline=date(2026, 6, 20),
            signoff_deadline=date(2026, 6, 27),
            lock_date=date(2026, 6, 30),
            status=PerformanceCycle.Status.OPEN_REVIEW,
        )
        self.template = PerformanceTemplate.objects.create(
            org=self.org,
            name='Annual Review',
            code='ANNUAL',
            version=1,
            status=PerformanceTemplate.Status.DRAFT,
        )
        self.section = PerformanceTemplateSection.objects.create(
            org=self.org,
            template=self.template,
            key='performance',
            title='Performance',
            section_type=PerformanceTemplateSection.SectionType.RATING,
            weight=1,
            sort_order=1,
        )
        self.item = PerformanceTemplateItem.objects.create(
            org=self.org,
            section=self.section,
            key='delivery',
            label='Delivery',
            item_type=PerformanceTemplateItem.ItemType.RATING,
            weight=1,
            sort_order=1,
        )

        self.appraisal = AppraisalRecord.objects.create(
            org=self.org,
            cycle=self.cycle,
            employee=self.employee,
            employee_department_snapshot=self.department,
            employee_manager_snapshot=self.manager,
            template=self.template,
            template_version=1,
            template_snapshot={'sections': []},
            status=AppraisalRecord.Status.UNDER_REVIEW,
        )
        self.self_assignment = AppraisalReviewerAssignment.objects.create(
            org=self.org,
            appraisal=self.appraisal,
            reviewer=self.employee,
            reviewer_role=AppraisalReviewerAssignment.ReviewerRole.SELF,
            contribution_mode=AppraisalReviewerAssignment.ContributionMode.OFFICIAL,
            status=AppraisalReviewerAssignment.Status.SUBMITTED,
        )
        self.primary_assignment = AppraisalReviewerAssignment.objects.create(
            org=self.org,
            appraisal=self.appraisal,
            reviewer=self.manager,
            reviewer_role=AppraisalReviewerAssignment.ReviewerRole.PRIMARY,
            contribution_mode=AppraisalReviewerAssignment.ContributionMode.OFFICIAL,
            status=AppraisalReviewerAssignment.Status.IN_PROGRESS,
            due_date=date.today() + timedelta(days=7),
        )

        self.manager_own_appraisal = AppraisalRecord.objects.create(
            org=self.org,
            cycle=self.cycle,
            employee=self.manager,
            employee_department_snapshot=self.department,
            template=self.template,
            template_version=1,
            template_snapshot={'sections': []},
            status=AppraisalRecord.Status.SELF_REVIEW,
        )
        AppraisalReviewerAssignment.objects.create(
            org=self.org,
            appraisal=self.manager_own_appraisal,
            reviewer=self.manager,
            reviewer_role=AppraisalReviewerAssignment.ReviewerRole.SELF,
            contribution_mode=AppraisalReviewerAssignment.ContributionMode.OFFICIAL,
            status=AppraisalReviewerAssignment.Status.IN_PROGRESS,
        )

    def _create_profile(self, email, first_name, last_name, role=EmployeeProfile.Role.EMPLOYEE, manager=None):
        user = User.objects.create_user(
            email=email,
            password='StrongPass123!',
            first_name=first_name,
            last_name=last_name,
        )
        profile = EmployeeProfile.objects.get(user=user)
        profile.org = self.org
        profile.primary_legal_entity = self.entity
        profile.department = self.department
        profile.manager = manager
        profile.role = role
        profile.is_active = True
        profile.save(
            update_fields=[
                'org',
                'primary_legal_entity',
                'department',
                'manager',
                'role',
                'is_active',
                'updated_at',
            ]
        )
        return user, profile

    def _results(self, response):
        if isinstance(response.data, dict) and 'results' in response.data:
            return response.data['results']
        return response.data

    def test_manager_scope_uses_reviewer_assignment_snapshot_not_live_manager(self):
        self.employee.manager = self.other_manager
        self.employee.save(update_fields=['manager'])

        self.client.force_authenticate(user=self.manager_user)
        response = self.client.get('/api/performance/appraisals/?scope=manager')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        manager_ids = {item['id'] for item in self._results(response)}
        self.assertIn(str(self.appraisal.id), manager_ids)
        self.assertNotIn(str(self.manager_own_appraisal.id), manager_ids)

        self.client.force_authenticate(user=self.other_manager_user)
        response = self.client.get('/api/performance/appraisals/?scope=manager')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        other_manager_ids = {item['id'] for item in self._results(response)}
        self.assertNotIn(str(self.appraisal.id), other_manager_ids)

    def test_subject_cannot_submit_primary_review_for_own_appraisal(self):
        self.client.force_authenticate(user=self.employee_user)
        response = self.client.post(
            f'/api/performance/appraisals/{self.appraisal.id}/submit-primary/',
            {'responses': []},
            format='json',
        )

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_subject_can_retrieve_appraisal_detail(self):
        self.client.force_authenticate(user=self.employee_user)
        response = self.client.get(f'/api/performance/appraisals/{self.appraisal.id}/')

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['appraisal']['id'], str(self.appraisal.id))
        self.assertEqual(response.data['template_snapshot'], {'sections': []})

    def test_primary_reviewer_can_submit_official_review(self):
        self.client.force_authenticate(user=self.manager_user)
        response = self.client.post(
            f'/api/performance/appraisals/{self.appraisal.id}/submit-primary/',
            {
                'responses': [
                    {
                        'template_item': str(self.item.id),
                        'template_item_key': self.item.key,
                        'numeric_value': '4.00',
                    }
                ]
            },
            format='json',
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.appraisal.refresh_from_db()
        self.primary_assignment.refresh_from_db()

        self.assertEqual(self.appraisal.status, AppraisalRecord.Status.READY)
        self.assertEqual(
            self.primary_assignment.status,
            AppraisalReviewerAssignment.Status.SUBMITTED,
        )

    def test_appraisal_detail_stays_within_query_budget(self):
        self.client.force_authenticate(user=self.employee_user)

        with CaptureQueriesContext(connection) as ctx:
            response = self.client.get(f'/api/performance/appraisals/{self.appraisal.id}/')

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        application_queries = [
            query for query in ctx.captured_queries if 'request.org_id' not in query['sql']
        ]
        self.assertLessEqual(len(application_queries), 9)

    def test_save_draft_stays_within_query_budget(self):
        self.manager_own_appraisal.status = AppraisalRecord.Status.SELF_REVIEW
        self.manager_own_appraisal.save(update_fields=['status'])
        self.client.force_authenticate(user=self.manager_user)

        with CaptureQueriesContext(connection) as ctx:
            response = self.client.post(
                f'/api/performance/appraisals/{self.manager_own_appraisal.id}/save-draft/',
                {
                    'responses': [
                        {
                            'template_item': str(self.item.id),
                            'template_item_key': self.item.key,
                            'numeric_value': '4.00',
                            'text_value': 'Solid draft',
                        }
                    ]
                },
                format='json',
            )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertLessEqual(len(ctx), 14)
        self.assertTrue(
            AppraisalResponse.objects.filter(
                appraisal=self.manager_own_appraisal,
                reviewer_assignment__reviewer=self.manager,
                template_item=self.item,
                is_submitted=False,
            ).exists()
        )

    def test_hr_dashboard_stays_within_query_budget(self):
        self.client.force_authenticate(user=self.admin_user)

        with CaptureQueriesContext(connection) as ctx:
            response = self.client.get('/api/performance/dashboard/hr/')

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertLessEqual(len(ctx), 8)
        self.assertEqual(response.data['summary']['total_appraisals'], 2)

    def test_manager_dashboard_stays_within_query_budget(self):
        self.client.force_authenticate(user=self.manager_user)

        with CaptureQueriesContext(connection) as ctx:
            response = self.client.get('/api/performance/dashboard/managers/')

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertLessEqual(len(ctx), 8)
        self.assertEqual(response.data['summary']['assigned_reviews'], 1)

    def test_manager_people_endpoint_lists_direct_reports_with_review_status(self):
        self.client.force_authenticate(user=self.manager_user)

        response = self.client.get('/api/performance/people/')

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        people_ids = {item['id'] for item in response.data}
        self.assertIn(str(self.employee.id), people_ids)
        self.assertNotIn(str(self.manager.id), people_ids)
        employee_row = next(item for item in response.data if item['id'] == str(self.employee.id))
        self.assertEqual(employee_row['suggested_action'], 'continue_review')
        self.assertEqual(employee_row['current_review']['id'], str(self.appraisal.id))

    def test_manager_can_start_review_for_direct_report_once(self):
        active_template = PerformanceTemplate.objects.create(
            org=self.org,
            name='Active Review Form',
            code='ACTIVE',
            version=1,
            status=PerformanceTemplate.Status.ACTIVE,
        )
        new_cycle = PerformanceCycle.objects.create(
            org=self.org,
            name='H2 2026',
            code='H2-2026',
            frequency='SEMI_ANNUAL',
            period_label='H2 2026',
            start_date=date(2026, 7, 1),
            self_review_deadline=date(2026, 12, 10),
            reviewer_deadline=date(2026, 12, 20),
            signoff_deadline=date(2026, 12, 27),
            lock_date=date(2026, 12, 30),
            status=PerformanceCycle.Status.OPEN_SELF_REVIEW,
            default_template=active_template,
        )

        self.client.force_authenticate(user=self.manager_user)
        response = self.client.post(
            '/api/performance/appraisals/start/',
            {'employee': str(self.employee.id), 'cycle': str(new_cycle.id)},
            format='json',
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        review_id = response.data['id']
        self.assertTrue(
            AppraisalReviewerAssignment.objects.filter(
                appraisal_id=review_id,
                reviewer=self.manager,
                reviewer_role=AppraisalReviewerAssignment.ReviewerRole.PRIMARY,
            ).exists()
        )

        duplicate = self.client.post(
            '/api/performance/appraisals/start/',
            {'employee': str(self.employee.id), 'cycle': str(new_cycle.id)},
            format='json',
        )
        self.assertEqual(duplicate.status_code, status.HTTP_400_BAD_REQUEST)

    def test_manager_cannot_start_review_for_non_report(self):
        self.client.force_authenticate(user=self.other_manager_user)
        response = self.client.post(
            '/api/performance/appraisals/start/',
            {'employee': str(self.employee.id), 'cycle': str(self.cycle.id)},
            format='json',
        )

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_admin_launch_preview_returns_blockers(self):
        employee_without_manager_user, employee_without_manager = self._create_profile(
            'nomgr@example.com',
            'No',
            'Manager',
        )
        self.assertIsNotNone(employee_without_manager_user)
        self.client.force_authenticate(user=self.admin_user)

        response = self.client.post(
            '/api/performance/cycles/launch/',
            {
                'name': 'Annual 2027',
                'code': 'ANN-2027',
                'frequency': 'ANNUAL',
                'period_label': 'Annual 2027',
                'start_date': '2027-01-01',
                'self_review_deadline': '2027-01-15',
                'reviewer_deadline': '2027-01-25',
                'signoff_deadline': '2027-01-30',
                'lock_date': '2027-02-01',
                'population': {'type': 'selected', 'employee_ids': [str(employee_without_manager.id)]},
                'preview_only': True,
            },
            format='json',
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['selected_count'], 1)
        self.assertTrue(response.data['blockers'])

    def test_scoring_engine_stays_within_query_budget(self):
        secondary_section = PerformanceTemplateSection.objects.create(
            org=self.org,
            template=self.template,
            key='collaboration',
            title='Collaboration',
            section_type=PerformanceTemplateSection.SectionType.RATING,
            weight=1,
            sort_order=2,
        )
        secondary_item = PerformanceTemplateItem.objects.create(
            org=self.org,
            section=secondary_section,
            key='teamwork',
            label='Teamwork',
            item_type=PerformanceTemplateItem.ItemType.RATING,
            weight=1,
            sort_order=1,
        )
        AppraisalResponse.objects.create(
            org=self.org,
            appraisal=self.appraisal,
            reviewer_assignment=self.self_assignment,
            template_item=self.item,
            actor=self.employee,
            numeric_value='3.00',
            is_submitted=True,
        )
        AppraisalResponse.objects.create(
            org=self.org,
            appraisal=self.appraisal,
            reviewer_assignment=self.primary_assignment,
            template_item=self.item,
            actor=self.manager,
            numeric_value='4.00',
            is_submitted=True,
        )
        AppraisalResponse.objects.create(
            org=self.org,
            appraisal=self.appraisal,
            reviewer_assignment=self.primary_assignment,
            template_item=secondary_item,
            actor=self.manager,
            numeric_value='5.00',
            is_submitted=True,
        )

        with CaptureQueriesContext(connection) as ctx:
            scores = ScoringEngine.calculate_official_score(self.appraisal)

        self.assertLessEqual(len(ctx), 8)
        self.assertEqual(scores['total_score'], 4.5)
        self.assertEqual(
            AppraisalSectionScore.objects.filter(appraisal=self.appraisal).count(),
            3,
        )
