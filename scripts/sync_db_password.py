"""Update the ignored local .env after a PostgreSQL administrator rotates the password."""

import getpass
import io
import logging
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import warnings

import psycopg
from dotenv import dotenv_values

ROOT = Path(__file__).resolve().parents[1]


def check_role(settings, password):
    with psycopg.connect(
        dbname="flick_share_db", user="flick_share_user", password=password,
        host=settings["DB_HOST"], port="5432", connect_timeout=5,
        options="-c default_transaction_read_only=on",
    ) as db:
        checked = db.execute("""
            SELECT current_database() = 'flick_share_db',
                   inet_server_addr() IN ('127.0.0.1'::inet, '::1'::inet),
                   current_user = 'flick_share_user',
                   rolcanlogin AND NOT (rolsuper OR rolcreatedb OR rolcreaterole
                                       OR rolreplication OR rolbypassrls)
            FROM pg_roles WHERE rolname = current_user
        """).fetchone()
        if not db.pgconn.used_password or not checked or not all(checked):
            raise ValueError


def synchronize():
    path = ROOT / ".env"
    if not sys.stdin.isatty() or not sys.stderr.isatty():
        raise SystemExit("Run this helper directly in an interactive PowerShell window.")
    if "DB_PASSWORD" in os.environ:
        raise SystemExit("Use a fresh shell without a DB_PASSWORD override.")
    subprocess.run(
        ["git", "check-ignore", "-q", "--", ".env"], cwd=ROOT, check=True,
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    if path.is_symlink() or not path.is_file() or path.stat().st_nlink != 1:
        raise ValueError
    original = path.read_bytes()
    values = dotenv_values(stream=io.StringIO(original.decode("utf-8-sig")))
    if (values.get("DB_USER") != "flick_share_user" or values.get("DB_NAME") != "flick_share_db"
            or values.get("DB_HOST") not in {"localhost", "127.0.0.1", "::1"}
            or values.get("DB_PORT") != "5432"):
        raise SystemExit("This helper supports only the verified local Flick Share database.")
    warnings.simplefilter("error", getpass.GetPassWarning)
    password = getpass.getpass("New flick_share_user password (hidden): ")
    if not password or not password.isprintable() or password == values.get("DB_PASSWORD"):
        raise SystemExit("Use the newly rotated, single-line password.")
    escaped = password.replace("\\", "\\\\").replace("'", "\\'")
    entry = ("DB_PASSWORD='" + escaped + "'").encode()
    updated, count = re.subn(rb"(?m)^DB_PASSWORD[ \t]*=[^\r\n]*", lambda _: entry, original)
    if count != 1 or dotenv_values(stream=io.StringIO(updated.decode("utf-8-sig"))) != dict(
        values, DB_PASSWORD=password
    ):
        raise SystemExit("Cannot safely update this .env format. No changes made.")
    check_role(values, password)
    tmp = tempfile.NamedTemporaryFile(dir=ROOT, prefix=".env.", delete=False)
    try:
        with tmp:
            tmp.write(updated)
            tmp.flush()
            os.fsync(tmp.fileno())
        if path.read_bytes() != original:
            raise SystemExit("Local settings changed during verification. Rerun the helper.")
        os.replace(tmp.name, path)
    finally:
        Path(tmp.name).unlink(missing_ok=True)
    print("Password authentication and role checks passed. Updated only DB_PASSWORD in .env.")


if __name__ == "__main__":
    logging.disable(logging.CRITICAL)
    try:
        synchronize()
    except (Exception, KeyboardInterrupt):
        sys.exit("Sync stopped. Check the local role, password, privileges and private file access.")
