"""Exercise real TLS locally without installing a CA or opening a LAN port."""
import os
import ssl
import subprocess
import tempfile
import threading
import unittest
from http.client import HTTPSConnection
from pathlib import Path
from unittest.mock import patch

from scripts.phone_https import LocalTLS, RequestHandler, application, tls_context

OPENSSL = Path(r"C:\Program Files\Git\usr\bin\openssl.exe")


@unittest.skipUnless(OPENSSL.is_file(), "Git for Windows OpenSSL unavailable")
class LocalTLSTest(unittest.TestCase):
    def test_verified_loopback_secure_cookie_and_mismatched_host(self):
        with tempfile.TemporaryDirectory() as tmp, patch.dict(os.environ, {
            "ALLOWED_HOSTS": "127.0.0.1", "DEBUG": "False", "PAIRING_LAN_HOST": "127.0.0.1",
        }):
            folder = Path(tmp)
            subprocess.run([
                OPENSSL, "req", "-x509", "-newkey", "rsa:2048", "-nodes",
                "-days", "1", "-subj", "/CN=FlickShare-Test", "-addext", "subjectAltName=IP:127.0.0.1",
                "-out", "phone.pem", "-keyout", "phone-key.pem",
            ], check=True, cwd=folder, capture_output=True)
            context = ssl.create_default_context(cafile=str(folder / "phone.pem"))
            with LocalTLS(("127.0.0.1", 0), RequestHandler) as server:
                server.context = tls_context(folder)
                server.set_app(application())
                thread = threading.Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    conn = HTTPSConnection("127.0.0.1", server.server_port, context=context, timeout=5)
                    conn.request("GET", "/send/")
                    response = conn.getresponse()
                    self.assertEqual(response.status, 200)
                    self.assertTrue("Secure" in response.getheader("Set-Cookie", ""))
                    self.assertTrue(b"throw-view" in response.read())
                    conn.close()
                    wrong = HTTPSConnection("localhost", server.server_port, context=context, timeout=5)
                    with self.assertRaises(ssl.SSLCertVerificationError):
                        wrong.connect()
                    wrong.close()
                finally:
                    server.shutdown()
                    thread.join(timeout=3)
