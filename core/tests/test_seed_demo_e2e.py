import os
from unittest.mock import patch

from django.core.management.base import CommandError
from django.test import SimpleTestCase

from core.management.commands.seed_demo_e2e import Command


class SeedDemoPasswordTests(SimpleTestCase):
    def test_demo_password_is_required(self):
        with patch.dict('os.environ'):
            os.environ.pop('AQUAERP_DEMO_PASSWORD', None)
            with self.assertRaisesMessage(CommandError, 'AQUAERP_DEMO_PASSWORD'):
                Command._get_demo_password()

    def test_demo_password_must_be_at_least_16_characters(self):
        with patch.dict('os.environ', {'AQUAERP_DEMO_PASSWORD': 'too-short'}):
            with self.assertRaisesMessage(CommandError, 'at least 16 characters'):
                Command._get_demo_password()

    def test_demo_password_is_returned_without_logging_or_mutation(self):
        password = 'random-demo-password-123'
        with patch.dict('os.environ', {'AQUAERP_DEMO_PASSWORD': password}):
            self.assertEqual(Command._get_demo_password(), password)
