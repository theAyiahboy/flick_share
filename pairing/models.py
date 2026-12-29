import uuid

from django.db import models
from django.db.models import F, Q


class State(models.TextChoices):
    WAITING = "WAITING"
    APPROVAL_PENDING = "APPROVAL_PENDING"
    PAIRED = "PAIRED"
    EXPIRED = "EXPIRED"
    CLOSED = "CLOSED"


class Role(models.TextChoices):
    RECEIVER = "RECEIVER"
    SENDER = "SENDER"


class Presence(models.TextChoices):
    PENDING = "PENDING"
    ACTIVE = "ACTIVE"
    REJECTED = "REJECTED"
    DISCONNECTED = "DISCONNECTED"


class Device(models.TextChoices):
    PHONE = "phone"
    TABLET = "tablet"
    COMPUTER = "computer"
    UNKNOWN = "unknown"


class PairingSession(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    status = models.CharField(max_length=16, choices=State, default=State.WAITING)
    pairing_code_digest = models.CharField(max_length=64, unique=True, null=True, editable=False)
    invitation_token_digest = models.CharField(max_length=64, unique=True, null=True, editable=False)
    created_at = models.DateTimeField(auto_now_add=True)
    invitation_expires_at = models.DateTimeField()
    expires_at = models.DateTimeField()
    paired_at = models.DateTimeField(null=True)
    closed_at = models.DateTimeField(null=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        indexes = [models.Index(fields=["status", "expires_at"], name="pairing_due")]
        constraints = [
            models.CheckConstraint(condition=Q(status__in=State.values), name="pairing_valid_state"),
            models.CheckConstraint(
                condition=(
                    Q(status=State.WAITING, pairing_code_digest__isnull=False,
                      invitation_token_digest__isnull=False)
                    | (~Q(status=State.WAITING) & Q(pairing_code_digest__isnull=True,
                                                   invitation_token_digest__isnull=True))
                ),
                name="pairing_invite_only_while_waiting",
            ),
            models.CheckConstraint(
                condition=(
                    Q(status__in=[State.EXPIRED, State.CLOSED], closed_at__isnull=False)
                    | Q(status=State.PAIRED, paired_at__isnull=False, closed_at__isnull=True)
                    | Q(status__in=[State.WAITING, State.APPROVAL_PENDING],
                        paired_at__isnull=True, closed_at__isnull=True,
                        expires_at=F("invitation_expires_at"))
                ),
                name="pairing_transition_dates",
            ),
        ]

    def __str__(self):
        return f"{self.id} ({self.status})"


class SessionParticipant(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    session = models.ForeignKey(PairingSession, related_name="participants", on_delete=models.CASCADE)
    device_name = models.CharField(max_length=40)
    device_type = models.CharField(max_length=10, choices=Device)
    role = models.CharField(max_length=8, choices=Role)
    status = models.CharField(max_length=12, choices=Presence)
    token_digest = models.CharField(max_length=64, unique=True, editable=False)
    joined_at = models.DateTimeField(auto_now_add=True)
    last_seen_at = models.DateTimeField()
    disconnected_at = models.DateTimeField(null=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["session", "role"], name="pairing_one_per_role"),
            models.CheckConstraint(condition=Q(role__in=Role.values), name="pairing_valid_role"),
            models.CheckConstraint(condition=Q(device_type__in=Device.values), name="pairing_device"),
            models.CheckConstraint(
                condition=(
                    Q(status=Presence.ACTIVE, disconnected_at__isnull=True)
                    | Q(status=Presence.PENDING, role=Role.SENDER, disconnected_at__isnull=True)
                    | Q(status=Presence.DISCONNECTED, disconnected_at__isnull=False)
                    | Q(status=Presence.REJECTED, role=Role.SENDER, disconnected_at__isnull=False)
                ),
                name="pairing_participant_state",
            ),
        ]

    def __str__(self):
        return f"{self.role} ({self.status})"


class PairingAttempt(models.Model):
    bucket = models.CharField(max_length=64, primary_key=True, editable=False)
    count = models.PositiveIntegerField()
    resets_at = models.DateTimeField(db_index=True)

    def __str__(self):
        return "Pairing request counter"
