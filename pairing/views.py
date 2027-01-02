import json
import logging
import re
from uuid import UUID

import segno
from django.conf import settings
from django.core.exceptions import RequestDataTooBig
from django.db import transaction
from django.http import JsonResponse
from django.http.request import split_domain_port
from django.urls import reverse
from django.utils import timezone
from django.views.csrf import csrf_failure as django_csrf_failure
from django.views.decorators.debug import sensitive_post_parameters

from . import discovery, services
from .models import Presence, Role, State
from .security import TOKEN, allowed_source, device_fields, digest, retry_after


COOKIE = "fs_participant"
logger = logging.getLogger(__name__)


def reply(data, status=200):
    response = JsonResponse(data, status=status)
    response["Cache-Control"] = "no-store"
    response["Referrer-Policy"] = "no-referrer"
    return response


def error(status, code, message):
    return reply({"error": {"code": code, "message": message}}, status)


def csrf_failure(request, reason=""):
    if request.path_info.startswith("/api/pairing/"):
        # Never echo a token, rejected header or URL. Only identify the next safe step.
        if reason.startswith(("Origin checking", "Referer checking")):
            message = "Address check failed. Open Send and Receive directly on the same Wi-Fi address."
        elif reason.startswith("CSRF cookie"):
            message = "Site cookie unavailable. Open this address directly in Safari with site cookies allowed."
        else:
            message = "Page token expired. Open a fresh tab on this Wi-Fi address."
        return error(403, "csrf", message)
    return django_csrf_failure(request, reason)


def parse(request, action):
    if request.content_type != "application/json" or int(request.META.get("CONTENT_LENGTH") or 0) > 2048:
        raise ValueError
    if len(request.body) > 2048:
        raise ValueError
    data = json.loads(request.body.decode())
    if not isinstance(data, dict) or any(not isinstance(v, str) for v in data.values()):
        raise ValueError
    if action == "nearby" and not data:
        return None
    if action == "create":
        if data.keys() == {"name", "type"}:
            return device_fields(data), False
        if data.keys() == {"name", "type", "visible"} and data["visible"] == "yes":
            return device_fields(data), True
    if action == "join":
        if data.keys() == {"name", "type", "nearby"} and re.fullmatch(r"[A-Za-z0-9_-]{32}", data["nearby"]):
            return device_fields(data), {"nearby": data["nearby"]}
        if data.keys() == {"name", "type", "code"} and re.fullmatch("[0-9]{6}", data["code"]):
            return device_fields(data), {"pairing_code_digest": digest("code", data["code"])}
        if data.keys() == {"name", "type", "invitation"} and TOKEN.fullmatch(data["invitation"]):
            return device_fields(data), {"invitation_token_digest": digest("invite", data["invitation"])}
        raise ValueError
    if action in {"accept", "reject"} and data.keys() == {"participant_id"}:
        return UUID(data["participant_id"])
    if action in {"current", "status", "disconnect", "regenerate"} and not data:
        return None
    raise ValueError


def describe(member):
    return {
        "id": member.pk, "name": member.device_name, "type": member.device_type,
        "role": member.role, "status": member.status,
    }


def snapshot(session, me, peer=None):
    data = {
        "id": session.pk, "status": session.status, "me": describe(me),
        "peer": describe(peer) if peer else None,
        "expires_at": session.expires_at, "server_time": timezone.now(),
    }
    if session.status == State.PAIRED:
        # Reuse existing authorization polls to notice a remote WebRTC restart.
        data["generation"] = getattr(getattr(session, "negotiation", None), "generation", 1)
    if session.status == State.APPROVAL_PENDING and (peer or me.role == Role.SENDER):
        sender = me if me.role == Role.SENDER else peer
        data["match"] = digest("compare", f"{session.pk}:{sender.pk}")[:6].upper()
    return data


def issue(request, session, member, token, code=None, invitation=None):
    data = snapshot(session, member)
    if invitation:
        link = request.build_absolute_uri(reverse("core:send")) + "#invite=" + invitation
        data["qr"] = segno.make_qr(link).png_data_uri(scale=6, border=4)
        data["code"] = code
        host, _ = split_domain_port(request.get_host())
        data["local_only"] = host != settings.PAIRING_LAN_HOST
    response = reply(data, 201)
    response.set_cookie(
        COOKIE, token, max_age=70 * 60, httponly=True, secure=request.is_secure(),
        samesite="Strict", path=reverse("pairing:current").removesuffix("current/"),
    )
    return response


