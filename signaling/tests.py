import io
import secrets
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from threading import Barrier
from unittest.mock import patch

from django.core.management import call_command
from django.core.management.base import CommandError
from django.db import connection, connections
from django.test import Client, TestCase, TransactionTestCase, override_settings
from django.utils import timezone

from pairing.models import PairingAttempt, PairingSession
from pairing.security import digest
from pairing.tests import PairingFixture, post
from pairing.views import COOKIE

from .models import Kind, Negotiation, Signal
from .views import BATCH, MAX_MESSAGES

SYNC = {"generation": 1, "after": 0}
RESTART = {"generation": 1}


def sample(kind=Kind.OFFER, generation=1):
    payload = {}
    if kind in (Kind.OFFER, Kind.ANSWER):
        payload["sdp"] = "\r\n".join([
            "v=0", "o=- 1 2 IN IP4 127.0.0.1", "s=-", "t=0 0",
            "m=application 9 UDP/DTLS/SCTP webrtc-datachannel",
            "a=ice-ufrag:demo", "a=ice-pwd:" + secrets.token_urlsafe(24), "a=setup:actpass",
            "a=fingerprint:sha-256 " + ":".join(["00"] * 32), "a=sctp-port:5000", "",
        ])
    if kind == Kind.ICE:
        payload = {"candidate": "candidate:1 1 UDP 123 peer.local 5371 typ host",
                   "sdpMid": "0", "sdpMLineIndex": 0}
    return {"type": kind, "payload": payload, "generation": generation, "message_id": str(uuid.uuid4())}


class SignalFixture(PairingFixture):
    def setUp(self):
        super().setUp()
        self.assertEqual(self.approve().status_code, 200)

    def send(self, browser, action, data, session=None, **options):
        return post(browser, f"signaling/{action}", data, session or self.session, **options)


