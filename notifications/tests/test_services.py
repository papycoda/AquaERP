from datetime import datetime, timezone as dt_timezone
from unittest.mock import patch

from django.test import TestCase

from core.models import EmployeeProfile, LegalEntity, Org, User
from notifications.models import Notification
from notifications.services import check_missed_clock_in


class MissedClockInReminderTests(TestCase):
    """Tests for missed clock-in reminder generation."""

    def setUp(self):
        self.org = Org.objects.create(name='Notifications Org')
        self.legal_entity = LegalEntity.objects.create(
            org=self.org,
            name='Main Entity',
            code='NOTIF'
        )

        user = User.objects.create_user(
            email='notif-employee@example.com',
            first_name='Notif',
            last_name='Employee',
            password='pass123'
        )
        self.employee = EmployeeProfile.objects.get(user=user)
        self.employee.org = self.org
        self.employee.primary_legal_entity = self.legal_entity
        self.employee.role = EmployeeProfile.Role.EMPLOYEE
        self.employee.is_active = True
        self.employee.save()

    def test_missed_clock_in_is_idempotent_for_reminder_window(self):
        """Repeated scheduler runs before 10 AM should not create duplicate reminders."""
        fixed_now_utc = datetime(2026, 2, 23, 8, 30, tzinfo=dt_timezone.utc)  # 09:30 WAT

        with patch('notifications.services.timezone.now', return_value=fixed_now_utc):
            first_run = check_missed_clock_in()
            second_run = check_missed_clock_in()

        self.assertEqual(len(first_run), 1)
        self.assertEqual(len(second_run), 0)
        self.assertEqual(
            Notification.objects.filter(employee=self.employee, title='Clock in reminder').count(),
            1,
        )

    def test_missed_clock_in_is_idempotent_for_late_alert_window(self):
        """Repeated scheduler runs after 10 AM should not create duplicate alerts."""
        fixed_now_utc = datetime(2026, 2, 23, 9, 15, tzinfo=dt_timezone.utc)  # 10:15 WAT

        with patch('notifications.services.timezone.now', return_value=fixed_now_utc):
            first_run = check_missed_clock_in()
            second_run = check_missed_clock_in()

        self.assertEqual(len(first_run), 1)
        self.assertEqual(len(second_run), 0)
        self.assertEqual(
            Notification.objects.filter(employee=self.employee, title="You're late!").count(),
            1,
        )
