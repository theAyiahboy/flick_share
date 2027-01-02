# Phase 6 — Select. Shake. Share.

**30–31 December 2026 · PHASE 6 COMPLETE — READY FOR HUMAN VERIFICATION**

## What now works

On one Wi-Fi network or a hotspot that permits local communication, the sender can find an opted-in receiver on this Flick Share server, scan its QR or enter six digits. Compare the short label in person. Choosing **Connect & receive automatically** once authorizes a specific sender on this channel. The normal connected screen focuses on the files, peer, primary actions, progress and Disconnect. Technical readings and test buttons are hidden.

A local selection forms a card or bundle. Practice cannot transmit. With automatic permission, one gentle shake or a tap on Send sends the offer, obtains a matching READY, coordinates a launch and starts the existing binary transfer without another receiver tap. At verified completion the receiver requests a browser download for each file. Further selections work within the remaining grant. A user who wants control over every offer can choose **Connect & review files** at pairing.

This follows the developer's revised direction during Phase 6. The permission moved to pairing for automatic mode. An unknown nearby device cannot send files just because it is visible. The budget is 10 files total and one receiver memory allowance, normally 64 MB on phones or 512 MB on desktop. Per transfer the smaller peer limit applies. Only **Receive more** renews a used allowance on the same channel. Disconnect to stop. Reconnection or a reload defaults to review. Downloads use the browser's normal handling. A browser can prompt or block a save, particularly for several files. There is no claim of a completed disk write from a download attribute. See [MDN on download requests](https://developer.mozilla.org/en-US/docs/Web/API/HTMLAnchorElement/download). Recovery copies stay available on the open page under **Missing a download?**.

## Phase 5 gate and implementation

Before starting, the existing 54 Django, 59 Node and four offline security tests passed. The isolated browser rerun checked 1 and 10 MB downloads, a bundle including zero bytes, rejection, cancellation, corruption and channel interruption. The developer had already verified an iPhone Safari → Windows image on both devices and downloaded it. Phase 5's wider mobile matrix and performance goals remain open. See [historical evidence](PHASE_5_REPORT.md).

- [Motion architecture](MOTION_GESTURE_ARCHITECTURE.md) covers secure context, permission, normalization, rotation, gravity filtering, stabilization, impulse and braking, confidence, calibration, sensitivity, cooldown, practice and stop conditions. A short controlled wrist flick is the intended gesture. Never let go of the phone.
- [Animation physics](ANIMATION_PHYSICS.md) describes the file types, anticipation, accelerating arc, spin and perspective, direction overrides, damped landing, impact, reduced motion, sound and vibration. The browser draws one SVG card or stack. No animation package was added.
- [Coordination](ANIMATION_SYNCHRONIZATION.md) and the [wire contract](FILE_TRANSFER_PROTOCOL.md) bind each launch to an authorized transfer. The receiver independently validates and acknowledges it. Motion and manual launch share one guard and queue. Rendering never gates transfer or proves success. Preserve real counters, SHA-256 reconstruction, final acknowledgement and cancellation.
- [Nearby devices](PAIRING_API.md#nearby-devices) lists only visible invitations on the same local process. It does not enumerate network hosts. An HTTP setup page remains vulnerable to tampering. No STUN or relay is used in home mode. Wi-Fi data is required for local HTTP, status, signaling and direct WebRTC traffic. Internet access is unnecessary for that path. The app cannot control unrelated device or carrier traffic.

## Evidence and limitations

| Category | Evidence |
| --- | --- |
| Automated | 60 Django on isolated PostgreSQL, 83 Node, 4 offline remediation, 1 disposable TLS test. **148 passed**, 117 existing plus 31 added. PowerShell guard checks also passed. Tailwind 4.3.5 built. Django reported no issues, no model changes or unapplied migrations. |
| Simulated | Synthetic acceleration, missing readings, rotation, denial, cooldown, repeated triggers, local preferences, late and missing cues, consent races and gesture initiation. The first browser version required practice. The revised automatic path verified two successive selections and two simulated single shakes after one platform grant. The receiver downloaded both. A denial test used manual Send. |
| Real browsers | Chrome 159 and Edge 159, new isolated local profiles. Reviewed and automatic transfers used the direct data channels. Independent file length, bytes and SHA-256 checks, manual and static paths, automatic bundle receipt, reuse, corruption and interruption. The test profiles permit downloads. No out-of-origin HTTP or file body observed in the inspected traffic. |
| Physical devices | The iPhone image success belongs to Phase 5. Phase 6 iPhone Safari reported a verification failure when opening Send or connecting. The developer then confirmed pairing and automatic download on the versioned page with the original button. The new selection-only shake path still needs a trusted HTTPS iPhone run. Real sensor behavior, hotspot operation, automatic saving on phones, physical QR decoding and Android are unverified. |
| Visual acceptance | Browser geometry checks show an offscreen exit, matching opposite entry and centered landing. The simulated trajectory accelerates, preserves spin and eases to rest. Human judgment of continuity, weight, bounce, direction, grip comfort and realism remains open. |

The [benchmark table](PERFORMANCE_BENCHMARKS.md#phase-6-comparison) separates the reviewed and automatic paths. Chrome review at 500 MB measured 8.654 MB/s animated, 7.520 static and 9.321 on Phase 5. Automatic 100 MB measured 8.124 MB/s. Small synthetic trials met the provisional first-frame and start targets. Results vary with load. A loaded Edge repeat showed intervals up to 133 ms. Smooth 60 fps on every device is unproven. No exact cross-device time alignment was measured.

### Failures investigated

- The initial shake follow-up removed the home page's development label. A layout test caught this. Restored the label and repeated all 59 Django tests successfully.
- The iPhone reported the earlier verification message twice. The live server accepted a fresh same-origin request and rejected a missing token or a null origin. Both cases can yield the original message. No physical phone headers were captured. The fix sends only the same-origin root as referrer, renews a stale masked token once on the specific pre-view rejection, prevents caching pairing HTML and versions the entire LAN asset directory. [Recovery details](PAIRING_API.md#safe-page-verification-recovery). No CSRF or firewall exception was broadened.
- A repeat-selection browser run found that clearing the picker could also clear its live FileList. Snapshot it before clearing. Reruns exercised the next picker selection without manually clearing the old one.
- An integrity check initially compared every temporary directory entry. Counts could shrink while a browser removed temporary files. A subsequent attempt looking at all binary names also flagged unrelated entries despite an unchanged save counter. The current check counts actual download requests and recovery buttons and inspects the deliberately damaged fixture and same-size binary copies. A corrupt file cannot request a save.
- In an interruption run both peers detected the deliberate channel closure but the harness also saw a cancelled fetch (`ERR_ABORTED`). Kept the strict network assertion and added an anonymous pairing/signaling category for diagnosis. The unchanged review suite subsequently passed with zero unexpected requests, including 10 MB at 8.409 MB/s.
- Busy frames exposed a possible skipped first pose. Anchor the first entry at its actual edge and keep subsequent motion on the original clock. Geometry checks now distinguish the three boundaries. Timing remains sensitive to tab suspension and load.
- Early test setup needed access to Git for Windows OpenSSL. The initial mismatch test certificate used a matching common name. A corrected disposable fixture verifies actual mismatch rejection. No CA was installed. A provisional classifier boundary test was also corrected during development.
- The production deployment findings remain separate from local checks. `mail.E001` and `security.W004/W008/W012/W016/W018`, historical credential exposure review, QR phone performance and production validation remain open. No deployment, migration, host-wide trust change, account, upload endpoint or history feature was introduced.

## Connecting before file selection

**2 January 2027.** The sender starts with **Connect a device**. Both choosing and dropping files stay unavailable until the approved channel opens and the receiver advertises its limits. The picker locks while sending and hides on disconnect. A new pairing clears any unsent selection. A verified batch leaves the receipt visible and the picker empty. Use **Browse files** to send the next batch over the same connection. Automatic mode also clears stopped batches so a new selection cannot accidentally include those files. Review mode keeps its separate receiver approval.

This change covers `templates/core/{send,home,help,preview}.html`, `templates/components/file_picker.html`, `assets/css/pairing.css`, `static/js/{send.js,transfer-ui.mjs}`, the Wi-Fi asset version in `config/settings.py`, `core/test_ui.py` and `scripts/benchmark-transfer.cjs`. The README, UI guidelines and progress tracker describe the same sequence. No schema or wire format changed.

Run these commands separately after the database checks below. The browser test clicks **Browse files**, intercepts the native chooser for generated samples and compares the saved bytes. It checks a blocked drop before pairing, pending approval, repeat selection without clearing, retained verification and a hidden picker after disconnect.

```powershell
node .\scripts\benchmark-transfer.cjs --quick=1 --simulate=1 --sizes=1,10
node .\scripts\benchmark-transfer.cjs --receiver=edge --quick=1 --deny=1 --stale=1 --bundle=1 --damage=1 --sizes=1,10
node .\scripts\benchmark-transfer.cjs --suite=1 --plain=1 --sizes=1,10
```

All three runs passed on isolated Chrome 159 and Edge 159 profiles. Repeated simulated shakes, manual Send with motion denied, an automatic bundle, a corrupted sample, offer review, rejection, cancellation, reduced motion, interruption and 1 MB and 10 MB transfers behaved as expected. Independent byte and SHA-256 checks passed. The revised workflow still needs physical iPhone confirmation.

The running Wi-Fi server had cached the earlier page with Connect Device nested inside the picker. A small layout adjustment moves those controls outside the picker when that older markup loads. The server stayed running without a restart. A fresh Chrome profile at 375 × 812 using the live Wi-Fi address showed the connection controls, a disabled and hidden picker, a successful anonymous current-session request and no horizontal overflow. A separate in-memory replay of `node .\scripts\benchmark-transfer.cjs --quick=1 --sizes=1,2` restored the earlier nesting before the scripts initialized. Both generated files passed selection, automatic receipt, independent byte comparison and verification. A fully refreshed server will also serve the updated illustration, Help copy and versioned assets. Save downloads before reloading an open tab.

## Windows verification

Use ordinary PowerShell. Dependencies are already installed. For a clean checkout only, install the existing lockfiles with `.\.venv\Scripts\python.exe -m pip install -r requirements.txt` and `npm.cmd ci --ignore-scripts --no-audit --no-fund`. No Phase 6 application dependency was added. The disposable TLS test needs OpenSSL. Stop a CSS watcher before testing. Use only the reserved idle test database. Do not run browser benchmarks at the same time.

```powershell
Set-Location 'C:\Users\Vanni\Desktop\Projects\flick_share'
$python = '.\.venv\Scripts\python.exe'
git check-ignore -- .env .env.pairing
git ls-files -- .env .env.pairing
npm.cmd run build
npm.cmd test
& $python -B manage.py check
& $python -B manage.py makemigrations --check --dry-run --noinput
& $python -B manage.py migrate --check
& $python -B manage.py showmigrations signaling
& $python -B manage.py shell --no-imports -c "from django.db import connection as db; assert db.settings_dict['HOST'] in ['localhost','127.0.0.1'] and db.settings_dict['NAME']=='flick_share_db' and db.creation._get_test_db_name()=='test_flick_share_db'; c=db.cursor(); c.execute('SELECT current_database()=%s, current_user=%s, NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls), EXISTS(SELECT 1 FROM pg_database WHERE datname=%s AND datdba=r.oid), NOT EXISTS(SELECT 1 FROM pg_stat_activity WHERE datname=%s) FROM pg_roles r WHERE rolname=current_user',['flick_share_db','flick_share_user','test_flick_share_db','test_flick_share_db']); assert c.fetchone()==(True,)*5"
if ($LASTEXITCODE) { throw 'Stop and verify test database isolation.' }
& $python -B manage.py test --keepdb --noinput
& $python -B -m unittest discover -s tests -p test_remediation.py
& $python -B -m unittest discover -s tests -p test_phone_https.py
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\tests\Test-PhonePairing.ps1
git -c core.safecrlf=false diff --check
git status --short --branch
```

[All browser commands](PERFORMANCE_BENCHMARKS.md#current-windows-runs) use generated samples. For a desktop manual check run `.\.venv\Scripts\python.exe -B manage.py runserver 127.0.0.1:8000`. Open [Receive](http://127.0.0.1:8000/receive/) and [Send](http://127.0.0.1:8000/send/) in separate profiles. Other pages are [Home](http://127.0.0.1:8000/), [Settings](http://127.0.0.1:8000/settings/), [Help](http://127.0.0.1:8000/help/), [History](http://127.0.0.1:8000/history/) and [design preview](http://127.0.0.1:8000/preview/).

For optional development diagnostics use these URLs **before pairing**. On the phone open the same HTTPS Send URL in Safari. Expand Motion & animation diagnostics and watch permission, sample rate and confidence during practice. After a real transfer check launch-to-first-frame, initiation, RTT, processing, frames and scheduling. Do not share pairing codes, screenshots or network identifiers.

```powershell
Start-Process 'https://192.168.100.66:8001/settings/'
Start-Process 'https://192.168.100.66:8001/receive/?diagnostics=1'
# In a different browser profile or on the phone
Start-Process 'https://192.168.100.66:8001/send/?diagnostics=1'
```

## Phone and laptop

Use the current addresses printed by the [Wi-Fi launcher](TESTING_STRATEGY.md#windows-home-wi-fi-launcher). If an old bookmark stops working, [check the current address and listener](TESTING_STRATEGY.md#if-the-phone-cannot-open-the-page).

Use non-sensitive samples. Both devices must be able to reach the **same** running server. The manual-stop trial on home Wi-Fi uses one Private-profile inbound exception on the laptop's Wi-Fi IP and subnet, TCP 8001 for the project Python. Windows Firewall remains enabled. Other devices on that subnet can see the app. Save work before leaving a page. Keep the laptop awake. A launch has no server countdown. A single invitation expires in five minutes and a pair expires after five minutes of inactivity on either side or one hour total.

1. If the authorized HTTP launcher is already running, skip the start commands. Otherwise verify the Wi-Fi address and trusted profile before using the home launcher. Do not enable it on public or shared guest networks.
2. On Windows open `/receive/` at the current launcher address. Choose a non-identifying name. Check **Show my device name on this Wi-Fi** and select **Create invitation**. Keep the tab visible.
3. Open `/send/` at the same address in iPhone Safari. Only the connection controls should be visible. Choose **Connect Device** and tap the matching receiver. If necessary tap **Find nearby devices** again. With visibility off, use **Scan QR code** or enter the six digits including leading zeroes and choose **Request pairing**. The QR may require a photo on HTTP. No camera is needed for the list or code.
4. Compare the pending label on the two screens in person. Reject mismatches. Choose **Connect & receive automatically** on Windows once. Do not reload after granting access. Wait for **Send files** and choose **Browse files**. Select a small disposable image on the phone and tap **Send** for the HTTP test. The receiver should require no more clicks. Look for **Transfer verified** and inspect the browser's Downloads folder. If prompted, allow only downloads you recognize. If blocked, use **Missing a download?**. Check downloaded size and contents before clearing. Keep codes, paths, files and diagnostics private.
5. Repeat with a PDF, short video and a bundle within the displayed limits. Each time, wait for **Transfer verified**. Check that the selection cleared and **Browse files** is ready without a resend step. Choose another file and check that only the new selection is delivered. Test a slow large sample. The card can land before verification. Try Cancel on either side, disconnect and pair again. Check rejection, withdrawal and both timeouts using **Connect & review files**. Retry with no animation. Swap which device opens Receive by disconnecting and creating a fresh invitation on the other device.
6. For a hotspot, first stop the server on the old network. Use the phone's hotspot for the laptop, or join a laptop hotspot from the phone. Identify the laptop's actual private IPv4 interface and check the launcher's dry run. Its guard requires an eligible interface, a private /24 through /30 network and a Windows network profile. Some virtual hotspot adapters and isolated clients will not qualify. Never use the previous address blindly, open a public rule or disable Windows Firewall. Confirm that local reachability survives disconnecting the internet uplink where supported. Carrier, system and background data usage cannot be guaranteed by the app.
7. For real motion, first save downloads, stop HTTP and follow the full [certificate, trust, startup and removal guide](HTTPS_DEVICE_TESTING.md). Do not proceed through a certificate warning. After setup the start command adds `-Https` to the manual-stop command below. Use the current HTTPS address printed by the launcher for both pages and create a fresh pairing. HTTP alone cannot validate iPhone motion.
8. If Safari asks while pairing or browsing, allow motion once. Select a harmless sample. Hold still for about half a second until **Shake once to send** appears. Keep a firm grip, make one short gentle back-and-forth motion and stop. Do not release your phone. No practice, enable or arm button is needed. A second selection should be ready after the cooldown. Try **Turn off shake** and check the **Send** fallback. Optional **Practice shake** is in Settings with no route to send. Test denial, missing sensors, orientation changes, walking, putting the phone down gently, cancellation, hiding the tab, repeated movements and double taps. Compare sensitivities on iPhone Safari and Android Chrome.
9. **Developer review required.** Arrange both screens together. With private material absent, optionally record just the flight using a separate camera after the pairing codes have disappeared. Review anticipation, accelerating edge exit, timing gap or overlap, entry on the opposite edge, matched spin, glide, bounce and stable landing. Try all four direction overrides, a multi-file stack, static and subtle modes, system reduced motion, both themes, zoom, keyboard, screen reader and optional feedback. Check that no failed file gets success feedback. Record only the conclusion, rounded timings, browser and device class.

```powershell
Set-Location 'C:\Users\Vanni\Desktop\Projects\flick_share'
Get-NetIPConfiguration
$addresses = @(Get-NetIPAddress -InterfaceAlias 'Wi-Fi' -AddressFamily IPv4 -AddressState Preferred)
if ($addresses.Count -ne 1) { throw 'Check the active Wi-Fi interface and select a single trusted IPv4 address.' }
$ip = $addresses[0].IPAddress
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\Start-PhonePairing.ps1 -Address $ip -AllowHomeWifi -UntilStopped -WhatIf
if ($LASTEXITCODE) { throw 'Check the Wi-Fi address and network profile.' }
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\Start-PhonePairing.ps1 -Address $ip -AllowHomeWifi -UntilStopped
```

Stop in another terminal as the same Windows user. Allow cleanup to finish before switching networks. For this trial the original category was Public. Verify restoration, no remaining test rule and no listener.

```powershell
Set-Location 'C:\Users\Vanni\Desktop\Projects\flick_share'
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\Start-PhonePairing.ps1 -Stop
Start-Sleep -Seconds 10
Get-NetConnectionProfile -InterfaceAlias 'Wi-Fi' | Select-Object NetworkCategory
Get-NetFirewallRule -Name 'FlickShare-Phone-*' -ErrorAction SilentlyContinue
Get-NetTCPConnection -LocalPort 8001 -State Listen -ErrorAction SilentlyContinue
```

## Change inventory and handoff

All paths are relative to the repository. The existing uncommitted Phase 5 work is preserved. That baseline includes hashing, the original transfer engine, file selection, binary framing, benchmark, launcher and package lock changes. See the [Phase 5 inventory](PHASE_5_REPORT.md).

| Files | Purpose |
| --- | --- |
| `config/settings.py`, `core/views.py`, `core/test_ui.py` | Versioned phone assets, no-store pairing HTML, diagnostics scope and UI tests |
| `pairing/discovery.py`, `pairing/security.py`, `pairing/urls.py`, `pairing/views.py`, `pairing/tests.py`, `signaling/views.py` | Visibility, search budget, claims, comparison, CSRF errors, local-only ICE and tests |
| `static/js/pairing.js`, `pairing.mjs`, `connection.mjs`, `webrtc.mjs`, `send.js` in the same directory | Nearby list, page verification recovery, receiver grant, peer latency, simplified view and repeat selection |
| `static/js/gesture.mjs`, `motion-ui.mjs`, `practice.mjs`, `preferences.mjs` | Recognition, training, permission, diagnostics, effects and storage |
| `static/js/flight.mjs`, `throw-ui.mjs`, `file-wire.mjs`, `transfer.mjs`, `transfer-ui.mjs` | Typed launch controls, physics, rendering, queue, automatic save and recovery copies |
| `templates/components/` — connection, pairing, transfer, throw, motion_controls, motion_preferences, motion_diagnostics HTML | Simple connection, grant, progress, file card, consent and sensor controls |
| `templates/core/` — home, send, receive, settings, preview, help HTML and `assets/css/` — input, transfer, flight CSS | Routes, guidance, responsive styles and themes |
| `package.json`, `tests/gesture.test.cjs`, `tests/pairing.test.cjs`, `tests/transfer.test.cjs`, `scripts/benchmark-transfer.cjs` | Test entry point, synthetic inputs, negative cases, instrumented real transfers |
| `.gitignore`, `scripts/Start-PhonePairing.ps1`, `scripts/phone_https.py`, `tests/test_phone_https.py` | Key exclusions, opt-in HTTPS, test server and disposable TLS check |
| `README.md` and `docs/` | Product, UX, roadmap, tracker, risk, security, testing, architecture, pairing, communications, WebRTC, file protocol, measurements, Phase 4 link correction, Phase 5 historical note, Phase 6 report, motion, physics, synchronization and HTTPS |

Branch `main` at `205ce3e`. The shared tree has 46 tracked modifications and 32 untracked files including the previous Phase 5 work. Nothing staged, committed or pushed. No real credentials written into source, tests or reports. The local ignored environment files remain untracked. The historical exposure remains a separate review. Suggested commit after approval — `Add controlled flick transfers, trusted local discovery and verified automatic receipt`.

**Phase 7 — User Experience Enhancements** remains pending explicit authorization. Its proposed scope includes broader preferences, optional local history and clearing, notifications, accessibility, recovery and troubleshooting. Do not start it on the strength of this report.
