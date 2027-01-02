"""Pairing-specific origin policy, input validation and shared request budgets."""
import hashlib
import hmac
import math
import re
import unicodedata
from datetime import timedelta
from ipaddress import ip_address, ip_network

from django.conf import settings
from django.db import transaction
from django.http.request import split_domain_port
from django.utils import timezone

from .models import Device, PairingAttempt

PRIVATE = tuple(map(ip_network, ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")))
TOKEN = re.compile(r"[A-Za-z0-9_-]{43}")


def allowed_source(request):
    host, _ = split_domain_port(request.get_host())
    try:
        client = ip_address(request.META.get("REMOTE_ADDR", ""))
        if host in {"127.0.0.1", "localhost", "[::1]", "testserver"} and client.is_loopback:
            return str(client)
        if host == settings.PAIRING_LAN_HOST and host in settings.ALLOWED_HOSTS:
            if any(ip_address(host) in net for net in PRIVATE) and (
                client.is_loopback or any(client in net for net in PRIVATE)
            ):
                return str(client)
    except ValueError:
        pass
    return None


def digest(purpose, value):
    return hmac.new(
        settings.PAIRING_SECRET_KEY.encode(), f"{purpose}:{value}".encode(), hashlib.sha256
    ).hexdigest()


def device_fields(data):
    name = unicodedata.normalize("NFC", data["name"]).strip()
    if not 1 <= len(name) <= 40 or not name.isprintable() or data["type"] not in Device.values:
        raise ValueError
    return {"device_name": name, "device_type": data["type"]}


def consume(key, limit, seconds):
    # The bucket key is stable across instances. Lock before reading the clock.
    bucket, _ = PairingAttempt.objects.select_for_update().get_or_create(
        bucket=digest("budget", key), defaults={"count": 0, "resets_at": timezone.now()}
    )
    now = timezone.now()
    if bucket.resets_at <= now:
        bucket.count = 0
        bucket.resets_at = now + timedelta(seconds=seconds)
    if bucket.count >= limit:
        return math.ceil((bucket.resets_at - now).total_seconds())
    bucket.count += 1
    bucket.save()
    return 0


@transaction.atomic
def retry_after(action, source):
    # Commit even if a later lookup, validation or state transition fails.
    if action == "join":
        return consume(f"join:{source}", 10, 60) or consume("join:all", 100, 60)
    if action == "nearby":
        return consume(f"nearby:{source}", 20, 60) or consume("nearby:all", 120, 60)
    if action in {"create", "regenerate"}:
        return consume(f"create:{source}", 10, 300) or consume("create:all", 100, 300)
    return 0
