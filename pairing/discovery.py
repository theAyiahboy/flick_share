"""Short-lived opt-in listings for one local Flick Share server."""
import secrets
from django.core.cache import cache
from django.utils import timezone

from .models import Role, SessionParticipant, State
from .security import digest


def key(request, session_id):
    origin = request.build_absolute_uri("/")
    return "nearby:" + digest("listing", f"{origin}:{session_id}")


def publish(request, session):
    name = key(request, session.pk)
    cache.set(name, secrets.token_urlsafe(24), timeout=300)
    cache.set(name + ":live", True, timeout=20)


def refresh(request, session):
    name = key(request, session.pk)
    if cache.get(name):
        cache.set(name + ":live", True, timeout=20)
        return True
    return False


def available(request):
    now = timezone.now()
    waiting = SessionParticipant.objects.filter(
        role=Role.RECEIVER, session__status=State.WAITING, session__expires_at__gt=now,
    ).order_by("-last_seen_at").values_list("session_id", "device_name", "device_type")[:100]
    for pk, name, device_type in waiting:
        listing = key(request, pk)
        ticket = cache.get(listing)
        if ticket and cache.get(listing + ":live"):
            yield pk, {"nearby": ticket, "name": name, "type": device_type}
