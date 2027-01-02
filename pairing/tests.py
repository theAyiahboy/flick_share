import base64
import io
import secrets
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from threading import Barrier
from unittest.mock import patch
from urllib.parse import urlsplit

import segno
from django.contrib import admin
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.db import IntegrityError, connection, connections, transaction
from django.test import Client, TestCase, TransactionTestCase, override_settings
from django.utils import timezone

from .models import PairingAttempt, PairingSession, Presence, Role, SessionParticipant, State
from .security import digest
from .services import INVITATION, LIFETIME, RETENTION
from .views import COOKIE

DEVICE = {"name": "Study computer", "type": "computer"}
PHONE = {"name": "<b>Phone</b>", "type": "phone"}


def post(client, action, data=None, session=None, **options):
    prefix = f"{session}/" if session else ""
    return client.post(f"/api/pairing/{prefix}{action}/", data if data is not None else {},
                       content_type="application/json", **options)


class NearbyTests(TestCase):
    def test_page_and_search_require_the_real_origin_on_browser_posts(self):
        browser = Client(enforce_csrf_checks=True)
        browser.get("/send/")
        for route in ("current", "nearby"):
            headers = {"HTTP_X_CSRFTOKEN": browser.cookies["csrftoken"].value}
            blocked = post(browser, route, HTTP_ORIGIN="null", **headers)
            self.assertEqual(blocked.status_code, 403)
            self.assertEqual(blocked.json()["error"]["code"], "csrf")
            self.assertEqual(post(browser, route, HTTP_ORIGIN="http://testserver", **headers).status_code, 200)

    def test_only_opted_in_names_and_ephemeral_handles_can_be_found(self):
        receiver, sender = Client(), Client()
        post(Client(), "create", DEVICE)
        self.assertEqual(post(sender, "nearby").json(), {"devices": []})
        invitation = post(receiver, "create", {**DEVICE, "visible": "yes"}).json()
        listing, = post(sender, "nearby").json()["devices"]
        self.assertEqual(set(listing), {"name", "type", "nearby"})
        self.assertEqual(listing["name"], DEVICE["name"])
        self.assertEqual(post(sender, "nearby", HTTP_HOST="localhost").json()["devices"], [])
        join = {**PHONE, "nearby": listing["nearby"]}
        result = post(sender, "join", join).json()
        self.assertEqual(result["status"], State.APPROVAL_PENDING)
        self.assertEqual(result["match"], post(receiver, "current").json()["match"])
        self.assertEqual(post(Client(), "nearby").json()["devices"], [])
        self.assertEqual(post(Client(), "join", join).status_code, 404)
        self.assertEqual(post(receiver, "accept", {"participant_id": result["me"]["id"]},
                              invitation["id"]).json()["status"], State.PAIRED)

    def test_stale_or_forged_listings_and_unsafe_requests_cannot_join(self):
        receiver, sender = Client(), Client()
        data = post(receiver, "create", {**DEVICE, "visible": "yes"}).json()
        listing, = post(sender, "nearby").json()["devices"]
        self.assertEqual(post(Client(enforce_csrf_checks=True), "nearby").status_code, 403)
        self.assertEqual(post(sender, "nearby", REMOTE_ADDR="203.0.113.8").status_code, 403)
        self.assertEqual(post(sender, "join", {**PHONE, "nearby": "X"*32}).status_code, 404)
        self.assertEqual(post(sender, "join", {**PHONE, "nearby": "X"*33}).status_code, 400)
        post(receiver, "disconnect", session=data["id"])
        self.assertEqual(post(sender, "join", {**PHONE, "nearby": listing["nearby"]}).status_code, 404)

    @override_settings(PAIRING_LAN_HOST="192.168.1.23", WEBRTC_STUN_URLS=("stun:example.org",))
    def test_lan_uses_only_local_ice(self):
        from signaling.views import ice_servers
        self.assertEqual(ice_servers(), [])


