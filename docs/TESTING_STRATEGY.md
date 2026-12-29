# Testing strategy

## Phase 2 interface

Use the local checkout, existing private configuration and PostgreSQL service. Stop the CSS watcher before testing. Check `test_flick_share_db` is the project's reserved test database using the identity check in the [foundation section](#phase-1-foundation). Never reuse another database for testing.

```powershell
Set-Location -LiteralPath 'C:\Users\Vanni\Desktop\Projects\flick_share'
npm.cmd run build
.\.venv\Scripts\python.exe manage.py check
npm.cmd test
.\.venv\Scripts\python.exe manage.py test --keepdb
.\.venv\Scripts\python.exe manage.py runserver
```

Expect successful compilation, zero local system issues, ten Node tests and fourteen Django tests. `--keepdb` preserves the isolated test database. If another Flick Share server is already running on port 8000, use it. Otherwise the last command starts [the app](http://127.0.0.1:8000/). Stop only the server you started with Ctrl+C.

The six Django and two CSS tests from Phase 1 remain intact. `core/test_ui.py` checks seven read-only views, shared navigation and headings, links, assets, preview separation, theme script placement and error responses. `tests/ui.test.cjs` tests file metadata, quantities, totals, theme precedence, storage synchronization, persistence and failure using the built-in Node test runner. These tests do not launch browsers.

### Browser review

1. Visit [all seven routes](../README.md#explore-the-interface) in Chrome and Edge. In DevTools, open Console and Network. Confirm no unexpected errors, failed resources or third-party requests. Try the two home actions, all desktop links, then More on mobile. Check the current section indicator, back navigation and the Privacy link.
2. Tab from the page start. The skip link should appear and Enter should move to main. Open the appearance dialog by keyboard. Tab inside, press Escape and confirm focus returns. Check the mobile More and Connect Device dialogs similarly. Test zoom, touch and a screen reader where available. Enable reduced motion and verify transitions are disabled.
3. In Send select multiple harmless files and then add another. Drop files from desktop. Check names, type, sizes, total count, zero-byte files, long names, removal and clearing. Files accumulate even when names repeat. Totals sum raw bytes before decimal formatting. No selected file should generate an upload or metadata request. Reload or leave and return to confirm the list clears. Connect Device must clearly indicate Phase 3. Never enter a real code.
4. In Settings switch between Light, Dark and System. Reload and change pages. Change the OS preference in System and verify the page follows it. Check the header switcher and a second tab. With site storage denied expect a page-only change. Only `flick-share.theme` should be written to LocalStorage. Confirm other settings are disabled.
5. Ensure Receive has no usable code and History has no sample record. Use Preview's menu, arrows and browser Back for all 16 examples. Confirm the sample label stays clear, progress is static and operational controls are disabled. Help should explain available and planned behavior separately.

### Responsive and visual evidence

The Phase 2 run used temporary headless Chrome and Edge profiles against a loopback Django server. At 320×640, 375×812, 390×844, 430×932, 768×1024, 1024×768, 1280×900, 1440×900, 1920×1080 and landscape 844×390, each page was checked in both themes. Repeat with DevTools and watch for horizontal scrolling, clipped controls, overlap, missing images, unusable navigation and focus hidden under the bottom bar. Inspect the temporary status messages and the narrowest preview states.

The browser runs used the browser debugging protocol to check actual dimensions, controls, local requests, console messages, images, accessible names, reduced-motion styling, focus movement and theme behavior. The tests intercepted the native chooser and supplied temporary text files, then used a synthetic drop with long and HTML-like names. The desktop file manager and physical touch picker still need human review. Initial automation omitted the Enter character and lost a Unicode separator in the Windows shell. Corrected input and string encoding passed on both browsers. No application security control was relaxed.

Local Chrome evidence lives in the ignored `artifacts/phase2/` directory. Files are `home-light.png`, `home-dark.png`, `mobile-home.png`, `mobile-send.png`, `receive.png`, `settings.png`, `settings-dark.png` and `history.png`. Mobile captures are emulated viewports.

### Physical phone layout check

Keep the current debug server on loopback while credentials and database privileges remain unresolved. On a separately approved, access-controlled HTTPS test origin on a trusted private network, join the same network, open that origin on Android Chrome and iPhone Safari and repeat the walkthrough above. Check both orientations, safe areas, keyboard visibility, the OS picker, long lists, scrolling and device theme changes. Test only non-sensitive files. Do not widen host allowlists, expose the debug server, bypass TLS warnings or disable firewalls or CSRF. Without a suitable test origin, leave the phone check pending.

## Phase 1 foundation

The following records Phase 1 at `dcc5697`. Test counts and the home page have since changed.

Use the existing trusted Windows checkout and private local settings. Stop the optional CSS watcher before testing. Never display the environment files. The [README](../README.md#run-locally-on-windows) covers prerequisites.

### Automated checks

```powershell
Set-Location -LiteralPath 'C:\Users\Vanni\Desktop\Projects\flick_share'
npm.cmd ls --depth=0 --offline
npm.cmd --offline test
.\.venv\Scripts\python.exe -B manage.py check --database default
.\.venv\Scripts\python.exe -B manage.py findstatic css/app.css icons/flick.svg images/files.svg
.\.venv\Scripts\python.exe -B manage.py collectstatic --noinput --dry-run
.\.venv\Scripts\python.exe -B manage.py migrate --check --noinput
.\.venv\Scripts\python.exe -B manage.py makemigrations --check --dry-run --noinput
.\.venv\Scripts\python.exe -B manage.py shell --no-imports -c "from django.db import connection as db; c=db.cursor(); c.execute('SELECT current_database(), current_user, inet_server_addr()'); print(c.fetchone()); print(db.creation._get_test_db_name()); c.close()"
```

Expect two passing Node tests after the minified build, zero system issues, all three assets found under `static/` and a successful collection dry run. No files should be written to `staticfiles/`. Both migration checks should exit 0 with no model changes.

**Check test isolation before proceeding.** The last command should report `flick_share_db`, `flick_share_user`, a loopback address and a separate target `test_flick_share_db`. On this workstation Phase 1 confirmed that name was unused before Django created it. Reuse only the project's known test database. Stop if the name, server or ownership is in doubt. Reserve test credentials and permissions separately when provisioning a new environment. See the [local privilege finding](SECURITY_AND_PRIVACY.md#phase-1-database-privilege-review).

```powershell
.\.venv\Scripts\python.exe -B manage.py test --keepdb --verbosity 2
```

Django's [keepdb option](https://docs.djangoproject.com/en/stable/ref/django-admin/#cmdoption-test-keepdb) creates or reuses the test database and preserves it after the suite. It can apply migrations there. Expect six passing tests and `OK`. The PostgreSQL test checks the connected database name and installed session table. The five database-free checks cover the layout, static references, HTTP methods, CSRF and admin redirect.

### Human verification

1. Run `npm.cmd run build`. Start `.\.venv\Scripts\python.exe -B manage.py runserver 127.0.0.1:8000` with no separate frontend server. Open [the home page](http://127.0.0.1:8000/).
2. Expect a wordmark, “In development”, the three-line tagline, a coming-soon message and the illustration. There should be no active transfer controls. Confirm the CSS and both SVG requests succeed locally. Check narrow and wide layouts for horizontal scrolling.
3. Press Tab, then Enter. The skip link should appear and move focus to the main content. Open [admin](http://127.0.0.1:8000/admin/) and confirm the login redirect without entering credentials. Stop the server with Ctrl+C.
4. Optionally run `npm.cmd run watch` while editing a template and confirm changed utilities appear after refresh. Stop the watcher with Ctrl+C and rerun `npm.cmd run build` before final checks.
5. Record your environment, outcomes and discrepancies in [project progress](PROJECT_PROGRESS.md). Physical-device and production checks belong to later phases.

## Reproduce the Phase 0 checks

The following records the original baseline at onboarding. Use the Phase 1 section above for the current test suite and routes.

These commands assume the inspected Windows checkout, existing private configuration, virtual environment, local npm packages and running local PostgreSQL service. Do not copy the tracked environment example. Compare results with [the tracker](PROJECT_PROGRESS.md). Use PowerShell and check `$LASTEXITCODE` immediately after each native command if an exit code matters.

### Repository and tools

```powershell
Set-Location -LiteralPath 'C:\Users\Vanni\Desktop\Projects\flick_share'
git status --short --branch --untracked-files=all
git log -5 --format="%h %cs"
git for-each-ref --format="%(refname:short) %(objectname:short)" refs/heads refs/remotes
git remote
git check-ignore -v -- .env
git ls-files -- .env
git ls-files -- .env.example
git log --all --format="%h" -- .env
git diff --check
git diff --cached --check
.\.venv\Scripts\python.exe -B --version
.\.venv\Scripts\python.exe -B -m django --version
.\.venv\Scripts\python.exe -B -c "import psycopg, dotenv, importlib.metadata as m; print(psycopg.__version__, m.version('python-dotenv'))"
.\.venv\Scripts\python.exe -B -m pip check
node --version
npm.cmd --version
npm.cmd ls --depth=0 --offline
node -e "const l=require('./package-lock.json');console.log(l.lockfileVersion,l.packages['node_modules/tailwindcss'].version,l.packages['node_modules/@tailwindcss/cli'].version)"
.\node_modules\.bin\tailwindcss.cmd --help
'@import "tailwindcss" source(none); @source inline("flex");' | .\node_modules\.bin\tailwindcss.cmd -i - | Select-String -SimpleMatch 'display: flex'
```

At inspection, `main` and local `origin/main` had one commit, `14ae569`. `.env` matched line 9 of `.gitignore` with no index or history output. `.env.example` was tracked. The two npm manifests predated the documentation. Neither Git diff command checks untracked documents. Inspect those separately.

Expected versions are Python 3.14.6, Django 6.1.4, Psycopg 3.3.11, python-dotenv 1.2.5, Node v24.21.0 and npm 11.19.0. Expect no broken Python requirements, lock format 3, Tailwind and CLI 4.3.5, CLI help and one emitted `display: flex` rule. The sample uses standard input and output only.

### Credential review

Use a boolean comparison, keeping all sensitive values within Python. Do not print files, settings, raw remotes or historical diffs. Use this only in the existing trusted local development checkout.

```powershell
@'
from dotenv import dotenv_values
import os
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
from django.conf import settings
example = dotenv_values(".env.example")
local = dotenv_values(".env")
active = {"SECRET_KEY": settings.SECRET_KEY, "DB_PASSWORD": settings.DATABASES["default"]["PASSWORD"]}
for key, value in active.items():
    print(key, "nonempty example matches local", bool(example.get(key) and example[key] == local.get(key)))
    print(key, "nonempty example matches active", bool(example.get(key) and example[key] == value))
'@ | .\.venv\Scripts\python.exe -B -
```

The Phase 0 result is **True for both checks on both names**. That is a security failure. After authorized remediation expect false comparisons and independent evidence that old credentials are retired. A current-file comparison does not assess historical copies. See [recovery](SECURITY_AND_PRIVACY.md#phase-0-finding).

### Django, database and tests

```powershell
.\.venv\Scripts\python.exe -B manage.py check
.\.venv\Scripts\python.exe -B manage.py shell --no-imports -c "from django.db import connection; c=connection.cursor(); c.execute('SELECT 1, current_database(), current_user'); print(c.fetchone()); c.close()"
.\.venv\Scripts\python.exe -B manage.py showmigrations --list
.\.venv\Scripts\python.exe -B manage.py migrate --check --noinput
.\.venv\Scripts\python.exe -B manage.py makemigrations --check --dry-run --noinput
.\.venv\Scripts\python.exe -B manage.py check --deploy
```

| Check | Expected baseline |
| --- | --- |
| Local system and SQL | Zero issues. The read returns `(1, 'flick_share_db', 'flick_share_user')`. Stop if the target differs. |
| Migrations | 18 `[X]` entries. Admin 3, auth 12, contenttypes 2, sessions 1. No migrations in core, pairing or signaling. `migrate --check` exits 0 without applying anything. The model dry run reports no changes. Keep the flags. |
| Django tests | Zero tests discovered, default database setup skipped, exit 0. There was no application test coverage or isolated database exercise. |
| npm test | Fails with “no test specified”, exit 1, from the existing placeholder. |
| Deployment checks | Exit 1 locally. One console mailer error and five security warnings detailed in [Security and privacy](SECURITY_AND_PRIVACY.md#current-controls-and-gaps). |

### Human review

1. If port 8000 is free, run the command below. Open `http://127.0.0.1:8000/admin/` and expect a redirect to the admin login. Do not enter credentials. Stop the server with Ctrl+C. At onboarding there was no Flick Share page.
2. Inspect the README, agent rules and nine guides. Follow links, compare observed and proposed behavior and review the Phase 0 documentation scope. Recheck Git status. Do not stage the existing manifests as part of this review.
3. Privately verify incident scope and remediation status with the owner. Record human results and any failures separately from automated checks. Explicitly decide whether to authorize any further work.

```powershell
.\.venv\Scripts\python.exe -B manage.py runserver 127.0.0.1:8000 --noreload --nothreading
```

## Evidence required in future phases

- Before database tests, verify an isolated, disposable PostgreSQL test target distinct from development and production, test-only credentials or privileges, and no startup queries against live data. Prefer Django's [test database lifecycle](https://docs.djangoproject.com/en/stable/topics/testing/overview/). Stop on ambiguous reuse or deletion prompts. Never grant broad privileges or weaken authentication to obtain a test pass.
- Use Django tests for routes, rendering, model constraints, CSRF with enforcement enabled, role and lifecycle rules and redacted error handling. Use independent PostgreSQL transactions for concurrent claims, closing versus polling, duplicate delivery and cleanup races.
- Exercise modular JavaScript with deterministic clocks, synthetic metadata, controlled channel buffering, interrupted reads and mocked motion. Validate state transitions and resource release. A mock establishes logic only.
- Prioritize Android Chrome to Windows Chrome and Edge, then iPhone Safari to both, then other supported desktop combinations and reversed roles. Record date, OS, browser version, devices, permission state, HTTPS origin class, network and direct or relayed path. Use non-sensitive test files.
- For P1–P3 test QR and manual entry, replay, third participant, expiry, network failure, drop and keyboard picker. For P4–P6 test rejection with zero payload, acceptance, empty and multi-file batches, caps ±1 byte, slow receivers, cancellation, truncation, altered bytes and lost acknowledgement. Compare saved files independently using `Get-FileHash -Algorithm SHA256` where available. Check application HTTP traffic for absence of file payloads using sanitized evidence.
- For P7–P10 require physical motion trials, manual fallback, settings persistence, denied storage, history clearing, keyboard and screen reader review, zoom, contrast and reduced motion. See [requirements](PRODUCT_REQUIREMENTS.md) and [screen inventory](UI_UX_GUIDELINES.md).
- Measure latency, polling bounds, cleanup lag, connections, memory and integrity through failures. Capture safe pass/fail counts, expected versus actual outcomes and untested cases. Rerun relevant checks after changes and report unresolved failures. A release requires real-device and production evidence in the authorized phases.
