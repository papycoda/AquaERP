from django.db.models.signals import post_save
from django.dispatch import receiver

from .auth_provisioning import ensure_user_employee_profile
from .models import User


@receiver(post_save, sender=User)
def provision_employee_profile(sender, instance, created, **kwargs):
    """
    Auto-provision EmployeeProfile for every newly created user.
    """
    if not created:
        return
    ensure_user_employee_profile(instance)