class PairingFixture:
    def setUp(self):
        super().setUp()
        self.receiver, self.sender = Client(), Client()
        self.created = post(self.receiver, "create", DEVICE)
        self.assertEqual(self.created.status_code, 201)
        self.invite = self.created.json()
        self.session = self.invite["id"]
        self.members = SessionParticipant.objects.filter(session_id=self.session)
        self.manual = dict(PHONE, code=self.invite["code"])

    def request_access(self):
        response = post(self.sender, "join", self.manual)
        self.assertEqual(response.status_code, 201)
        self.decision = {"participant_id": response.json()["me"]["id"]}
        return response.json()

    def approve(self):
        self.request_access()
        return post(self.receiver, "accept", self.decision, self.session)

    def status(self, client):
        return post(client, "status", session=self.session)

    def qr_invitation(self):
        with patch("pairing.views.segno.make_qr", wraps=segno.make_qr) as encoder:
            created = post(Client(), "create", DEVICE, secure=True)
            self.assertEqual(created.status_code, 201)
            link = urlsplit(encoder.call_args.args[0])
        self.assertTrue(link.scheme == "https" and link.path == "/send/" and not link.query)
        self.assertTrue(link.fragment.startswith("invite="))
        return created.json(), link.fragment.removeprefix("invite=")


