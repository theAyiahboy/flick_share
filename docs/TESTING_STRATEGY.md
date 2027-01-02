# Testing strategy

## Phase 6 throw and automatic receipt

Follow [Windows verification](PHASE_6_REPORT.md#windows-verification) and [device steps](PHASE_6_REPORT.md#phone-and-laptop). Use separate test profiles. Test discoverable and private invitations, cross-origin denial, matching labels, one-time grants, receiver review, hidden tabs, interruption, receipt without clicks, blocked download recovery and corrupt data. Use [trusted HTTPS](HTTPS_DEVICE_TESTING.md) for sensors. Run PostgreSQL suites and browser benchmarks serially. Review mode uses a separate offer, receiver decision and sender launch.

## Phase 5 transfer

[Phase 5 checks](PHASE_5_REPORT.md#windows-verification) are the historical baseline. The [current harness](PERFORMANCE_BENCHMARKS.md) also measures synchronized motion. Keep unit, simulated sensor, real browser and physical observations separate.

## Phase 4 communication

Follow the [Windows commands and physical walkthrough](PHASE_4_REPORT.md#windows-verification). The [signaling contract](SIGNALING_API.md), [transport lifecycle](WEBRTC_ARCHITECTURE.md) and [protocol](COMMUNICATION_PROTOCOL.md) define the success conditions. Keep production, local PostgreSQL tests, browser simulation, real desktop communication and physical-device evidence separate. The following Phase 3 sections retain the security and network setup details.

## Phase 3 pairing

Use the [local setup](../README.md#setting-up-another-checkout) and a dedicated local PostgreSQL test database. Stop any servers pointed at that test database before running Django tests. Confirm identity as in [Phase 1](#phase-1-foundation). This checkout derives `test_flick_share_db` from the normal development database. Do not set `DB_NAME` to the test database when running `manage.py test`. Django transaction tests flush the reserved test tables. `--keepdb` preserves the database itself.

### Remediation checks

After a password or role change, close old processes and open a fresh PowerShell window in the project root. Check the [administrative procedure](SECURITY_AND_PRIVACY.md#administrator-steps-on-windows) first. The helper verifies login on the development database without writing application records. Confirm that `test_flick_share_db` exists and is dedicated to tests. Only this test database may have its tables reset.

```powershell
$python = '.\.venv\Scripts\python.exe'
git check-ignore -v -- .env .env.pairing
git ls-files -- .env .env.pairing
& $python -B manage.py check
& $python -B manage.py migrate --check
& $python -B manage.py makemigrations --check --dry-run
& $python -B manage.py test --keepdb --noinput
npm.cmd test
& $python -B -m unittest discover -s tests -p test_remediation.py
& $python -B manage.py check --deploy
```

Expect both ignore rules, no private paths in the index, no pending changes, 38 Django tests and 20 frontend tests. Four offline tests additionally cover the blank example, password synchronization, refusal of elevated or passwordless connections and a concurrent file edit. Review the six [production diagnostics](SECURITY_AND_PRIVACY.md#local-and-production-diagnostics) separately.

To independently verify privileges at the psql prompt on each project database, run the following read-only queries as the application login. Check the login flag is true and all five cluster attributes are false. Verify database ownership, public schema usage and creation rights and zero unowned application tables or sequences. Validate the fresh connection uses password authentication and the effective values differ from the historical example without printing values or trying historical passwords.

```sql
SELECT rolcanlogin, rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls
FROM pg_roles WHERE rolname = current_user;
SELECT datdba = current_user::regrole AS owns_database,
       has_schema_privilege(current_user, 'public', 'USAGE') AS schema_usage,
       has_schema_privilege(current_user, 'public', 'CREATE') AS schema_create
FROM pg_database WHERE datname = current_database();
SELECT count(*) AS unowned_objects FROM pg_class
WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'S')
  AND relowner <> current_user::regrole;
```

**Verified 29 December 2026.** Both local databases reported the expected identities, restricted login and required ownership and permissions. A Django schema editor probe created and altered an empty table inside an isolated test database transaction and rolled back cleanly. Both migration checks and all 54 original tests passed again after the role change. All four offline tests passed. With the proposed private-host settings and debug disabled, a Django in-process simulation served both pages, CSS, JS and SVG assets, returned the expected missing-page response and denied a tokenless POST. This simulation did not bind a network port or verify a phone.

### Windows commands

```powershell
Set-Location -LiteralPath 'C:\Users\Vanni\Desktop\Projects\flick_share'
$python = '.\.venv\Scripts\python.exe'
& $python -B -m pip check
npm.cmd run build
& $python -B manage.py check
& $python -B manage.py makemigrations --check --dry-run
& $python -B manage.py showmigrations pairing
& $python -B manage.py migrate pairing --plan
& $python -B manage.py sqlmigrate pairing 0001
```

Review the target and plan first. For the authorized additive migration only, run the following. On the verified checkout it is already applied. Stop on unexpected operations.

```powershell
& $python -B manage.py migrate pairing 0001 --noinput
& $python -B manage.py migrate --check
npm.cmd test
& $python -B manage.py test --keepdb --noinput
& $python -B manage.py cleanup_pairings --dry-run --batch-size 100
& $python -B manage.py runserver 127.0.0.1:8000 --noreload
```

Use Ctrl+C to stop the server. `& $python -B manage.py check --deploy` still reports local settings failures. Never use these settings for deployment. The cleanup dry run is read-only. When retention and deletion are explicitly approved, `& $python -B manage.py cleanup_pairings --batch-size 100` applies one batch. Check counts before repeating. No live deletion was run for Phase 3. See [retention](PAIRING_API.md#limits-and-recovery).

### Loopback and physical walkthrough

Start with two separate, visible browser profiles on the laptop at `http://127.0.0.1:8000/`. Normal tabs in the same profile share cookies. Use synthetic device labels and harmless sample files. Routes include `/`, `/receive/`, `/send/`, `/settings/`, `/history/`, `/help/`, `/preview/`, `/admin/` and the [pairing API](PAIRING_API.md). The preview contains no real sessions. Never scan a loopback address from the phone expecting to reach the laptop.

1. **QR** — After the LAN gate below, create a fresh invitation on Receive. Open Send on the phone at the same address and port. Tap Scan QR code. Verify the consent screen appears before any camera opens. Choose Not now and confirm manual entry is focused. Retry. In Photo mode press Open camera for one photo, center the entire code, press the shutter and confirm the picture with Use Photo on iPhone. Test image selection separately. On a supported secure page test Start live scan, permission denial and cancellation. Check the camera indicator disappears, a different site’s QR is rejected, the file list stays intact and no join occurs before Request pairing. Also test the native camera link with a new invitation. Verify the origin, open Send, check that the fragment disappears and confirm no join request reaches the laptop before tapping Request pairing. Confirm the five-minute countdown.
2. **Manual** — Create another invitation after disconnecting. Use Copy code in a secure context or select the digits manually if clipboard access is denied. On the phone open Send at the same origin. Choose Connect Device. Confirm the six-digit input receives focus, the camera stays closed and no file selection is needed. Enter all six digits including leading zeros, edit the phone name and request pairing.
3. **Approval** — Confirm the phone shows waiting, the laptop shows its self-reported name and type, and the QR and code disappear. Check the actual device in person. Accept on the laptop. Check both names, both types and paired status. Follow the Phase 4 instructions to verify peer readiness and real test messages. A separate offer and consent are required for files.
4. **Rejection** — Repeat with a fresh invitation and choose Reject. Confirm rejection on both sides. Retry the old code. It must fail. No request should be silently approved.
5. **Invalid code** — Submit an incomplete entry and confirm browser validation. On an isolated instance with one invitation, change one digit. Confirm the generic unavailable response and no participant. Avoid exhausting the shared budget.
6. **Expiry** — Leave an invitation unused for five minutes and then try the code and original link. Verify the expired state on Receive and generic refusal on Send. Repeat with a pending join left unapproved. A previously approved pair with both pages visible must survive its original invitation deadline.
7. **Third device** — Retain a code privately, request from the intended browser and try the same invitation from a third independent profile while pending and again after acceptance. Neither attempt should reveal the peer or change the pair.
8. **Disconnect** — Test ending from each side in successive sessions. Check both show closure within a polling interval plus network delay. Confirm no further polls. Keep one page hidden longer than five minutes in another session and verify expiry when it returns.
9. **Regenerate** — While waiting choose Regenerate. Confirm the previous link and digits fail and the new invitation works. After expiry or rejection choose Create invitation. Expect a new session.
10. **Refresh** — Reload a waiting receiver. The original secrets stay hidden. Regenerate to display new ones. Reload pending and paired pages in the same profile. Their membership should resume. An unused scanned fragment is lost on reload. Rescan or enter the code.
11. **Selection** — Select multiple sample files before joining manually. Confirm names, sizes and removal still work through request, approval, rejection and disconnect. Reload clears the list. Scanning into another tab cannot import that list. Inspect only request methods and paths, without saving bodies or credentials. Expect no uploads.
12. **Themes and access** — Switch Light, Dark and System. Check QR contrast, narrow screens, keyboard focus, Escape, visible errors, live announcements and reduced motion. Verify status changes without animations. Check clipboard denial and temporary offline recovery. Record measured results per browser and device without screenshots of live invitations.

### Trusted LAN procedure

**Local security [remediation verified](SECURITY_AND_PRIVACY.md#phase-3-remediation).** Use synthetic data on a trusted private network only. Avoid public, guest or untrusted networks, tunnels and port forwarding. The network test result is recorded in the [tracker](PROJECT_PROGRESS.md).

#### Windows home Wi-Fi launcher

Choose one mode. The default is timed. To keep testing until explicitly stopped, use ordinary PowerShell on the trusted home network only, with the laptop's current Wi-Fi IPv4 address. Other devices on that subnet can reach the development site for the entire session. Do not mix `-Minutes` and `-UntilStopped`. Keep the laptop awake. Individual pairing and consent deadlines still apply.

```powershell
$addresses = @(Get-NetIPAddress -InterfaceAlias 'Wi-Fi' -AddressFamily IPv4 -AddressState Preferred)
if ($addresses.Count -ne 1) { throw 'Check the active Wi-Fi interface and select a single trusted IPv4 address.' }
$ip = $addresses[0].IPAddress
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\Start-PhonePairing.ps1 -Address $ip -AllowHomeWifi -UntilStopped -WhatIf
if ($LASTEXITCODE) { throw 'Check the Wi-Fi address and network profile.' }
# Continue only after verifying the proposed home subnet.
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\Start-PhonePairing.ps1 -Address $ip -AllowHomeWifi -UntilStopped
```

From the same Windows sign-in and project folder in another PowerShell window, stop the launcher before leaving Wi-Fi. The local stop signal does not create a network endpoint. Give the guard time to close the port and restore the original profile. If Wi-Fi is lost the rule pauses. A sustained profile change stops the guard. After a crash or forced reboot, check for a stale rule before restarting.

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\Start-PhonePairing.ps1 -Stop
```

#### If the phone cannot open the page

The manual-stop setting removes the timer. It does not follow the laptop to a different network. After a move or address change, check the laptop's current Wi-Fi address and the listener in PowerShell.

```powershell
Get-NetIPAddress -InterfaceAlias 'Wi-Fi' -AddressFamily IPv4 -AddressState Preferred | Select-Object IPAddress
Get-NetTCPConnection -LocalPort 8001 -State Listen -ErrorAction SilentlyContinue | Select-Object LocalAddress
```

If the listener is missing, verify that the new Wi-Fi is trusted before starting the launcher again. If the addresses differ, stop the old trial first. Use the new printed Send and Receive links, including the scheme and port. Discard the old invitation and QR. On HTTPS the certificate must match the current address. Keep Windows Firewall enabled.

#### Timed alternative and shared safeguards

Use only when you trust **all devices on the home subnet** and approve a temporary Windows Private network profile. Keep the phone and laptop on the same home Wi-Fi and turn off the phone hotspot. A loopback QR sends a phone to itself. The normal local Receive page now shows a local code for same-computer testing and hides the loopback QR. Leave the ordinary local server running if desired.

1. In a normal, non-administrator PowerShell window in the project root, run `Get-NetIPConfiguration`. Choose the laptop's current Wi-Fi IPv4 address. Substitute that address below. Run the script through a separate `powershell.exe -File` process as shown so the network guard can detect when the launcher exits.

```powershell
$ip = '192.168.1.42'
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\Start-PhonePairing.ps1 -Address $ip -AllowHomeWifi -WhatIf
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\Start-PhonePairing.ps1 -Address $ip -AllowHomeWifi
```

2. Verify the proposed subnet and approve the Windows prompt only for this network. The script accepts private IPv4 subnets from /24 through /30. It scopes a temporary inbound Private-profile rule to the selected interface and laptop address, the virtual environment's Python executable, TCP 8001 and that subnet. Changing a Public profile to Private can activate other existing Private rules. Windows Firewall stays enabled. If this is unsuitable, use the single-phone alternative below.
3. Keep the terminal open. Use the printed **Laptop** URL on the laptop and try the printed **Phone** URL in the phone browser first. Include `http://` and `:8001`. Reopen Receive at that Wi-Fi address, create a new invitation and scan. The QR uses the same Wi-Fi host and port. Manual entry is available at the displayed Send address. The launcher disables debug, accepts one host and omits Django admin. Its static file option is for development only.
4. If Send fails to load, check the phone's Wi-Fi address belongs to the allowed subnet. Avoid guest or client-isolated networks. Switching to a hotspot changes the route and often the laptop address. End the previous trial, check the new network and start again with a fresh invitation. Do not reuse a stale QR. A browser enforcing HTTPS-only mode cannot load a plain HTTP trial without allowing local HTTP for that site.
5. Press Ctrl+C to stop early. The launcher runs up to 30 minutes by default. Use `-Minutes 5` for a shorter test. The separate guard watches the launcher and is designed to remove only its own rule and restore the original category on the same connected profile. Stop **before** disconnecting Wi-Fi. If Windows restarts, the connection changes or the guard is interrupted, verify the original network category with `Get-NetConnectionProfile` and check for leftover rules named **Flick Share - temporary home pairing** in Windows Defender Firewall with Advanced Security. Remove only this trial's stale rule and restore the original profile if needed. Never disable Windows Firewall.

#### Recovery after a Wi-Fi interruption

**Physical result on 30 December 2026.** The developer confirmed **Devices paired** on the iPhone and laptop after manually entering six digits in Safari and approving the request on Windows. The successful attempt used the home subnet and port 8001. This confirms pairing and approval. The earlier QR photo attempt failed and is deferred.

- Run `powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\tests\Test-PhonePairing.ps1` to exercise the launcher's network decisions offline. The test leaves adapters, firewall rules and the database untouched.
- A temporary loss of the profile or laptop address pauses the trial rule. Return to the same Private profile, interface, address and subnet before the original deadline. A profile mismatch disables the trial rule immediately on detection and ends the trial if still present after 15 seconds. At cleanup the rule is removed first. The guard retries restoration on the same network for up to 60 attempts. Verify the original category even if the laptop was offline at expiry.
- For a browser simulation use two isolated browser profiles on a loopback test server connected only to the reserved test database. Fail the first join request locally before it reaches Django. Verify a status check follows, the entered digits remain and no second join is sent automatically. When prompted, request pairing again, accept on the laptop and confirm both screens say Devices paired. Disconnect from the sender. Never log request bodies or credentials.
- An ad hoc 30 December Chrome check used a 375-pixel sender and a separate receiver profile. The first test server stalled while loading the second page. Switching the isolated harness to threaded request handling allowed the full test above to pass with zero script exceptions. This is separate from physical iPhone evidence.

#### Single-phone alternative


1. Check [Get-NetIPConfiguration](https://learn.microsoft.com/en-us/powershell/module/nettcpip/get-netipconfiguration) and `Get-NetConnectionProfile` on the laptop. Choose the active, trusted Private Wi-Fi adapter and its RFC 1918 IPv4 address. Ignore loopback, VPN and virtual adapters. Put the phone on the same private Wi-Fi. Verify client isolation is compatible.
2. In a fresh PowerShell window in the project folder, substitute the actual IP for the example. Keep the environment overrides local to that shell. Bind only that interface. Disable debug tracebacks for the trial. Django’s [development static files flag](https://docs.djangoproject.com/en/6.1/ref/contrib/staticfiles/#cmdoption-runserver-insecure) lets the local test server serve the CSS, JS and images with debug off. This flag is for local development only. It does not disable CSRF or Windows Firewall. Never put secrets in static directories.

```powershell
Get-NetIPConfiguration
Get-NetConnectionProfile
$ip = '192.168.1.42'
$env:ALLOWED_HOSTS = "localhost,127.0.0.1,$ip"
$env:PAIRING_LAN_HOST = $ip
$env:DEBUG = 'False'
.\.venv\Scripts\python.exe -B manage.py runserver "${ip}:8000" --noreload --insecure
```

3. Keep [Windows Firewall](https://learn.microsoft.com/en-us/windows/security/operating-system-security/network-security/windows-firewall/rules) enabled. If required and separately authorized, scope a temporary inbound allow rule to the Private profile, the specific local address, Python executable, TCP port 8000 and the phone’s current source IP. Decline broad public access. Never set wildcard hosts or disable CSRF.
4. On the laptop visit `http://192.168.1.42:8000/receive/` using the real IP. Both devices must use that origin. The QR uses this host and port. On the phone open `http://192.168.1.42:8000/send/` for manual entry. Use the walkthrough above. Avoid admin access. HTTP lacks transport confidentiality. Browser clipboard, camera and motion APIs can require secure contexts. Native camera scanning may work separately. Phase 6 motion trials require an appropriate secure context and permissions.
5. Disconnect both devices. Stop Django with Ctrl+C, close that PowerShell window to discard the environment overrides and remove any temporary firewall exception. Return to loopback.

### In-app scanner evidence

Use `npm.cmd ci` on a fresh checkout and `npm.cmd run build` to copy jsQR and its license into generated static assets before testing. The Node suite checks exact origin, port, path and invitation format.

On 29 December 2026 headless Chrome opened Send at the laptop’s Wi-Fi address with a 360 CSS-pixel viewport. The capture input accepted a synthetic PNG and a rotated, slightly blurred 3024 × 4032 JPEG generated from a sample QR. The scanner rejected a different origin, retained a selected file and made zero join requests before consent. On loopback a simulated browser camera delivered a generated QR through a canvas video stream. Its tracks stopped after successful decode and dialog close. These checks exclude real phone optics and the operating system's camera picker.

After the iPhone report, repeated both modes in headless Chrome on the home HTTP page and loopback. Verified consent, decline to manual entry, retry, live permission denial, camera shutdown and zero unintended POSTs. A 144-pixel-wide synthetic QR rotated within a 3024 × 4032 JPEG was missed in the full view and recovered in the higher detail center view. The original file selection survived. Node checks cover portrait and landscape crops, bounds and small frames. The simulated stream does not exercise Safari’s camera hardware.

### Phase 3 evidence

- On 29 December 2026 the original 14 Django and 10 Node tests passed unchanged. The final suites passed 37 Django and 17 Node tests. The added tests cover lifecycle, authorization, CSRF, cookie scope, QR generation, constraints, rates, cleanup, read-only admin, active deadlines and three PostgreSQL thread races. Node covers code validation, fragment removal, clipboard behavior, timer math, polling, retry bounds and cancellation. A simulated private source and host verified the opt-in QR origin without enabling a listener.
- An ad hoc loopback test used temporary profiles in headless Chrome and Edge 159 via the DevTools protocol, a temporary Django server and `test_flick_share_db`. Widths included 320, 360 and 1180 CSS pixels. It checked waiting reload and regeneration, file selection, light and dark rendering, escaped device labels, reduced motion, countdown, manual acceptance, sender disconnect and QR rejection. Copy used a clipboard stub to avoid writing secrets to the system clipboard. A temporary, test-only `jsqr@1.4.0` installation decoded the generated PNG pixels offline independently of Segno. No project JS dependency was added. Both successful runs reported zero console or network errors. No live QR, codes, cookies or file contents were recorded in the report.
- The first backend run caught missing page CSRF setup and a redundant transaction on status. During integration an incomplete template tag and missing JS asset also failed page tests. The first browser script selected the wrong dialog. After browser checks, eight backend tests failed because they assumed empty tables in the reused test database. Scoped the assertions and fixture updates to their own sessions and budgets. Verified the fix with unrelated waiting, overdue and closed test sessions present, then reran the full suite. All passed. Initial sandbox package downloads needed approved retries. Native phone scan, real clipboard permission, screen-reader behavior, real LAN latency and hosted loads are unverified.
- Median in-process timings in milliseconds for a CSRF-enforcing Django test client on local PostgreSQL 18.6 with a warm connection, SQL capture and an outer rollback transaction follow. Each iteration made fresh clients. QR creation included PNG generation. QR join used the encoded token and excluded physical scanning. Counts include SQL reads and writes and exclude transaction control.

| Operation | Samples | Median ms | SQL statements |
| --- | ---: | ---: | ---: |
| Create | 10 | 17.01 | 6–8 |
| Manual join | 5 | 8.94 | 7–9 |
| QR join | 5 | 8.14 | 7 |
| Accept | 10 | 5.80 | 4 |
| Status without heartbeat | 10 | 3.59 | 2 |

Approval click to paired UI on the other browser was 356 and 361 ms in two runs. Poll alignment affects this delay. Observed same-state intervals included 2.168 seconds waiting and 8.081–8.112 seconds paired. The scheduler waits after responses, so processing adds time. These results measure local pairing only. Preserve the [dedicated transfer benchmarks](DEVELOPMENT_ROADMAP.md) for later phases.

The remaining sections are historical checks or future plans. Use Phase 3 instructions above for the current checkout.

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
4. In Settings test the theme and sharing controls with persistence allowed and denied. Theme uses `flick-share.theme`. Sharing uses `flick.sharing.v1`. Verify reset, memory-only fallback, disabled history and no stored samples or automatic pairing permission.
5. Ensure Receive has no usable code and History has no sample record. Use Preview's menu, arrows and browser Back for all 16 examples. Confirm the sample label stays clear, progress is static and operational controls are disabled. Help should explain available and planned behavior separately.

### Responsive and visual evidence

The Phase 2 run used temporary headless Chrome and Edge profiles against a loopback Django server. At 320×640, 375×812, 390×844, 430×932, 768×1024, 1024×768, 1280×900, 1440×900, 1920×1080 and landscape 844×390, each page was checked in both themes. Repeat with DevTools and watch for horizontal scrolling, clipped controls, overlap, missing images, unusable navigation and focus hidden under the bottom bar. Inspect the temporary status messages and the narrowest preview states.

The browser runs used the browser debugging protocol to check actual dimensions, controls, local requests, console messages, images, accessible names, reduced-motion styling, focus movement and theme behavior. The tests intercepted the native chooser and supplied temporary text files, then used a synthetic drop with long and HTML-like names. The desktop file manager and physical touch picker still need human review. Initial automation omitted the Enter character and lost a Unicode separator in the Windows shell. Corrected input and string encoding passed on both browsers. No application security control was relaxed.

Local Chrome evidence lives in the ignored `artifacts/phase2/` directory. Files are `home-light.png`, `home-dark.png`, `mobile-home.png`, `mobile-send.png`, `receive.png`, `settings.png`, `settings-dark.png` and `history.png`. Mobile captures are emulated viewports.

### Physical phone layout check

Keep debug servers on loopback. For Phase 3 follow the [trusted LAN procedure](#trusted-lan-procedure) with debug off. On a separately approved, access-controlled HTTPS test origin on a trusted private network, join the same network, open that origin on Android Chrome and iPhone Safari and repeat the walkthrough above. Check both orientations, safe areas, keyboard visibility, the OS picker, long lists, scrolling and device theme changes. Test only non-sensitive files. Do not widen host allowlists, expose the debug server, bypass TLS warnings or disable firewalls or CSRF. Without a suitable test origin, leave the phone check pending.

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
