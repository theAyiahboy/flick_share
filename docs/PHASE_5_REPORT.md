# Phase 5 implementation report

**PHASE 5 COMPLETE — READY FOR HUMAN VERIFICATION**

30 December 2026 · Windows · branch `main` · baseline `205ce3e`

## What works

Pair two browsers, verify the peer, select one or more files and choose **Send Files**. The recipient sees the sender, file count, names, types, sizes and total before choosing **Accept files** or **Reject**. The app sends ordered binary frames only after acceptance. Both devices show actual progress, confirmed bytes, current and average throughput, elapsed time, ETA when measurable and per-file status. Cancellation stops the batch. Download verified items individually and choose **Receive Again** to release them. A fresh offer can reuse the same peer.

The [architecture](FILE_TRANSFER_ARCHITECTURE.md) and [protocol](FILE_TRANSFER_PROTOCOL.md) describe channel creation, schema, transitions, timeouts, data flow, cancellation and cleanup. Briefly, one reliable file channel shares the established peer with the original control channel. Read source slices incrementally. The 16 KiB default includes a 48-byte header. Hold the browser queue at 256 KiB and resume at 64 KiB. A second adaptive window caps the lead over actual receipt. The receiver checks IDs, sequence, offset and length, assembles bounded Blob parts and independently hashes the reconstructed bytes. Every file requires matching size and SHA-256. Only the final acknowledgement completes the sender’s batch. The first failure stops the queue, keeps previously verified downloads separate and identifies unsent items. Retry starts a new offer without automatic resumption.