def conflict():
    return error(409, "conflict", "The pairing state changed. Check the current status.")


def terminal(session, rejected=False):
    if session.status == State.EXPIRED:
        message = "Pairing expired." if session.paired_at else "Invitation expired."
    else:
        message = "Pairing rejected." if rejected else "Device disconnected."
    return reply({"status": session.status, "message": message})


@transaction.atomic
def perform(request, action, session_id, data):
    if action == "nearby":
        return reply({"devices": [entry for _, entry in discovery.available(request)][:16]})
    token = request.COOKIES.get(COOKIE, "")
    access = services.authorized(token, session_id) if TOKEN.fullmatch(token) else None
    if action in {"create", "join"}:
        if access and not access[0].closed_at:
            return conflict()
        if action == "create":
            device, visible = data
            created = services.create(device)
            if visible:
                discovery.publish(request, created[0])
            return issue(request, *created)
        device, lookup = data
        if "nearby" in lookup:
            pk = next((pk for pk, entry in discovery.available(request)
                       if entry["nearby"] == lookup["nearby"]), None)
            lookup = {"pk": pk}
        joined = services.join(device, **lookup)
        if not joined:
            return error(404, "unavailable", "Invitation unavailable. Ask for a fresh code.")
        return issue(request, *joined)

    if not access:
        if action == "current":
            return reply({"status": "IDLE"})
        return error(403, "unauthorized", "Pairing access unavailable on this browser.")
    session, me, peer = access
    if session.closed_at:
        if action in {"current", "status"}:
            return terminal(session, me.status == Presence.REJECTED)
        return error(410, "ended", "This pairing has ended.")
    if action in {"current", "status"}:
        if session.status == State.WAITING and me.role == Role.RECEIVER:
            discovery.refresh(request, session)
        services.heartbeat(session, me, peer)
        return reply(snapshot(session, me, peer))
    if action == "disconnect":
        services.close(session)
        return terminal(session)
    if me.role != Role.RECEIVER:
        return error(403, "forbidden", "Only the receiver can do that.")
    if action == "regenerate":
        if session.status != State.WAITING:
            return conflict()
        previous = session.pairing_code_digest
        services.close(session)
        device = {"device_name": me.device_name, "device_type": me.device_type}
        created = services.create(device, previous)
        if discovery.refresh(request, session):
            discovery.publish(request, created[0])
        return issue(request, *created)
    if session.status != State.APPROVAL_PENDING or not peer or peer.pk != data:
        return conflict()
    if action == "reject":
        services.close(session, rejected=True)
        return terminal(session, rejected=True)
    if action == "accept":
        services.accept(session, peer)
        return reply(snapshot(session, me, peer))
    return conflict()


@sensitive_post_parameters()
def endpoint(request, action, session_id=None):
    if request.method != "POST":
        response = error(405, "method", "Use POST.")
        response["Allow"] = "POST"
        return response
    source = allowed_source(request)
    if not source:
        return error(403, "network", "Pairing is disabled on this network.")
    if len(settings.PAIRING_SECRET_KEY) < 32 or settings.PAIRING_SECRET_KEY == settings.SECRET_KEY:
        return error(503, "configuration", "Pairing needs a dedicated server key.")
    try:
        wait = retry_after(action, source) if action in {"create", "join", "regenerate", "nearby"} else 0
        if wait:
            response = error(429, "limited", f"Too many attempts. Try again in {wait} seconds.")
            response["Retry-After"] = str(wait)
            return response
        try:
            data = parse(request, action)
        except (ValueError, RequestDataTooBig, RecursionError):
            return error(400, "invalid", "Check the device name, type and invitation details.")
        return perform(request, action, session_id, data)
    except Exception as exc:
        # Debug traces and full request reports can contain cookies or invitations.
        logger.error("Pairing request failed (%s)", type(exc).__name__)
        return error(503, "temporary", "Pairing temporarily unavailable. Please retry.")
