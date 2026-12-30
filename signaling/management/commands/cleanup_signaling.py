from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.db.models import F, Q
from django.utils import timezone

from signaling.models import Signal


class Command(BaseCommand):
    help = "Prune expired, closed or superseded signaling messages in bounded batches."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true")
        parser.add_argument("--batch-size", type=int, default=100)

    @transaction.atomic
    def handle(self, *args, **options):
        size = options["batch_size"]
        if not 1 <= size <= 1000:
            raise CommandError("Choose a batch size from 1 to 1000.")
        dry = options["dry_run"]
        stale = Signal.objects.filter(
            Q(expires_at__lte=timezone.now()) | Q(generation__lt=F("negotiation__generation"))
            | Q(negotiation__session__closed_at__isnull=False)
        ).order_by("expires_at", "pk")
        if not dry:
            stale = stale.select_for_update(of=("self",), skip_locked=True)
        keys = list(stale.values_list("pk", flat=True)[:size])
        if not dry:
            Signal.objects.filter(pk__in=keys).delete()
        self.stdout.write(f"{'Dry run' if dry else 'Applied'} | messages={len(keys)}")
