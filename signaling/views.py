"""All coordination writes serialize on the same session lock as pairing revocation."""

import logging
import re
from datetime import timedelta

from django.conf import settings
from django.core.exceptions import RequestDataTooBig
from django.db import transaction
from django.utils import timezone
from django.views.decorators.debug import sensitive_post_parameters

from pairing import services
from pairing.models import Presence, Role, State
from pairing.security import TOKEN, allowed_source, consume
from pairing.views import COOKIE, error, reply

from .models import Kind, Negotiation
from .validation import parse

logger = logging.getLogger(__name__)
LIFETIME = timedelta(seconds=120)
BATCH = 16
MAX_GENERATIONS = 24
MAX_MESSAGES = 128


def ice_servers():
    if settings.PAIRING_LAN_HOST:
        return []
    # Provision future expiring TURN grants here, never a static TURN password.
    servers = []
    for url in settings.WEBRTC_STUN_URLS:
        match = re.fullmatch(r"stun:[a-zA-Z0-9.-]{1,253}(?::(\d{1,5}))?", url)
        if match and 1 <= int(match[1] or 3478) <= 65535:
            servers.append({"urls": url})
    return servers[:3]


def conflict():
    return error(409, "conflict", "Refresh negotiation state.")


def limited(wait):
    response = error(429, "limited", "Signaling budget reached.")
    response["Retry-After"] = str(wait)
    return response


def publish(neg, me, peer, data, deadline):
    kind, payload = data["type"], data["payload"]
    previous = neg.messages.filter(sender=me, message_id=data["message_id"]).first()
    if previous:
        if (previous.generation, previous.kind, previous.payload) != (neg.generation, kind, payload):
            return conflict()
        return reply({"generation": neg.generation, "sequence": previous.sequence})
    if neg.sequence >= MAX_MESSAGES:
        return error(409, "full", "Negotiation message limit reached.")

    active = neg.messages.filter(generation=neg.generation)
    mine = active.filter(sender=me)
    description = Kind.OFFER if me.role == Role.RECEIVER else Kind.ANSWER
    if kind in (Kind.OFFER, Kind.ANSWER):
        if kind != description:
            return error(403, "role", "This description belongs to the other participant.")
        if mine.filter(kind=kind).exists():
            return conflict()
        if kind == Kind.ANSWER and not active.filter(sender=peer, kind=Kind.OFFER).exists():
            return conflict()
    elif not mine.filter(kind=description).exists() or mine.filter(kind=Kind.END).exists():
        return conflict()

    neg.sequence += 1
    neg.save(update_fields=["sequence"])
    neg.messages.create(
        generation=neg.generation, sequence=neg.sequence, message_id=data["message_id"],
        sender=me, recipient=peer, kind=kind, payload=payload, expires_at=deadline,
    )
    return reply({"generation": neg.generation, "sequence": neg.sequence}, 201)


def inbox(neg, me, peer, data, expired):
    after = data["after"] if data["generation"] == neg.generation else 0
    if after > neg.sequence:
        return conflict()
    active = neg.messages.filter(generation=neg.generation)
    rows = [] if expired else list(active.filter(
        recipient=me, sender=peer, sequence__gt=after, expires_at__gt=timezone.now()
    ).order_by("sequence").values("message_id", "sequence", "kind", "payload")[:BATCH + 1])
    result = {
        "generation": neg.generation, "expired": expired,
        "messages": rows[:BATCH], "more": len(rows) > BATCH,
    }
    if not data["generation"]:
        result["published"] = active.filter(sender=me).exists()
        result["iceServers"] = ice_servers()
    return reply(result)


@transaction.atomic
def dispatch(request, session_id, action, source):
    wait = consume(f"signal:source:{source}", 600, 60)
    if wait:
        return limited(wait)
    token = request.COOKIES.get(COOKIE, "")
    access = services.authorized(token, session_id) if TOKEN.fullmatch(token) else None
    if not access:
        return error(403, "unauthorized", "Pairing access unavailable.")
    session, me, peer = access
    if session.closed_at:
        return error(410, "ended", "Pairing ended.")
    if (session.status != State.PAIRED or not peer or me.role == peer.role
            or me.status != Presence.ACTIVE or peer.status != Presence.ACTIVE):
        return error(403, "unpaired", "Both devices must be approved.")
    wait = consume(f"signal:member:{me.pk}", 240, 60)
    if wait:
        return limited(wait)
    try:
        data = parse(request, action)
    except RequestDataTooBig:
        return error(413, "oversize", "Signal too large.")
    except (ValueError, RecursionError, TypeError):
        return error(400, "invalid", "Invalid signaling envelope.")
    now = timezone.now()
    neg, _ = Negotiation.objects.get_or_create(session=session, defaults={"started_at": now})
    generation = data["generation"]
    if generation > neg.generation:
        return conflict()
    if action == "restart":
        # Compare-and-swap coalesces retries and simultaneous restart requests.
        if generation == neg.generation:
            if neg.generation >= MAX_GENERATIONS:
                return error(409, "full", "Pair again to negotiate another connection.")
            wait = consume(f"signal:restart:{session.pk}", 6, 60)
            if wait:
                return limited(wait)
            neg.generation += 1
            neg.sequence = 0
            neg.started_at = now
            neg.save()
        return reply({"generation": neg.generation})

    deadline = neg.started_at + LIFETIME
    if action == "sync":
        return inbox(neg, me, peer, data, now >= deadline)
    if generation != neg.generation or now >= deadline:
        return conflict()
    return publish(neg, me, peer, data, deadline)


@sensitive_post_parameters()
def endpoint(request, session_id, action):
    if request.method != "POST":
        response = error(405, "method", "Use POST.")
        response["Allow"] = "POST"
        return response
    source = allowed_source(request)
    if not source:
        return error(403, "network", "Unavailable on this network.")
    if len(settings.PAIRING_SECRET_KEY) < 32 or settings.PAIRING_SECRET_KEY == settings.SECRET_KEY:
        return error(503, "configuration", "Pairing unavailable.")
    try:
        return dispatch(request, session_id, action, source)
    except Exception as exc:
        logger.error("Signaling unavailable (%s)", type(exc).__name__)
        return error(503, "temporary", "Signaling temporarily unavailable.")
