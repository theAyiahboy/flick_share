"""Session transitions. Call under transaction.atomic, locking the session first."""
import secrets
from datetime import timedelta

from django.db import IntegrityError, transaction
from django.utils import timezone

from .models import PairingSession, Presence, Role, SessionParticipant, State
from .security import digest

INVITATION = timedelta(minutes=5)
INACTIVITY = timedelta(minutes=5)
LIFETIME = timedelta(hours=1)
HEARTBEAT = timedelta(seconds=30)
RETENTION = timedelta(hours=1)


def add_participant(session, device, role):
    token = secrets.token_urlsafe(32)
    participant = SessionParticipant.objects.create(
        session=session, role=role, **device, last_seen_at=timezone.now(),
        status=Presence.ACTIVE if role == Role.RECEIVER else Presence.PENDING,
        token_digest=digest("participant", token),
    )
    return participant, token


def create(device, exclude_digest=None):
    for _ in range(8):
        code = f"{secrets.randbelow(1_000_000):06d}"
        code_digest = digest("code", code)
        if code_digest == exclude_digest:
            continue
        invitation = secrets.token_urlsafe(32)
        deadline = timezone.now() + INVITATION
        try:
            # A unique index arbitrates simultaneous allocations. Keep the outer
            # transaction usable after a collision by rolling back this savepoint.
            with transaction.atomic():
                session = PairingSession.objects.create(
                    pairing_code_digest=code_digest,
                    invitation_token_digest=digest("invite", invitation),
                    invitation_expires_at=deadline, expires_at=deadline,
                )
        except IntegrityError as exc:
            if getattr(exc.__cause__, "sqlstate", None) != "23505":
                raise
            continue
        receiver, token = add_participant(session, device, Role.RECEIVER)
        return session, receiver, token, code, invitation
    raise RuntimeError("Invitation allocation unavailable")


def consume_invite(session):
    session.pairing_code_digest = session.invitation_token_digest = None


def close(session, *, expired=False, rejected=False):
    now = timezone.now()
    consume_invite(session)
    session.status = State.EXPIRED if expired else State.CLOSED
    session.closed_at = now
    session.save()
    session.participants.update(status=Presence.DISCONNECTED, disconnected_at=now)
    if rejected:
        session.participants.filter(role=Role.SENDER).update(status=Presence.REJECTED)


def expire_if_due(session):
    if not session.closed_at and session.expires_at <= timezone.now():
        close(session, expired=True)
    return bool(session.closed_at)


def join(device, **lookup):
    session = PairingSession.objects.select_for_update().filter(status=State.WAITING, **lookup).first()
    if not session or expire_if_due(session):
        return None
    consume_invite(session)
    session.status = State.APPROVAL_PENDING
    session.save()
    sender, token = add_participant(session, device, Role.SENDER)
    return session, sender, token


def authorized(token, session_id):
    fingerprint = digest("participant", token)
    sessions = PairingSession.objects.select_related("negotiation").select_for_update(of=("self",)).filter(
        participants__token_digest=fingerprint
    )
    if session_id:
        sessions = sessions.filter(pk=session_id)
    session = sessions.first()
    if not session:
        return None
    ended = expire_if_due(session)
    members = list(session.participants.all())
    me = next(member for member in members if member.token_digest == fingerprint)
    peer = next((member for member in members if member != me), None)
    if ended:
        # Retain only the terminal outcome for the other browser's next poll.
        return session, me, None
    return session, me, peer


def accept(session, sender):
    now = timezone.now()
    session.participants.update(status=Presence.ACTIVE, last_seen_at=now)
    sender.status = Presence.ACTIVE
    session.status = State.PAIRED
    session.paired_at = now
    session.expires_at = now + INACTIVITY
    session.save()


def heartbeat(session, me, peer):
    now = timezone.now()
    if session.status != State.PAIRED or now - me.last_seen_at < HEARTBEAT:
        return
    me.last_seen_at = now
    me.save(update_fields=["last_seen_at"])
    # A foreground device can never extend the other device's inactivity window.
    deadline = min(session.paired_at + LIFETIME, peer.last_seen_at + INACTIVITY)
    if deadline != session.expires_at:
        session.expires_at = deadline
        session.save(update_fields=["expires_at", "updated_at"])
