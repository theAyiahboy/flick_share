import re
from html.parser import HTMLParser
from urllib.parse import urlsplit

from django.contrib.staticfiles import finders
from django.http import Http404
from django.test import RequestFactory, SimpleTestCase, override_settings
from django.urls import resolve, reverse
from django.views import defaults


class PageLinks(HTMLParser):
    def __init__(self):
        super().__init__()
        self.destinations = set()
        self.assets = set()

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        link = attributes.get("href") or attributes.get("src")
        if link and not link.startswith("#"):
            target = self.destinations if tag == "a" else self.assets
            target.add(link)


class InterfaceTests(SimpleTestCase):
    pages = ("home", "send", "receive", "history", "settings", "help", "preview")

    def test_routes_use_shared_layout_and_have_one_heading(self):
        for name in self.pages:
            with self.subTest(page=name):
                path = "/" if name == "home" else f"/{name}/"
                self.assertEqual(reverse(f"core:{name}"), path)
                page = self.client.get(path)
                self.assertEqual(page.status_code, 200)
                self.assertTemplateUsed(page, f"core/{name}.html")
                for component in ("navigation", "brand", "header", "footer", "theme_switcher"):
                    self.assertTemplateUsed(page, f"components/{component}.html")
                self.assertContains(page, "<h1", count=1)
                self.assertContains(page, 'href="#main"')
                if name != "preview":
                    self.assertContains(page, 'aria-current="page"')
                self.assertNotIn("sessionid", page.cookies)

    def test_all_application_links_and_assets_are_local_and_resolvable(self):
        for name in self.pages:
            parser = PageLinks()
            parser.feed(self.client.get(reverse(f"core:{name}")).content.decode())
            for route in self.pages:
                self.assertIn(reverse(f"core:{route}"), parser.destinations)
            for url in parser.destinations:
                target = urlsplit(url)
                self.assertFalse(target.netloc or target.scheme)
                self.assertEqual(resolve(target.path).namespace, "core")
                if target.fragment:
                    markup = self.client.get(target.path).content.decode()
                    self.assertRegex(markup, f'(id|data-scene)="{re.escape(target.fragment)}"')
            for url in parser.assets:
                self.assertTrue(url.startswith("/static/"), url)
                self.assertTrue(finders.find(urlsplit(url).path.removeprefix("/static/")), url)

    def test_pages_are_read_only(self):
        for name in self.pages:
            path = reverse(f"core:{name}")
            with self.subTest(page=name):
                self.assertEqual(self.client.head(path).status_code, 200)
                self.assertEqual(self.client.post(path).status_code, 405)

    def test_send_starts_with_connection_and_a_disabled_hidden_picker(self):
        page = self.client.get("/send/")
        self.assertContains(page, '<h1 id="send-heading">Connect a device</h1>')
        self.assertContains(page, 'id="sender-files" class="panel" aria-label="File selection" hidden')
        self.assertContains(page, 'id="picker" type="file" multiple hidden disabled')
        self.assertRegex(page.content.decode(), r'<button id="browse"[^>]* disabled>')
        self.assertNotContains(page, "Send again")
        self.assertNotContains(self.client.get("/preview/"), "Send again")

    def test_selection_is_local_and_connection_is_a_dialog(self):
        page = self.client.get("/send/")
        self.assertContains(page, 'type="file" multiple')
        self.assertContains(page, 'data-open="connect"')
        self.assertContains(page, "0 files · 0 B")
        self.assertContains(page, 'id="discover"')
        self.assertNotContains(page, "<form")
        self.assertNotContains(page, "multipart/form-data")

    def test_transfer_views_require_a_live_peer_and_an_explicit_decision(self):
        for path in ("/send/", "/receive/"):
            with self.subTest(path=path):
                page = self.client.get(path)
                self.assertIn("no-store", page["Cache-Control"])
                self.assertContains(page, 'id="transfer" aria-labelledby="tx-title" hidden', count=1)
                self.assertContains(page, 'id="tx-title" role="status"')
                for action in ("send", "accept", "reject", "cancel", "again"):
                    self.assertContains(page, f'id="tx-{action}" hidden', count=1)
                self.assertContains(page, '<ol id="tx-files"></ol>')
                self.assertNotContains(page, "blob:")
                self.assertNotContains(page, "multipart/form-data")

    @override_settings(DEBUG=False, PAIRING_LAN_HOST="")
    def test_practice_is_separate_and_verbose_metrics_are_development_only(self):
        settings = self.client.get("/settings/")
        self.assertContains(settings, 'id="motion-practice"')
        self.assertNotContains(settings, 'id="throw-now"')
        self.assertNotContains(settings, 'id="motion-metrics"')
        for path in ("/send/", "/receive/"):
            page = self.client.get(path)
            self.assertContains(page, 'id="launch-options" hidden')
            self.assertContains(page, 'id="send-now"')
            self.assertNotContains(page, 'id="throw-now"')
            self.assertNotContains(page, 'id="motion-arm"')
            self.assertNotContains(page, 'id="motion-practice"')
            self.assertNotContains(page, "Enable Motion Sharing")
            self.assertNotContains(page, 'id="motion-metrics"')
        with self.settings(PAIRING_LAN_HOST="192.168.1.12"):
            self.assertNotContains(self.client.get("/send/"), 'id="motion-metrics"')
            self.assertContains(self.client.get("/send/?diagnostics=1"), 'id="motion-metrics"')

    def test_receive_and_history_start_without_session_or_activity(self):
        receive = self.client.get("/receive/")
        self.assertContains(receive, "QR unavailable")
        self.assertContains(receive, 'id="visible-nearby"')
        self.assertContains(receive, 'id="trust"')
        history = self.client.get("/history/")
        self.assertContains(history, "No transfers yet")
        self.assertNotContains(history, "<time")
        for name in self.pages[:-1]:
            page = self.client.get(reverse(f"core:{name}"))
            self.assertNotContains(page, "Coast.jpg")
            self.assertNotContains(page, "<progress")

    def test_illustrative_states_are_separate_and_marked(self):
        page = self.client.get("/preview/")
        self.assertContains(page, "Sample data only")
        markup = page.content.decode()
        states = re.findall(r'data-scene="(.*?)"', markup)
        self.assertEqual(len(set(states)), 16)
        self.assertEqual(states, re.findall(r'<option value="(.*?)"', markup))
        self.assertContains(page, "<progress", count=3)
        self.assertContains(page, 'aria-label="Download Coast.jpg" disabled')
        self.assertNotContains(page, "<form")

    def test_theme_is_loaded_before_stylesheet(self):
        markup = self.client.get("/settings/").content.decode()
        self.assertLess(markup.index("js/theme.js"), markup.index("css/app.css"))
        for value in ("light", "dark", "system"):
            self.assertIn(f'name="settings-theme" value="{value}"', markup)
        self.assertIn('type="checkbox" disabled', markup)

    @override_settings(DEBUG=False)
    def test_error_pages_keep_status_and_hide_internal_details(self):
        request = RequestFactory().get("/missing/")
        error = Http404("private diagnostic")
        for status, response in (
            (400, defaults.bad_request(request, error)),
            (403, defaults.permission_denied(request, error)),
            (404, self.client.get("/missing/")),
            (500, defaults.server_error(request)),
        ):
            with self.subTest(status=status):
                self.assertContains(response, "Return home", status_code=status)
                self.assertNotContains(response, "private diagnostic", status_code=status)