No server file storage, upload API, file hashing, database migration or transfer history was added. Only the peers see file metadata and contents. CSRF, pairing roles, generation binding, authorization refresh and session expiry remain active. A lost coordinator or closed channel interrupts work. HTTP setup on a LAN remains vulnerable to interception. Use only trusted networks and non-sensitive samples. Review [security limitations](SECURITY_AND_PRIVACY.md#phase-5-transfer-safeguards).

## Evidence and status

| Check | Outcome |
| --- | --- |
| Existing Phase 4 path | Two-way handshake, Test Connection and real data channels exercised again. The earlier [iPhone result](PHASE_4_REPORT.md) covered control messages. |
| Node and Tailwind | 39 existing plus 20 new tests, 59 passed. Tailwind v4 build succeeded. New tests cover manifest validation, consent and expiry, invalid frames and transitions, backpressure and cleanup, integrity, ACK ordering, metrics, multiple files, cancellation, revocation and replay. Mock peers isolate faults. |
| Django and PostgreSQL | 53 existing plus one new transfer-template test, 54 passed with the isolated test database. Normal check clean. No model changes and no pending migrations. No development data reset. |
| Offline security and Windows | Four remediation tests passed. Separate PowerShell assertions passed for the original network, loss, return, changed profile, category restrictions and both timer modes. A separate process sent the stop signal to a test listener without changing the network. |
| Total | 117 counted tests passed, 96 existing and 21 new. Windows assertions and real-browser runs are additional evidence. |
| Real browsers | Chrome → Chrome and Chrome → Edge verified binary content, independent SHA-256 of downloads, exact byte comparison, ordered multiple files including zero bytes, rejection, cancellation on each side, repeated offers and real channel interruption. Narrow desktop layout also exercised. |
| Physical devices | The developer confirmed an iPhone Safari → Windows image transfer over home Wi-Fi before the final delivery-window adjustment. Both devices showed verification and the laptop downloaded the image. No independent phone-original hash, size, timing or route statistics were reported. Phone multi-file, PDF, video, cancellation, interruption, reverse transfer, QR and Android checks remain open. |
| Production | `check --deploy` still reports `mail.E001` and `security.W004/W008/W012/W016/W018`. See [local versus production requirements](SECURITY_AND_PRIVACY.md#local-and-production-diagnostics). No deployment or new external service. |

The [benchmark record](PERFORMANCE_BENCHMARKS.md) contains full timings, browser versions, thresholds, measured memory and task-time indicators, command variants and failures. On the same Windows laptop over a direct peer path, Chrome transferred 1, 10, 100 and 500 MB in 0.318, 1.426, 11.988 and 53.642 seconds in the final run. Verified averages were 3.15, 7.01, 8.34 and 9.32 MB/s respectively. Chrome to Edge reached 7.41 MB/s for 100 MB. The final 611 MB Chrome sequence used 2,335 bytes of HTTP POST bodies across 39 requests. Network checks found no payload or file metadata in Django requests.

The final 500 MB trial spent 15.50 seconds hashing the reconstructed Blob. The preferred 20 MB/s and stretch 50 MB/s sustained rates remain unmet. A 1 GB trial exceeds the policy cap and was skipped. The initial 32 KiB configuration had an interrupted run and a download-size check failure. The harness also needed a larger connection backlog. Repeat trials passed after changing the queue, frame defaults and disk checks. Two initial Node assertions were corrected for floating-point rounding and isolating a deliberately unsolicited peer reply. The first package installation failed on DNS resolution. The authorized retry succeeded. The local npm build stages only required hashing modules, their license and the existing QR decoder.

A later stress run deliberately sent a control test during streaming. Receiver reports advanced while a heartbeat missed its deadline and the link interrupted. The final version also limits bytes ahead of receiver confirmation. Two new tests cover adapting the window, abort and flushing feedback when a burst pauses. The repeat Chrome stress run rejected an intentionally corrupted fixture and then completed 10, 10 and 100 MB without recreating the peer. Reload both pages after updating. The physical image transfer has not been repeated with this last adjustment.

## Windows verification

> This report records the historical Phase 5 behavior. For the current pairing options, launch controls, automatic saving and tests, follow the [Phase 6 report](PHASE_6_REPORT.md).

Open ordinary PowerShell at the project root. Use the existing virtual environment and Node 24. The pinned dependency and lockfile are already installed here. For a clean checkout, install from the lockfile before building.

```powershell
Set-Location 'C:\Users\Vanni\Desktop\Projects\flick_share'
npm.cmd ci --ignore-scripts --no-audit --no-fund
npm.cmd run build
```

The original dependency addition used `npm.cmd install --save-exact --ignore-scripts --no-audit --no-fund --fetch-retries=0 @noble/hashes@2.0.1`. The tested [incremental hashing rationale](FILE_TRANSFER_ARCHITECTURE.md#budgets-and-performance) covers the secure-context limitation, dependency review and exact audit scope. Optional CSS development uses `npm.cmd run watch`. Stop the watcher before running build tests.

Confirm the normal development database, separate reserved test database, reduced login and absence of active test clients before running database tests. This installation uses `flick_share_db`, `test_flick_share_db` and the restricted application login. Do not set DB_NAME to the test database. Django may reset tables **inside the reserved test database**. Do not run the benchmark simultaneously.

```powershell
$python = '.\.venv\Scripts\python.exe'
git check-ignore -- .env .env.pairing
git ls-files -- .env .env.pairing
& $python -B manage.py check
& $python -B manage.py makemigrations --check --dry-run --noinput
& $python -B manage.py migrate --check
& $python -B manage.py showmigrations signaling
& $python -B manage.py shell --no-imports -c "from django.db import connection as db; assert db.settings_dict['HOST'] in ['localhost','127.0.0.1'] and db.settings_dict['NAME']=='flick_share_db' and db.creation._get_test_db_name()=='test_flick_share_db'; c=db.cursor(); c.execute('SELECT current_database()=%s, current_user=%s, NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls), EXISTS(SELECT 1 FROM pg_database WHERE datname=%s AND datdba=r.oid), NOT EXISTS(SELECT 1 FROM pg_stat_activity WHERE datname=%s) FROM pg_roles r WHERE rolname=current_user',['flick_share_db','flick_share_user','test_flick_share_db','test_flick_share_db']); assert c.fetchone()==(True,)*5; print('Isolated database ready')"
if ($LASTEXITCODE) { throw 'Check database isolation before proceeding.' }
& $python -B manage.py test --keepdb --noinput
npm.cmd test
& $python -B -m unittest discover -s tests -p test_remediation.py
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\tests\Test-PhonePairing.ps1
node .\scripts\benchmark-transfer.cjs --suite=1 --sizes=1,10,100
node .\scripts\benchmark-transfer.cjs --receiver=edge --suite=1 --sizes=1,10,100
node .\scripts\benchmark-transfer.cjs --sizes=1,10,100,500
git -c core.safecrlf=false diff --check
```

Run `& $python -B manage.py check --deploy` separately to see the expected production failures. To try locally, run the following and use separate browser profiles for [Receive](http://127.0.0.1:8000/receive/) and [Send](http://127.0.0.1:8000/send/). A loopback invitation shows a local code. Use Ctrl+C to stop.

```powershell
.\.venv\Scripts\python.exe -B manage.py runserver 127.0.0.1:8000
```

## Phone and laptop

1. Confirm both devices are on the same trusted home Wi-Fi and turn off the hotspot. Keep the browsers awake and visible. Use only harmless samples. Check the current laptop Wi-Fi IPv4 address using `Get-NetIPConfiguration`. Use the printed address if it differs from the example. Only one launcher can use this port.
2. If the launcher is already active, go to step 3. Otherwise, use ordinary PowerShell and approve the Windows prompt only for this home network. This explicit manual-stop mode has **no server time limit**. The original timed option remains available by replacing `-UntilStopped` with `-Minutes 10`. See [firewall scope and recovery](TESTING_STRATEGY.md#windows-home-wi-fi-launcher).

```powershell
Set-Location 'C:\Users\Vanni\Desktop\Projects\flick_share'
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\Start-PhonePairing.ps1 -Address 192.168.100.66 -AllowHomeWifi -UntilStopped
```

3. Open [Receive on Windows](http://192.168.100.66:8001/receive/) and choose **Create invitation**. Reload [Send on the phone](http://192.168.100.66:8001/send/). Use HTTP, including port 8001. On the phone choose **Connect Device**, enter the six digits including any leading zero and choose **Request pairing**. Within five minutes verify the device name in person and choose **Accept** on the laptop. Keep codes and QR images private.
4. For an independent QR trial, disconnect and create a fresh invitation. On Send choose **Scan QR code**. In HTTP photo mode confirm camera use, frame all four corners, press the shutter and confirm **Use Photo**. Live mode requires browser support on a secure page. Confirm the invitation, request pairing and approve on the laptop. The iPhone photo path remains unverified. Use manual pairing if it fails.
5. Wait for **Devices paired**, then **Peer connection ready**. Test Connection should show **Test acknowledged** in either direction. Round-trip time is separate from file throughput. The file panel appears after the binary channel opens.
6. Choose **Browse files** and pick a small image on the phone. Tap **Send Files**. Review sender, count, name, type and size on the laptop. Before accepting, confirm the browser has no download. Tap **Accept files** within one minute. Expect receiving, verification, then **Transfer verified** on both devices. Short files may finish before a speed or ETA sample.
7. On Windows click **Download**. Check the actual download. Compare it to the exact original if available on Windows. Mobile photo pickers can convert formats, so for exact independent comparison choose an unchanged file from Files with a trusted reference copy. The example prints only a Boolean.

```powershell
$original = Get-FileHash -Algorithm SHA256 -LiteralPath 'C:\Samples\original.bin'
$received = Get-FileHash -Algorithm SHA256 -LiteralPath 'C:\Samples\downloaded.bin'
$original.Hash -eq $received.Hash
```

8. Choose **Receive Again** after saving. Send another file on the same peer, using **Clear all** and Browse to change the selection or **Send Again** to repeat it. Try a PDF and a longer video below the displayed cap. Watch receiver-confirmed amounts, moving rate, average, remaining bytes, elapsed time and ETA. The bar must wait for verification and acknowledgement before reaching 100%.
9. Try several files at once, including an empty one if available. Check ordering, duplicate naming, counts, individual sizes and downloads. Test removal and desktop drop. Try selecting eleven items or exceeding the displayed budget. The offer should be blocked. Avoid memory stress on a phone. A smaller sample is appropriate if a browser closes or reloads.
10. Reject a new offer and verify no download appears. Let a different offer expire. Cancel during transmission from the sender, then in a separate run from the receiver. An unfinished item must never have a verified download. Earlier verified files can still be downloaded. A fresh offer always asks again.
11. During a longer sample reload one page or choose **Disconnect**. Check the other side stops, with no false success. Wait for recovery or pair again if necessary. Retry the entire batch. Unsaved items on a reloaded page are lost.
12. To reverse direction, disconnect first, open [Receive on the phone](http://192.168.100.66:8001/receive/) and [Send on Windows](http://192.168.100.66:8001/send/). Create a new phone invitation and approve on the phone. Send a small file, verify it and check the phone’s Downloads or Files. Each pairing has fixed roles. A new batch in the same direction does not need a new peer.
13. The server can remain available across repeated tests. Invitations, inactive pairings and the one-hour session ceiling still expire. Create a fresh invitation when necessary. **Disconnect** ends a pairing only. To close the server, keep Wi-Fi connected and run the following in a second normal PowerShell window under the same Windows sign-in. Allow the guard time to finish.

```powershell
Set-Location 'C:\Users\Vanni\Desktop\Projects\flick_share'
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\Start-PhonePairing.ps1 -Stop
Start-Sleep -Seconds 8
Get-NetConnectionProfile -InterfaceAlias 'Wi-Fi' | Select-Object NetworkCategory
Get-NetFirewallRule -Name 'FlickShare-Phone-*' -ErrorAction SilentlyContinue | Select-Object Enabled
Get-NetTCPConnection -LocalPort 8001 -State Listen -ErrorAction SilentlyContinue
```

Expect the original profile category, no trial rule and no listener. If restoration was interrupted, follow the [launcher recovery steps](TESTING_STRATEGY.md#timed-alternative-and-shared-safeguards). Keep Windows Firewall and CSRF enabled.

## Changes and handoff

| Files | Purpose |
| --- | --- |
| `.gitignore`, `package.json`, `package-lock.json`, `scripts/prepare-qr.cjs` | Pinned incremental hash dependency, local staging, test command and ignored generated assets. |
| `static/js/control.mjs`, `webrtc.mjs`, `connection.mjs`, `pairing.js` | Transfer envelope, verified peer binding, reliable file-channel lifecycle, status and cleanup. |
| `static/js/send.js`, `file-wire.mjs`, `file-data.mjs`, `transfer.mjs`, `transfer-ui.mjs` | Local selection handles, metadata, frame validation, streaming, authentication gates, hashes, metrics, queue, consent, verified downloads and events. |
| `templates/components/connection.html`, `pairing.html`, `transfer.html`, `templates/core/home.html`, `help.html`, `send.html`, `receive.html` | Accurate live workflow, separate sender and recipient decisions, limits and recovery. |
| `assets/css/input.css` and `transfer.css` | Responsive themed panel, queue and real progress. |
| `core/test_ui.py`, `tests/transfer.test.cjs`, `scripts/benchmark-transfer.cjs` | Initial page safety, isolated fault tests and reproducible browser evidence. |
| `scripts/Start-PhonePairing.ps1`, `tests/Test-PhonePairing.ps1` | Requested optional manual-stop session and local stop signal, preserving timed sessions and network guard checks. |
| `README.md`, `docs/PRODUCT_REQUIREMENTS.md`, `DEVELOPMENT_ROADMAP.md`, `PROJECT_PROGRESS.md`, `UI_UX_GUIDELINES.md` | Current scope, checklist, interaction and user instructions. |
| `docs/SYSTEM_ARCHITECTURE.md`, `DATABASE_DESIGN.md`, `WEBRTC_ARCHITECTURE.md`, `COMMUNICATION_PROTOCOL.md`, `SECURITY_AND_PRIVACY.md`, `TESTING_STRATEGY.md`, `TECHNICAL_RISKS.md` | Current boundaries, checks, privacy and constraints. |
| `docs/FILE_TRANSFER_ARCHITECTURE.md`, `FILE_TRANSFER_PROTOCOL.md`, `PERFORMANCE_BENCHMARKS.md`, `PHASE_5_REPORT.md` | Detailed implementation, wire format, results and reproduction. |

The existing AGENTS instructions already cover the stack, approval gates and security. The tracked example remains blank for credentials, private environment files are ignored and untracked, and historical keys differ from active credentials. Review historical access and reuse separately. No history rewrite, commit or push. The working tree on `main` has 31 modified and 12 new files, all unstaged. Proposed commit message — `Implement receiver-approved WebRTC file transfers with verified downloads and reproducible benchmarks`.

**Phase 6 awaits express approval.** The [integration contract](FILE_TRANSFER_ARCHITECTURE.md#phase-6-integration-contract) proposes deliberate grip-retained input, receiver-approved readiness, synchronized departure and catch using local time and unique IDs, and a manual fallback. A landing can precede verification. Motion, animation, sound and haptics have not been implemented.