@override_settings(PAIRING_SECRET_KEY=secrets.token_hex(32))
class PairingTests(PairingFixture, TestCase):
    def test_create_limits_disclosure_and_stores_digests(self):
        session = PairingSession.objects.get(pk=self.session)
        code = self.invite["code"]
        self.assertTrue(len(code) == 6 and code.isascii() and code.isdigit())
        self.assertTrue(session.pairing_code_digest == digest("code", code))
        self.assertLess(abs(session.invitation_expires_at - session.created_at - INVITATION), timedelta(seconds=2))
        self.assertEqual(session.expires_at, session.invitation_expires_at)
        cookie = self.created.cookies[COOKIE]
        self.assertTrue(cookie["httponly"] and cookie["samesite"] == "Strict")
        self.assertEqual(cookie["path"], "/api/pairing/")
        self.assertEqual(self.created["Cache-Control"], "no-store")
        receiver = session.participants.get()
        self.assertEqual(receiver.role, Role.RECEIVER)
        self.assertTrue(receiver.token_digest == digest("participant", cookie.value))
        self.assertTrue(cookie.value.encode() not in self.created.content)
        self.assertEqual(set(self.status(self.receiver).json()),
                         {"id", "status", "me", "peer", "expires_at", "server_time"})

    def test_collision_retry_and_leading_zero(self):
        with patch("pairing.services.secrets.randbelow", side_effect=[int(self.invite["code"]), 13, 14]):
            response = post(Client(), "create", DEVICE, secure=True)
        self.assertEqual(response.status_code, 201)
        self.assertTrue(response.cookies[COOKIE]["secure"])
        self.assertTrue(response.json()["code"].startswith("0"))
        self.assertNotEqual(self.session, response.json()["id"])
        self.assertEqual(PairingSession.objects.filter(pk__in=[self.session, response.json()["id"]]).count(), 2)

    def test_qr_png_fragment_and_single_use(self):
        created, invitation = self.qr_invitation()
        self.assertTrue(base64.b64decode(created["qr"].split(",")[1]).startswith(b"\x89PNG"))
        self.assertTrue(len(invitation) == 43 and invitation.encode() not in str(created).encode())
        row = PairingSession.objects.get(pk=created["id"])
        self.assertTrue(row.invitation_token_digest == digest("invite", invitation))
        data = dict(PHONE, invitation=invitation)
        self.assertEqual(post(self.sender, "join", data).status_code, 201)
        self.assertEqual(post(Client(), "join", data).status_code, 404)
        self.assertEqual(post(Client(), "join", dict(PHONE, code=created["code"])).status_code, 404)

    def test_manual_pending_and_approved_visibility(self):
        pending = self.request_access()
        self.assertIsNone(pending["peer"])
        self.assertEqual(pending["me"]["status"], Presence.PENDING)
        receiver = self.status(self.receiver).json()
        self.assertEqual(receiver["peer"]["name"], PHONE["name"])
        self.assertEqual(receiver["status"], State.APPROVAL_PENDING)
        self.assertEqual(post(Client(), "join", self.manual).status_code, 404)
        response = post(self.receiver, "accept", self.decision, self.session)
        self.assertEqual(response.json()["status"], State.PAIRED)
        self.assertEqual(self.status(self.sender).json()["peer"]["name"], DEVICE["name"])
        self.assertEqual(self.members.filter(status=Presence.ACTIVE).count(), 2)
        self.assertEqual(post(Client(), "join", self.manual).status_code, 404)

    def test_invalid_shape_type_length_and_untrusted_controls(self):
        for data in ([], {"code": 1}, dict(self.manual, invitation="x"),
                     dict(self.manual, code="12345"), dict(self.manual, name=" "),
                     dict(self.manual, name="x" * 41), dict(self.manual, name="a\u202eb"),
                     dict(self.manual, type="car"), dict(self.manual, code="\u0661" * 6)):
            self.assertEqual(post(self.sender, "join", data).status_code, 400)
        self.assertEqual(post(self.receiver, "status", "{", self.session).status_code, 400)
        self.assertEqual(post(Client(), "create", " " * 2049).status_code, 400)
        self.assertEqual(self.receiver.get("/api/pairing/create/").status_code, 405)

    def test_expired_code_and_token_rejected_before_cleanup(self):
        other, token = self.qr_invitation()
        sessions = PairingSession.objects.filter(pk__in=[self.session, other["id"]])
        past = timezone.now() - timedelta(seconds=1)
        sessions.update(expires_at=past, invitation_expires_at=past)
        for data in (self.manual, dict(PHONE, invitation=token)):
            self.assertEqual(post(self.sender, "join", data).status_code, 404)
        self.assertEqual(sessions.filter(status=State.EXPIRED).count(), 2)
        self.assertEqual(self.status(self.receiver).json()["status"], State.EXPIRED)
        self.assertEqual(post(self.receiver, "regenerate", session=self.session).status_code, 410)

    def test_rejection_revokes_and_requires_new_session(self):
        self.request_access()
        response = post(self.receiver, "reject", self.decision, self.session)
        self.assertEqual(response.json()["status"], State.CLOSED)
        notice = self.status(self.sender).json()
        self.assertEqual(notice, {"status": State.CLOSED, "message": "Pairing rejected."})
        self.assertEqual(post(self.receiver, "accept", self.decision, self.session).status_code, 410)
        self.assertEqual(post(Client(), "join", self.manual).status_code, 404)
        self.assertEqual(post(self.receiver, "create", DEVICE).status_code, 201)

    def test_no_self_join_or_cross_session_access(self):
        self.assertEqual(post(self.receiver, "join", self.manual).status_code, 409)
        other = Client()
        post(other, "create", DEVICE)
        for client in [other, Client()]:
            self.assertEqual(self.status(client).status_code, 403)
            self.assertEqual(post(client, "disconnect", session=self.session).status_code, 403)
        self.sender.cookies[COOKIE] = secrets.token_urlsafe(32)
        self.assertEqual(self.status(self.sender).status_code, 403)
        self.assertEqual(post(self.sender, "current").json()["status"], "IDLE")

    def test_receiver_only_exact_pending_participant(self):
        decision = {"participant_id": str(uuid.uuid4())}
        self.assertEqual(post(self.receiver, "accept", decision, self.session).status_code, 409)
        self.request_access()
        for action in ("accept", "reject"):
            self.assertEqual(post(self.receiver, action, decision, self.session).status_code, 409)
            for client in (self.sender, Client()):
                self.assertEqual(post(client, action, self.decision, self.session).status_code, 403)
        self.assertEqual(post(self.sender, "regenerate", session=self.session).status_code, 403)
        self.assertEqual(post(self.receiver, "regenerate", session=self.session).status_code, 409)
        self.assertEqual(post(self.receiver, "accept", self.decision, self.session).status_code, 200)
        self.assertEqual(post(self.receiver, "accept", self.decision, self.session).status_code, 409)

    def test_regeneration_and_closed_session(self):
        refreshed = post(self.receiver, "regenerate", session=self.session)
        self.assertEqual(refreshed.status_code, 201)
        self.assertTrue(refreshed.json()["code"] != self.invite["code"])
        self.assertEqual(post(self.sender, "join", self.manual).status_code, 404)
        self.assertEqual(self.status(self.receiver).status_code, 403)
        post(self.receiver, "disconnect", session=refreshed.json()["id"])
        self.assertEqual(post(self.sender, "join", dict(PHONE, code=refreshed.json()["code"])).status_code, 404)

    def test_csrf_required_on_create_and_decisions(self):
        browser = Client(enforce_csrf_checks=True)
        self.assertEqual(post(browser, "create", DEVICE).json()["error"]["code"], "csrf")
        browser.get("/send/")
        result = post(browser, "join", self.manual, HTTP_X_CSRFTOKEN=browser.cookies["csrftoken"].value)
        self.assertEqual(result.status_code, 201)
        browser.cookies[COOKIE] = self.receiver.cookies[COOKIE].value
        for action in ("accept", "reject", "disconnect", "status", "regenerate"):
            self.assertEqual(post(browser, action, session=self.session).status_code, 403)

    def test_network_gate_and_separate_key(self):
        options = {"REMOTE_ADDR": "192.168.1.5", "HTTP_X_FORWARDED_FOR": "127.0.0.1"}
        self.assertEqual(post(Client(), "create", DEVICE, **options).status_code, 403)
        with self.settings(PAIRING_SECRET_KEY=""):
            self.assertEqual(post(Client(), "create", DEVICE).status_code, 503)
        with self.settings(ALLOWED_HOSTS=["192.168.1.4"], PAIRING_LAN_HOST="192.168.1.4"):
            with patch("pairing.views.segno.make_qr", wraps=segno.make_qr) as encoder:
                res = post(Client(), "create", DEVICE, HTTP_HOST="192.168.1.4:8000", **options)
                self.assertEqual(res.status_code, 201)
                self.assertTrue(encoder.call_args.args[0].startswith("http://192.168.1.4:8000/send/#invite="))

    @override_settings(PAIRING_LAN_HOST="192.168.1.4", ALLOWED_HOSTS=["192.168.1.4", "127.0.0.1"])
    def test_private_wifi_qr_keeps_port_and_allows_csrf_protected_phone_join(self):
        laptop = Client(enforce_csrf_checks=True, HTTP_HOST="192.168.1.4:8001", REMOTE_ADDR="192.168.1.4")
        phone = Client(enforce_csrf_checks=True, HTTP_HOST="192.168.1.4:8001", REMOTE_ADDR="192.168.1.5")
        origin = "http://192.168.1.4:8001"

        def submit(browser, action, data, session=None):
            return post(browser, action, data, session, HTTP_ORIGIN=origin,
                        HTTP_X_CSRFTOKEN=browser.cookies["csrftoken"].value)

        self.assertTrue(self.invite["local_only"])
        self.assertEqual(laptop.get("/receive/").status_code, 200)
        with patch("pairing.views.segno.make_qr", wraps=segno.make_qr) as encoder:
            created = submit(laptop, "create", DEVICE)
            self.assertEqual(created.status_code, 201)
            link = urlsplit(encoder.call_args.args[0])
        self.assertFalse(created.json()["local_only"])
        self.assertTrue(link.netloc == "192.168.1.4:8001" and link.path == "/send/" and not link.query)
        self.assertEqual(phone.get(link.path).status_code, 200)
        joined = submit(phone, "join", dict(PHONE, invitation=link.fragment.removeprefix("invite=")))
        self.assertEqual(joined.status_code, 201)
        session = created.json()["id"]
        decision = {"participant_id": joined.json()["me"]["id"]}
        self.assertEqual(submit(laptop, "accept", decision, session).json()["status"], State.PAIRED)
        self.assertEqual(submit(phone, "status", {}, session).json()["status"], State.PAIRED)

    @override_settings(PAIRING_LAN_HOST="192.168.1.4", ALLOWED_HOSTS=["192.168.1.4", "127.0.0.1"])
    def test_private_wifi_manual_code_requires_approval_on_two_devices(self):
        origin = "http://192.168.1.4:8001"
        laptop = Client(enforce_csrf_checks=True, HTTP_HOST="192.168.1.4:8001", REMOTE_ADDR="192.168.1.4")
        phone = Client(enforce_csrf_checks=True, HTTP_HOST="192.168.1.4:8001", REMOTE_ADDR="192.168.1.5")

        def submit(browser, action, data, session=None):
            return post(browser, action, data, session, HTTP_ORIGIN=origin,
                        HTTP_X_CSRFTOKEN=browser.cookies["csrftoken"].value)

        self.assertContains(laptop.get("/receive/"), "Manual pairing code")
        self.assertContains(phone.get("/send/"), "Six-digit pairing code")
        created = submit(laptop, "create", DEVICE).json()
        session = created["id"]
        joined = submit(phone, "join", dict(PHONE, code=created["code"]))
        self.assertEqual(joined.status_code, 201)
        self.assertEqual(joined.json()["status"], State.APPROVAL_PENDING)
        waiting = submit(laptop, "status", {}, session).json()
        self.assertEqual(waiting["status"], State.APPROVAL_PENDING)
        self.assertTrue("code" not in waiting and "qr" not in waiting)
        decision = {"participant_id": waiting["peer"]["id"]}
        self.assertEqual(submit(laptop, "accept", decision, session).json()["status"], State.PAIRED)
        for browser in (laptop, phone):
            self.assertEqual(submit(browser, "status", {}, session).json()["status"], State.PAIRED)

    def test_join_budget_shared_between_clients_then_resets(self):
        invalid = dict(PHONE, code=f'{(int(self.invite["code"]) + 1) % 1000000:06d}')
        for _ in range(10):
            self.assertEqual(post(Client(), "join", invalid).status_code, 404)
        limited = post(self.sender, "join", self.manual)
        self.assertEqual(limited.status_code, 429)
        self.assertTrue(0 < int(limited["Retry-After"]) <= 60)
        PairingAttempt.objects.filter(bucket=digest("budget", "join:127.0.0.1")).update(resets_at=timezone.now())
        self.request_access()

    def test_creation_budget_includes_regeneration(self):
        for _ in range(9):
            self.assertEqual(post(Client(), "create", DEVICE).status_code, 201)
        self.assertEqual(post(self.receiver, "regenerate", session=self.session).status_code, 429)
        self.assertEqual(post(Client(), "create", DEVICE).status_code, 429)

    def test_pairing_survives_invite_expiry_but_requires_both_heartbeats(self):
        then = timezone.now()
        with patch("django.utils.timezone.now", return_value=then + timedelta(minutes=4)):
            self.approve()
        with patch("django.utils.timezone.now", return_value=then + timedelta(minutes=6)):
            self.assertEqual(self.status(self.receiver).json()["status"], State.PAIRED)
        with patch("django.utils.timezone.now", return_value=then + timedelta(minutes=10)):
            self.assertEqual(self.status(self.receiver).json()["status"], State.EXPIRED)

    def test_maximum_lifetime_and_heartbeat_query_budget(self):
        self.approve()
        with self.assertNumQueries(4):  # savepoint, locked lookup, members, release
            self.status(self.receiver)
        now = timezone.now()
        PairingSession.objects.filter(pk=self.session).update(paired_at=now - LIFETIME + timedelta(minutes=1))
        with patch("django.utils.timezone.now", return_value=now + timedelta(seconds=45)):
            self.status(self.receiver)
            self.status(self.sender)
        with patch("django.utils.timezone.now", return_value=now + timedelta(seconds=61)):
            self.assertEqual(self.status(self.sender).json()["status"], State.EXPIRED)

    def test_sender_disconnect_ends_both_permissions(self):
        self.approve()
        self.assertEqual(post(self.sender, "disconnect", session=self.session).status_code, 200)
        self.assertEqual(self.status(self.receiver).json()["status"], State.CLOSED)
        self.assertEqual(self.members.filter(status=Presence.DISCONNECTED).count(), 2)
        self.assertEqual(post(self.sender, "disconnect", session=self.session).status_code, 410)

    def test_cleanup_is_bounded_repeatable_and_protects_active_session(self):
        self.approve()
        stale = post(Client(), "create", DEVICE).json()["id"]
        past = timezone.now() - RETENTION
        PairingSession.objects.filter(pk=stale).update(expires_at=past, invitation_expires_at=past)
        budgets = PairingAttempt.objects.filter(bucket__in=[
            digest("budget", "create:127.0.0.1"), digest("budget", "create:all"),
        ])
        self.assertEqual(budgets.update(resets_at=past), 2)
        output = io.StringIO()
        call_command("cleanup_pairings", dry_run=True, stdout=output)
        self.assertRegex(output.getvalue(), r"expire=[1-9]")
        self.assertEqual(PairingSession.objects.get(pk=stale).status, State.WAITING)
        call_command("cleanup_pairings", batch_size=1, stdout=output)
        self.assertTrue(budgets.exists())
        call_command("cleanup_pairings", stdout=output)
        self.assertEqual(PairingSession.objects.get(pk=stale).status, State.EXPIRED)
        PairingSession.objects.filter(pk=stale).update(closed_at=past)
        for _ in range(2):
            call_command("cleanup_pairings", stdout=output)
        self.assertFalse(budgets.exists())
        self.assertFalse(PairingSession.objects.filter(pk=stale).exists())
        self.assertEqual(PairingSession.objects.get(pk=self.session).status, State.PAIRED)
        self.assertEqual(self.members.count(), 2)

    def test_database_role_limit(self):
        self.request_access()
        for role in (Role.RECEIVER, Role.SENDER, "EXTRA"):
            with self.assertRaises(IntegrityError), transaction.atomic():
                SessionParticipant.objects.create(
                    session_id=self.session, role=role, status=Presence.ACTIVE,
                    device_type="unknown", device_name="Test", last_seen_at=timezone.now(),
                    token_digest=secrets.token_hex(32),
                )

    def test_admin_read_only_and_private(self):
        user = get_user_model().objects.create_superuser("operator", password=None)
        self.client.force_login(user)
        for model in (PairingSession, SessionParticipant):
            model_admin = admin.site._registry[model]
            self.assertFalse(model_admin.has_change_permission(None))
            self.assertFalse(model_admin.has_add_permission(None))
            self.assertFalse(model_admin.has_delete_permission(None))
            path = f"/admin/pairing/{model._meta.model_name}/"
            pk = self.session if model is PairingSession else self.members.get().pk
            for url in (path, f"{path}{pk}/change/"):
                page = self.client.get(url)
                self.assertEqual(page.status_code, 200)
                self.assertTrue(b"digest" not in page.content.lower())
                self.assertTrue(DEVICE["name"].encode() not in page.content)


