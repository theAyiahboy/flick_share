from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from pairing.models import PairingAttempt, PairingSession, State
from pairing.services import RETENTION, expire_if_due


class Command(BaseCommand):
    help = "Expire due pairings and prune terminal sessions and spent budgets in bounded batches."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true")
        parser.add_argument("--batch-size", type=int, default=100)

    @transaction.atomic
    def handle(self, *args, **options):
        size = options["batch_size"]
        if not 1 <= size <= 1000:
            raise CommandError("Choose a batch size from 1 to 1000.")
        dry = options["dry_run"]
        now = timezone.now()

        def batch(query):
            if not dry:
                query = query.select_for_update(skip_locked=True)
            return list(query.order_by("pk")[:size])

        due = batch(PairingSession.objects.filter(
            status__in=[State.WAITING, State.APPROVAL_PENDING, State.PAIRED], expires_at__lte=now,
        ))
        old = batch(PairingSession.objects.filter(
            status__in=[State.EXPIRED, State.CLOSED], closed_at__lte=now - RETENTION,
        ))
        spent = batch(PairingAttempt.objects.filter(resets_at__lte=now))
        if not dry:
            for session in due:
                expire_if_due(session)
            PairingSession.objects.filter(pk__in=[s.pk for s in old]).delete()
            PairingAttempt.objects.filter(pk__in=[b.pk for b in spent]).delete()
        mode = "Dry run" if dry else "Applied"
        self.stdout.write(f"{mode} | expire={len(due)} prune={len(old)} counters={len(spent)}")
