# Flick Share

**Select. Shake. Share.**

Flick Share aims to move files between two browsers without accounts, cables or permanent cloud storage. The first journey pairs a phone with a laptop, then lets the sender tap **Send** or deliberately shake the phone. The recipient chooses whether to accept.

**Phase 6 · Select. Shake. Share. · 31 December 2026.** On the same Wi-Fi or hotspot, open **Receive** and create an invitation. Enable visibility first if you want to appear in **Connect Device**. Use the device list, QR or six digits. Compare the label on both screens. Choose **Connect & receive automatically** only for a trusted sender. When the connection is ready, **Send files** appears. Choose **Browse files**, pick files, hold still, then gently shake once when prompted. Motion starts automatically on supported secure phones. Allow the browser permission if asked. You can also tap **Send**. After **Transfer verified**, choose **Browse files** for the next batch. Your selection starts empty and the devices stay connected. Keep hold of the phone. The destination verifies the files and requests downloads automatically. See the [Phase 6 report](docs/PHASE_6_REPORT.md), [phone test](docs/PHASE_6_REPORT.md#phone-and-laptop) and [measurements](docs/PERFORMANCE_BENCHMARKS.md).

> **Security checkpoint.** The working copy of `.env.example` contains blank placeholders. Historical versions contain exposed credentials. Keep raw Git patches private. The Django key and database password were rotated locally. PostgreSQL cluster privileges were removed. Use loopback by default. See the [security procedure](docs/SECURITY_AND_PRIVACY.md#phase-3-remediation).

## Run locally on Windows

Use PowerShell from the repository root. The existing checkout has Python 3.14.6 in `.venv`, Node 24.21.0, npm 11.19.0 and local PostgreSQL 18.6. The commands below assume the private settings and local service are in place.

```powershell
npm.cmd run build
.\.venv\Scripts\python.exe -B manage.py check
.\.venv\Scripts\python.exe -B manage.py runserver 127.0.0.1:8000
```

Open [Flick Share locally](http://127.0.0.1:8000/) and try the Send and Receive actions. Use Ctrl+C to stop Django. For live CSS rebuilding, run `npm.cmd run watch` in another terminal while editing templates. Django is the only web server.

### Setting up another checkout

1. Start from the complete working tree, including both npm manifests. Both manifests were tracked at the Phase 2 baseline, `dcc5697`.
2. In a fresh checkout use `py -3.14 -m venv .venv`, `.\.venv\Scripts\python.exe -m pip install -r requirements.txt` and `npm.cmd ci`. Skip these steps when dependencies are already installed.
3. Provision a local PostgreSQL database and scoped role. Supply a fresh `SECRET_KEY`, local-only `DEBUG` and `ALLOWED_HOSTS`, and `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST` and `DB_PORT` privately. The project uses `flick_share_db` and `flick_share_user` locally. Use `localhost,127.0.0.1` for loopback hosts and enable debug only for local development. Use only the sanitized blank template. Have an administrator provision the isolated test database separately without giving the application login cluster-wide database creation rights.
4. Confirm the database target before initialization. Inspect `manage.py showmigrations --list` using the virtual environment. On a newly provisioned development database only, review the migration plan and apply approved migrations before running the commands above. This checkout has 18 Django migrations plus `pairing.0001_initial` and `signaling.0001_initial`. See the [migration and verification steps](docs/TESTING_STRATEGY.md#phase-3-pairing).
5. Supply a dedicated random `PAIRING_SECRET_KEY` privately. The current checkout has an ignored `.env.pairing`. Only if absent and no key is provisioned, create one without printing it. Exclusive creation avoids overwriting an existing file.

```powershell
.\.venv\Scripts\python.exe -B -c "import secrets;open('.env.pairing','x',encoding='ascii').write('PAIRING_SECRET_KEY='+secrets.token_hex(32)+'\n')"
```

For local checks use two separate browser profiles on the same loopback address. This mode displays a local code only. A phone interprets localhost as its own address. Keep both visible. One profile creates an invitation and the other joins. [Physical trials](docs/TESTING_STRATEGY.md#trusted-lan-procedure) are ready on a trusted private network with debug off and firewall restrictions. Production deployment remains out of scope.

### Phone pairing on Windows

For a trusted home Wi-Fi trial use the [phone launcher](docs/TESTING_STRATEGY.md#windows-home-wi-fi-launcher). The laptop and phone must share that network. Only authorize it if all devices on that subnet are trusted. It prints separate Receive and Send URLs on port 8001. Changing networks requires a new address and invitation.

#### Pair with six digits

1. On the laptop, open the printed **Receive** address and select **Create invitation**. Keep the page open. Use **Regenerate** if the code is hidden after a reload.
2. On the phone, open the printed **Send** address and tap **Connect Device**. No camera or file selection is needed.
3. Enter the six digits under **Manual pairing code**, including any leading zero. Check the phone name and tap **Request pairing** within five minutes.
4. Compare the short label on the two screens. If it matches, choose **Connect & receive automatically** for a trusted sender or **Connect & review files** for individual approvals. Reject unexpected requests. Keep both pages visible and use **Disconnect** when finished.

An invitation can be claimed once. Never send codes or screenshots in a message. File transfer uses the local network. No internet service or relay is required by the home launcher. For the iPhone motion sensor, follow [trusted HTTPS setup](docs/HTTPS_DEVICE_TESTING.md). HTTP supports the button test with disposable samples.

If Wi-Fi drops, leave both pages open while they recheck the connection. If **Check connection** appears, tap it. When the phone asks you to retry, confirm the laptop still shows the same unexpired code before tapping **Request pairing** again. If the laptop already has a request, verify the device before accepting. An expired launcher needs a new test window.

#### Repeat transfers

Automatic receiving allows up to 10 files across batches within the receiver's 64 MB mobile or 512 MB desktop allowance. The smaller peer budget applies per transfer. Check Downloads or Files. Open **Missing a download?** to retry a blocked save. **Receive more** clears the browser copies and renews the allowance. A reload or reconnection ends automatic consent. In review mode use **Offer files → Accept files → shake or Send → Download**. Cancellation and interruption require a fresh offer. See the [manual-stop launcher and test steps](docs/PHASE_6_REPORT.md#phone-and-laptop).

#### Optional camera method

Physical iPhone photo decoding remains under investigation. Use manual pairing for current tests.

On the phone open **Send → Scan QR code**. Check the mode before opening the camera.

- **Photo mode** on home Wi-Fi HTTP — tap **Open camera for one photo**, center the entire QR, press the shutter and confirm the picture. On an iPhone tap **Use Photo**. The app starts reading when the photo returns to the page.
- **Live scan** on supported secure pages — tap **Start live scan**, allow access if asked and center the QR. Detection is automatic.
- **Not now** opens manual code entry. **Choose QR image** reads a saved photo. Either way, the scanner preserves your existing file list.

Images are decoded locally. Tap **Request pairing** and accept on the laptop.

## Explore the interface

| Page | What to try |
| --- | --- |
| [Home](http://127.0.0.1:8000/) | Open Send or Receive, read about the planned workflow and follow Help. |
| [Send](http://127.0.0.1:8000/send/) | Choose or drop multiple files, check names, types and decimal sizes, remove or clear. Connect Device opens manual pairing. A QR link opens Send for confirmation. |
| [Receive](http://127.0.0.1:8000/receive/) | Create a private QR and code, check the sender, approve or reject and disconnect. |
| [History](http://127.0.0.1:8000/history/) | Review the empty state. No entries are saved. |
| [Settings](http://127.0.0.1:8000/settings/) | Choose a theme, practice or disable motion, adjust sensitivity, direction, animation, sound and vibration. |
| [Help](http://127.0.0.1:8000/help/) | Open instructions, troubleshooting and privacy details. |
| [Design preview](http://127.0.0.1:8000/preview/) | Browse 16 labeled examples, including motion, offers, transfer results and failures. No example represents real activity. |

On narrow screens the bottom bar keeps Send and Receive visible. **More** opens Settings and Help. The header appearance button works on every page. Leaving Send clears the selection. The theme preference uses local storage. A short-lived HttpOnly cookie restores pairing. A waiting receiver can regenerate after reload.

## What is here

| Path | Current role |
| --- | --- |
| `manage.py`, `config/` | Django configuration, project URLs, WSGI and ASGI. Existing Django admin remains at `/admin/`. |
| `core/urls.py`, `core/views.py` | Read-only Django routes for the six main pages and the preview. No database queries on these pages. |
| `templates/` | Shared page layout, accessible navigation, components, design previews and error templates. |
| `assets/css/input.css`, `static/` | Tailwind v4 scans templates and JavaScript and builds `static/css/app.css`. Local SVGs and vanilla JavaScript are source assets. Generated CSS and collected `staticfiles/` are ignored by Git. |
| `package.json`, `package-lock.json` | Existing Tailwind CSS and CLI locked at 4.3.5. The build and watch scripts also prepare the pinned jsQR 1.4.0 decoder, @noble/hashes 2.0.1 SHA-256 modules and licenses for local browser use. |
| `requirements.txt` | Eight pinned packages with Segno 1.6.6 for local QR images, including Django 6.1.4, Psycopg 3.3.11 and python-dotenv 1.2.5. |
| `core/tests.py`, `core/test_ui.py`, `tests/*.test.cjs` | Django and PostgreSQL checks, CSS build tests and browser logic tests using Node. |
| `pairing/`, `signaling/` | Participant authorization, invitations, ordered temporary signaling, cleanup and tests. |

The [Phase 0 inspection](docs/PROJECT_PROGRESS.md#automated-and-inspection-evidence) records the original scaffold at `14ae569`. The three project apps had empty migration packages and no implemented views or tests. Only admin was routed. Shared templates, static assets and the CSS pipeline arrived in Phase 1.

## Verify Phase 6

Stop the watcher before running the build tests. Confirm Django's separate test database is reserved for this project before reusing it. The [verification guide](docs/TESTING_STRATEGY.md#phase-3-pairing) includes database checks and expected results.

```powershell
npm.cmd test
.\.venv\Scripts\python.exe -B manage.py test --keepdb --verbosity 2
```

Expect 83 Node and 60 Django tests. The [Windows checks](docs/PHASE_6_REPORT.md#windows-verification) include four offline security tests, one TLS test, the network guard and [browser runs](docs/PERFORMANCE_BENCHMARKS.md).

## Project guide

| For | Read |
| --- | --- |
| Scope and user journeys | [Product requirements](docs/PRODUCT_REQUIREMENTS.md) and [UI/UX guidelines](docs/UI_UX_GUIDELINES.md) |
| Design and tradeoffs | [System architecture](docs/SYSTEM_ARCHITECTURE.md), [database design](docs/DATABASE_DESIGN.md) and [technical risks](docs/TECHNICAL_RISKS.md) |
| Safeguards | [Security and privacy](docs/SECURITY_AND_PRIVACY.md) and [testing strategy](docs/TESTING_STRATEGY.md) |
| Delivery | [Engineering rules](AGENTS.md), [roadmap](docs/DEVELOPMENT_ROADMAP.md) and [project progress](docs/PROJECT_PROGRESS.md) |

Phase 6 awaits physical testing and developer visual approval. Phase 7 needs separate authorization.
