from django.contrib.sessions.models import Session
from django.contrib.staticfiles import finders
from django.db import connection
from django.templatetags.static import static
from django.test import Client, SimpleTestCase, TestCase
from django.urls import reverse


class HomePageTests(SimpleTestCase):
    def test_root_renders_shared_layout_without_database_queries(self):
        self.assertEqual(reverse("core:home"), "/")
        response = self.client.get("/")

        self.assertTemplateUsed(response, "core/home.html")
        self.assertTemplateUsed(response, "base.html")
        self.assertTemplateUsed(response, "components/header.html")
        self.assertContains(response, "Flick Share — Select. Shake. Share.")
        self.assertContains(response, "In development")
        self.assertContains(response, 'href="#main"')
        self.assertContains(response, 'id="main"')

    def test_home_references_discoverable_static_files(self):
        response = self.client.get("/")
        for path in ("css/app.css", "icons/flick.svg", "images/files.svg"):
            with self.subTest(asset=path):
                self.assertContains(response, static(path))
                self.assertIsNotNone(finders.find(path), f"Missing {path}. Run npm run build.")

    def test_home_supports_head_and_rejects_writes(self):
        response = self.client.head("/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.content, b"")
        self.assertEqual(self.client.post("/").status_code, 405)

    def test_csrf_middleware_rejects_tokenless_post(self):
        client = Client(enforce_csrf_checks=True)
        self.assertEqual(client.post("/").status_code, 403)

    def test_admin_route_is_preserved(self):
        self.assertEqual(reverse("admin:index"), "/admin/")
        self.assertRedirects(
            self.client.get("/admin/"),
            "/admin/login/?next=/admin/",
            fetch_redirect_response=False,
        )


class PostgreSQLIntegrationTests(TestCase):
    def test_isolated_postgresql_database_has_django_schema(self):
        self.assertEqual(connection.vendor, "postgresql")
        with connection.cursor() as cursor:
            cursor.execute("SELECT current_database()")
            database = cursor.fetchone()[0]
        self.assertEqual(database, connection.settings_dict["NAME"])
        self.assertTrue(database.startswith("test_"), "Expected a Django test database")
        self.assertIn(Session._meta.db_table, connection.introspection.table_names())
