"""Offline regression checks. Only temporary files and synthetic values are used."""

import io
import os
import secrets
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest.mock import patch

from dotenv import dotenv_values

from scripts import sync_db_password as helper


class RemediationTests(unittest.TestCase):
    def test_example_contains_only_blank_assignments(self):
        fields = dotenv_values(helper.ROOT / ".env.example", interpolate=False)
        self.assertTrue({"SECRET_KEY", "DB_PASSWORD"} <= fields.keys())
        self.assertTrue(all(value == "" for value in fields.values()))

    def setup_private_file(self):
        root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.enterContext(patch.object(helper, "ROOT", root))
        self.enterContext(patch.dict(os.environ))
        os.environ.pop("DB_PASSWORD", None)
        self.enterContext(patch.object(helper.sys.stdin, "isatty", return_value=True))
        self.enterContext(patch.object(helper.sys.stderr, "isatty", return_value=True))
        self.enterContext(patch.object(helper.subprocess, "run"))
        self.enterContext(helper.warnings.catch_warnings())
        self.new = secrets.token_urlsafe(32)
        self.enterContext(patch.object(helper.getpass, "getpass", return_value=self.new))
        self.connect = self.enterContext(patch.object(helper.psycopg, "connect"))
        self.db = self.connect.return_value.__enter__.return_value
        self.db.pgconn.used_password = True
        self.db.execute.return_value.fetchone.return_value = (True, True, True, True)
        self.path = root / ".env"
        self.path.write_text(
            "DB_HOST=localhost\nDB_PORT=5432\nDB_NAME=flick_share_db\n"
            "DB_USER=flick_share_user\nDB_PASSWORD=" + secrets.token_urlsafe(32)
            + "\nSECRET_KEY=" + secrets.token_urlsafe(64) + "\n",
            encoding="utf-8",
        )
        self.before = self.path.read_bytes()

    def test_verified_sync_updates_only_the_password_without_echo(self):
        self.setup_private_file()
        expected = dict(dotenv_values(self.path), DB_PASSWORD=self.new)
        with redirect_stdout(io.StringIO()) as output:
            helper.synchronize()
        self.assertTrue(dotenv_values(self.path) == expected)
        self.assertTrue(self.new not in output.getvalue())
        self.assertTrue(self.connect.call_args.kwargs["password"] == self.new)
        self.assertEqual(list(self.path.parent.iterdir()), [self.path])

    def test_privileged_role_or_unused_password_preserves_private_file(self):
        self.setup_private_file()
        for used, restricted in [(False, True), (True, False)]:
            self.db.pgconn.used_password = used
            self.db.execute.return_value.fetchone.return_value = (True, True, True, restricted)
            with self.assertRaises(ValueError):
                helper.synchronize()
            self.assertTrue(self.path.read_bytes() == self.before)

    def test_concurrent_edit_is_preserved(self):
        self.setup_private_file()
        changed = self.before + b"# another edit\n"

        def edit_during_check():
            self.path.write_bytes(changed)
            return True, True, True, True

        self.db.execute.return_value.fetchone.side_effect = edit_during_check
        with self.assertRaises(SystemExit):
            helper.synchronize()
        self.assertTrue(self.path.read_bytes() == changed)
        self.assertEqual(list(self.path.parent.iterdir()), [self.path])
