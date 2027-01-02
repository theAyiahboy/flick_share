"""Opt-in, single-address TLS for the protected Windows phone launcher only."""
import os
import ssl
import sys
from ipaddress import ip_address, ip_network
from pathlib import Path

from django.core.servers.basehttp import ThreadedWSGIServer, WSGIRequestHandler


class RequestHandler(WSGIRequestHandler):
    def get_environ(self):
        env = super().get_environ()
        env["HTTPS"] = "on"
        env["wsgi.url_scheme"] = "https"
        return env

    def log_message(self, *args):
        # Avoid recording participant URLs.
        pass


class LocalTLS(ThreadedWSGIServer):
    request_queue_size = 64
    daemon_threads = True

    def finish_request(self, request, client_address):
        # Perform TLS in the request thread. An idle client cannot block accept().
        request.settimeout(10)
        try:
            with self.context.wrap_socket(request, server_side=True) as stream:
                super().finish_request(stream, client_address)
        except (ssl.SSLError, TimeoutError, ConnectionError):
            return


def tls_context(folder):
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.minimum_version = ssl.TLSVersion.TLSv1_2
    context.load_cert_chain(folder / "phone.pem", folder / "phone-key.pem")
    return context


def application():
    from django.conf import settings
    from django.contrib.staticfiles.handlers import StaticFilesHandler
    from django.core.wsgi import get_wsgi_application

    os.environ["DJANGO_SETTINGS_MODULE"] = "config.settings"
    settings.CSRF_COOKIE_SECURE = True
    settings.SESSION_COOKIE_SECURE = True
    if settings.DEBUG:
        raise RuntimeError("Debug must be off")
    return StaticFilesHandler(get_wsgi_application())


def main():
    host = os.environ["PAIRING_LAN_HOST"]
    networks = ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")
    if not any(ip_address(host) in ip_network(net) for net in networks):
        raise ValueError("Private IPv4 address required")
    if os.environ.get("ALLOWED_HOSTS") != host:
        raise ValueError("Exactly one matching host is required")
    context = tls_context(Path(os.environ["LOCALAPPDATA"]) / "FlickShare" / "TLS")
    app = application()
    with LocalTLS((host, 8001), RequestHandler, allow_reuse_address=False) as server:
        server.context = context
        server.set_app(app)
        server.serve_forever()


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, RuntimeError, KeyError):
        sys.exit("Check the private Wi-Fi address, local TLS files and launcher configuration.")
