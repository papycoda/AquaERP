"""Services for HR invite and provisioning flows."""

from datetime import timedelta
from hashlib import sha256
from urllib.parse import urlencode
import secrets

from django.conf import settings
from django.db import IntegrityError, transaction
from django.core.mail import send_mail
from django.utils import timezone

from .models import UserInviteToken


def _hash_token(raw_token: str) -> str:
    return sha256(raw_token.encode('utf-8')).hexdigest()


def _build_set_password_url(raw_token: str) -> str:
    base_url = (settings.FRONTEND_BASE_URL or '').rstrip('/') or 'http://localhost:5173'
    return f'{base_url}/set-password?{urlencode({"token": raw_token})}'


def create_set_password_invite(user, created_by=None, expires_in_hours: int = 24):
    """Create a one-time password setup invite token and return `(invite, raw_token)`."""
    now = timezone.now()
    UserInviteToken.objects.filter(
        user=user,
        purpose=UserInviteToken.Purpose.SET_PASSWORD,
        used_at__isnull=True,
    ).update(used_at=now)

    expires_at = now + timedelta(hours=expires_in_hours)

    for _ in range(3):
        raw_token = secrets.token_urlsafe(48)
        try:
            invite = UserInviteToken.objects.create(
                user=user,
                created_by=created_by,
                purpose=UserInviteToken.Purpose.SET_PASSWORD,
                token_hash=_hash_token(raw_token),
                expires_at=expires_at,
            )
            return invite, raw_token
        except IntegrityError:
            continue

    raise RuntimeError('Unable to generate a unique invite token')


def consume_set_password_invite(raw_token: str):
    """
    Consume a valid invite token.

    Returns the invite row when token is valid/unused/unexpired, otherwise `None`.
    """
    if not raw_token:
        return None

    token_hash = _hash_token(raw_token)
    now = timezone.now()

    with transaction.atomic():
        invite = (
            UserInviteToken.objects.select_for_update()
            .select_related('user')
            .filter(
                token_hash=token_hash,
                purpose=UserInviteToken.Purpose.SET_PASSWORD,
                used_at__isnull=True,
                expires_at__gt=now,
            )
            .first()
        )

        if invite is None:
            return None

        invite.used_at = now
        invite.save(update_fields=['used_at'])
        return invite


def create_and_send_set_password_invite(user, created_by=None):
    """Create and email a one-time set-password invite token for `user`."""
    invite, raw_token = create_set_password_invite(user=user, created_by=created_by)
    set_password_url = _build_set_password_url(raw_token)
    recipient_name = user.get_full_name().strip() or user.email

    send_mail(
        subject='Set your AquaERP password',
        message=(
            f'Hello {recipient_name},\n\n'
            'Your AquaERP account has been created. Use the link below to set your password:\n'
            f'{set_password_url}\n\n'
            'This link expires in 24 hours and can only be used once.\n\n'
            'If you did not expect this email, contact your administrator.'
        ),
        from_email=settings.DEFAULT_FROM_EMAIL,
        recipient_list=[user.email],
        fail_silently=False,
    )

    return invite