@override_settings(PAIRING_SECRET_KEY=secrets.token_hex(32))
class SignalTests(SignalFixture, TestCase):
    def test_only_approved_cookie_and_correct_session(self):
        for action, data in (("publish", sample()), ("sync", SYNC), ("restart", RESTART)):
            self.assertEqual(self.send(Client(), action, data).status_code, 403)
            self.assertEqual(self.send(self.sender, action, data, uuid.uuid4()).status_code, 403)
        self.assertEqual(self.created.cookies[COOKIE]["path"], "/api/pairing/")
        self.assertEqual(self.send(self.sender, "sync", SYNC, REMOTE_ADDR="192.0.2.1").status_code, 403)

    def test_pending_session_denied(self):
        browser = Client()
        created = post(browser, "create", {"name": "Other", "type": "computer"}).json()
        self.assertEqual(self.send(browser, "sync", SYNC, created["id"]).status_code, 403)
        self.assertEqual(self.send(browser, "sync", SYNC).status_code, 403)

    def test_csrf_and_no_store(self):
        browser = Client(enforce_csrf_checks=True)
        browser.cookies[COOKIE] = self.sender.cookies[COOKIE].value
        self.assertEqual(self.send(browser, "sync", SYNC).status_code, 403)
        browser.get("/send/")
        response = self.send(browser, "sync", SYNC, HTTP_X_CSRFTOKEN=browser.cookies["csrftoken"].value)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Cache-Control"], "no-store")

    def test_retry_order_and_recipient(self):
        offer = sample()
        first = self.send(self.receiver, "publish", offer)
        self.assertEqual(first.status_code, 201)
        duplicate = self.send(self.receiver, "publish", offer)
        self.assertEqual(duplicate.status_code, 200)
        self.assertEqual(duplicate.json(), first.json())
        changed = dict(sample(), message_id=offer["message_id"])
        self.assertEqual(self.send(self.receiver, "publish", changed).status_code, 409)
        self.assertEqual(self.send(self.receiver, "publish", sample(Kind.ICE)).status_code, 201)
        self.assertEqual(self.send(self.sender, "publish", sample(Kind.ANSWER)).status_code, 201)
        self.assertEqual(self.send(self.receiver, "publish", sample(Kind.END)).status_code, 201)
        self.assertEqual(self.send(self.receiver, "publish", sample(Kind.ICE)).status_code, 409)
        for browser, expected in [(self.sender, [1, 2, 4]), (self.receiver, [3])]:
            for _ in range(2):
                rows = self.send(browser, "sync", SYNC).json()["messages"]
                self.assertEqual([r["sequence"] for r in rows], expected)
        rest = self.send(self.sender, "sync", dict(SYNC, after=2)).json()["messages"]
        self.assertEqual([r["sequence"] for r in rest], [4])

    def test_invalid_envelopes_size_and_roles(self):
        for data in (dict(sample(), sender=str(uuid.uuid4())), dict(sample(), type="FILE"),
                     dict(sample(), payload={"sdp": "v=0"}), dict(sample(), generation=True),
                     dict(sample(Kind.ICE), payload={"candidate": "bad", "sdpMid": None, "sdpMLineIndex": 0}),
                     dict(sample(Kind.END), payload={"data": "unexpected"})):
            self.assertEqual(self.send(self.receiver, "publish", data).status_code, 400)
        self.assertEqual(self.send(self.receiver, "publish", {"data": "x" * 42000}).status_code, 413)
        self.assertEqual(self.send(self.sender, "publish", sample()).status_code, 403)
        self.assertEqual(self.send(self.sender, "publish", sample(Kind.ANSWER)).status_code, 409)
        self.assertEqual(self.send(self.receiver, "publish", sample(Kind.ICE)).status_code, 409)

    def test_batches_and_total_limit(self):
        self.send(self.receiver, "publish", sample())
        for _ in range(BATCH):
            self.send(self.receiver, "publish", sample(Kind.ICE))
        batch = self.send(self.sender, "sync", SYNC).json()
        self.assertTrue(batch["more"])
        self.assertEqual(len(batch["messages"]), BATCH)
        Negotiation.objects.filter(pk=self.session).update(sequence=MAX_MESSAGES)
        self.assertEqual(self.send(self.receiver, "publish", sample(Kind.ICE)).status_code, 409)

    def test_inbox_query_count_is_independent_of_batch_size(self):
        self.send(self.receiver, "publish", sample())

        def count_queries():
            count = 0

            def count_only(execute, sql, params, many, context):
                nonlocal count
                count += 1
                return execute(sql, params, many, context)

            with connection.execute_wrapper(count_only):
                self.assertEqual(self.send(self.sender, "sync", SYNC).status_code, 200)
            return count

        count_queries()  # initialize this participant's request budget
        single = count_queries()
        for _ in range(BATCH - 1):
            self.send(self.receiver, "publish", sample(Kind.ICE))
        self.assertEqual(count_queries(), single)
        self.assertLessEqual(single, 14)

    def test_generations_and_cleanup(self):
        old = sample()
        self.send(self.receiver, "publish", old)
        for client in [self.receiver, self.sender]:
            self.assertEqual(self.send(client, "restart", RESTART).json()["generation"], 2)
        self.assertEqual(self.send(self.receiver, "publish", old).status_code, 409)
        self.assertEqual(self.send(self.sender, "sync", SYNC).json()["messages"], [])
        self.assertEqual(self.send(self.receiver, "publish", sample(generation=2)).status_code, 201)
        rows = Signal.objects.filter(negotiation_id=self.session)
        call_command("cleanup_signaling", dry_run=True, stdout=io.StringIO())
        self.assertEqual(rows.count(), 2)
        for _ in range(2):
            call_command("cleanup_signaling", stdout=io.StringIO())
        self.assertEqual(list(rows.values_list("generation", flat=True)), [2])
        with self.assertRaises(CommandError):
            call_command("cleanup_signaling", batch_size=0)

    def test_expiration(self):
        self.send(self.receiver, "publish", sample())
        with patch("django.utils.timezone.now", return_value=timezone.now() + timedelta(seconds=121)):
            response = self.send(self.sender, "sync", SYNC).json()
            self.assertTrue(response["expired"])
            self.assertFalse(response["messages"])
            call_command("cleanup_signaling", stdout=io.StringIO())
            self.assertFalse(Signal.objects.filter(negotiation_id=self.session).exists())

    def test_closed_pairing(self):
        post(self.receiver, "disconnect", session=self.session)
        self.assertEqual(self.send(self.sender, "sync", SYNC).status_code, 410)

    def test_expired_pairing(self):
        PairingSession.objects.filter(pk=self.session).update(expires_at=timezone.now())
        self.assertEqual(self.send(self.receiver, "publish", sample()).status_code, 410)

    def test_throttle(self):
        member = self.invite["me"]["id"]
        self.send(self.receiver, "sync", SYNC)
        PairingAttempt.objects.filter(pk=digest("budget", f"signal:member:{member}")).update(count=240)
        result = self.send(self.receiver, "sync", SYNC)
        self.assertEqual(result.status_code, 429)
        self.assertIn("Retry-After", result)

    @override_settings(WEBRTC_STUN_URLS=("stun:example.org:3478", "turn:ignored", "https://example.org"))
    def test_ice_allowlist(self):
        result = self.send(self.sender, "sync", dict(SYNC, generation=0)).json()
        self.assertEqual(result["iceServers"], [{"urls": "stun:example.org:3478"}])


@override_settings(PAIRING_SECRET_KEY=secrets.token_hex(32))
class SignalRaceTests(SignalFixture, TransactionTestCase):
    def test_concurrent_retry_and_restart(self):
        self.assertEqual(connection.vendor, "postgresql")
        barrier = Barrier(2)

        def race(browser):
            try:
                barrier.wait(timeout=10)
                return self.send(browser, action, data).status_code
            finally:
                connections.close_all()

        second = Client()
        second.cookies[COOKIE] = self.receiver.cookies[COOKIE].value
        with ThreadPoolExecutor(max_workers=2) as pool:
            action, data = "publish", sample()
            self.assertEqual(sorted(pool.map(race, [self.receiver, second])), [200, 201])
            action, data = "restart", RESTART
            self.assertEqual(list(pool.map(race, [self.receiver, self.sender])), [200, 200])
        self.assertEqual(Negotiation.objects.get(pk=self.session).generation, 2)
        self.assertEqual(Signal.objects.filter(negotiation_id=self.session).count(), 1)