@override_settings(PAIRING_SECRET_KEY=secrets.token_hex(32))
class PairingRaceTests(PairingFixture, TransactionTestCase):
    def race(self, first, second):
        self.assertEqual(connection.vendor, "postgresql")
        barrier = Barrier(2)

        def worker(task):
            try:
                barrier.wait(timeout=10)
                return task().status_code
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as pool:
            return list(pool.map(worker, [first, second]))

    def test_only_one_simultaneous_join(self):
        def join():
            return post(Client(), "join", self.manual)
        self.assertEqual(sorted(self.race(join, join)), [201, 404])
        self.assertEqual(self.members.count(), 2)

    def test_approval_serializes(self):
        self.request_access()

        def accept():
            browser = Client()
            browser.cookies[COOKIE] = self.receiver.cookies[COOKIE].value
            return post(browser, "accept", self.decision, self.session)
        self.assertEqual(sorted(self.race(accept, accept)), [200, 409])
        self.assertEqual(PairingSession.objects.get(pk=self.session).status, State.PAIRED)

    def test_join_racing_regeneration(self):
        active_count = PairingSession.objects.filter(closed_at=None).count()
        results = self.race(
            lambda: post(self.sender, "join", self.manual),
            lambda: post(self.receiver, "regenerate", session=self.session),
        )
        self.assertIn(results, ([201, 409], [404, 201]))
        self.assertEqual(PairingSession.objects.filter(closed_at=None).count(), active_count)
        self.assertEqual(post(Client(), "join", self.manual).status_code, 404)
