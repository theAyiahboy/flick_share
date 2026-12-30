"""Short-lived WebRTC setup data. No application messages or files."""

import uuid

from django.db import models
from django.db.models import F, Q

from pairing.models import PairingSession, SessionParticipant


class Kind(models.TextChoices):
    OFFER = "OFFER"
    ANSWER = "ANSWER"
    ICE = "ICE_CANDIDATE"
    END = "END_OF_CANDIDATES"


class Negotiation(models.Model):
    session = models.OneToOneField(PairingSession, primary_key=True, on_delete=models.CASCADE)
    generation = models.PositiveIntegerField(default=1)
    sequence = models.PositiveIntegerField(default=0)
    started_at = models.DateTimeField()

    class Meta:
        constraints = [
            models.CheckConstraint(condition=Q(generation__gte=1), name="signal_positive_generation"),
        ]


class Signal(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    negotiation = models.ForeignKey(Negotiation, on_delete=models.CASCADE, related_name="messages")
    sender = models.ForeignKey(SessionParticipant, on_delete=models.CASCADE, related_name="+")
    recipient = models.ForeignKey(SessionParticipant, on_delete=models.CASCADE, related_name="+")
    generation = models.PositiveIntegerField()
    sequence = models.PositiveIntegerField()
    message_id = models.UUIDField()
    kind = models.CharField(max_length=20, choices=Kind)
    payload = models.JSONField()
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField(db_index=True)

    class Meta:
        indexes = [
            models.Index(fields=["negotiation", "generation", "recipient", "sequence"], name="signal_inbox"),
        ]
        constraints = [
            models.UniqueConstraint(fields=["negotiation", "generation", "sequence"], name="signal_order"),
            models.UniqueConstraint(fields=["negotiation", "sender", "message_id"], name="signal_dedup"),
            models.UniqueConstraint(
                fields=["negotiation", "generation", "sender", "kind"],
                condition=~Q(kind=Kind.ICE), name="signal_one_description_or_end",
            ),
            models.CheckConstraint(condition=~Q(sender=F("recipient")), name="signal_distinct_members"),
            models.CheckConstraint(condition=Q(kind__in=Kind.values), name="signal_kind"),
            models.CheckConstraint(condition=Q(sequence__gt=0, generation__gt=0), name="signal_positive_order"),
            models.CheckConstraint(condition=Q(expires_at__gt=F("created_at")), name="signal_valid_lifetime"),
        ]
