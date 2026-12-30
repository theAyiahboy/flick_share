# Phase 4 implementation report

**PHASE 4 COMPLETE — READY FOR HUMAN VERIFICATION**

30 December 2026 · Windows · Branch `main` at `9d32960` · Changes unstaged

## Result

Flick Share now pairs two approved devices, negotiates a real browser-native WebRTC connection, opens an encrypted ordered Data Channel and verifies both roles through a two-way handshake. Either device can send repeatable tests, receive visible acknowledgements and measure local round-trip time. The developer confirmed both directions on iPhone Safari and Windows. A separate desktop trial confirmed page-reload recovery. Physical interruption and recovery are still unverified.

The application remains a single Django project using PostgreSQL, Psycopg, templates, Tailwind v4 and vanilla JS. No additional package, external service, permanent process or file transfer was introduced.

## Security and design

The private files remained ignored and untracked. A safe preflight checked the blank tracked template, distinct Django and pairing keys, no fallback keys, CSRF middleware, restricted application login and public-schema creation privileges on the expected databases. The prior credential rotation remains in force. Historical exposure still requires a reuse and access review. No history changes were performed. Existing production deployment diagnostics remain separate from this local trial. Read the [security boundaries](SECURITY_AND_PRIVACY.md#phase-4-peer-security).

1. [Signaling API](SIGNALING_API.md) documents same-origin, CSRF-protected POST sync, publish and restart under the existing participant cookie path. The service locks the paired session, verifies both roles and derives recipients. There is no peer-message proxy.
2. [Database design](DATABASE_DESIGN.md#signaling-design--phase-4) describes Negotiation and Signal. The reviewed plan for `signaling.0001_initial` contained only two table creations, associated constraints, foreign keys and indexes. The migration applied successfully. No existing data was transformed or removed.
3. [WebRTC architecture](WEBRTC_ARCHITECTURE.md) covers deterministic receiver offers, queued ICE, state transitions, restart, revocation, cleanup, optional STUN and future short-lived TURN grants. The default host-only ICE configuration avoids third-party disclosure.
4. [Communication protocol](COMMUNICATION_PROTOCOL.md) defines HELLO, HELLO_ACK, PING, PONG, TEST_MESSAGE, TEST_MESSAGE_ACK, DISCONNECT_NOTICE and PROTOCOL_ERROR. Only a validated reply reports test success. The UI displays local and remote labels, pairing state, channel, measured RTT, actions and sanitized diagnostics. A temporary network failure keeps the selected file list on the open page.

## Evidence

| Verification | Result |
| --- | --- |
| Django and PostgreSQL | 53 tests passed on the reserved database, including the existing pairing races and a concurrent signaling publication and generation race. CSRF, wrong roles, stale or cross-session requests, ordering, bounds, expiry and cleanup covered. |
| Frontend | 39 Node tests passed including 16 control, negotiation and lifecycle tests. Mocked transport and timers establish logic only. Tailwind compiled successfully. |
| Other | Four offline remediation tests passed. The offline PowerShell guard checks passed. Django check returned zero issues, migration consistency passed and the initial cleanup preview found zero eligible messages. |
| Chrome to Chrome | Isolated profiles, real transport, 375-pixel sender, no external ICE servers. Both ready 2,879 ms after clicking Accept. Three tests were acknowledged in 1.7, 1.8 and 1.5 ms. |
| Chrome to Edge | Two trials. Both ready in 2,917 and 1,096 ms. Three tests per run took 3.4, 5.9, 1.4 ms and 2.1, 1.9, 1.9 ms. Receiver reload recovered in 1,797 and 1,814 ms. File selection remained on the sender. Another test was acknowledged. Explicit disconnect closed both peers. |
| Interrupted signaling and revocation | Simulated loss of the first successful publish response during a real Chrome session. The identical retry returned 200. Both peers became ready in 2,833 ms. Server revocation without a channel notice closed both peers in 2,803 ms. One 410 was expected. Narrow dark diagnostics fit without horizontal scrolling. |
| iPhone Safari to Windows | Developer confirmed **Test acknowledged** in both directions after manual approval on the same home Wi-Fi. No physical RTT, path, browser versions, refresh or interruption timing was reported. A prior Phase 3 iPhone QR photo did not produce a successful join. QR troubleshooting remains deferred. |

### Measurement conditions

These desktop observations used separate temporary headless browser profiles and an isolated threaded Django test server bound to loopback. The harness instrumented real peer events, frame types and fetch timing in memory, checked for leaked test frames in HTTP and did not save codes, SDP or candidate strings. Browser events showed one peer per device before reload, bidirectional test frames and replies, and a selected non-relay candidate pair on both desktop clients. Desktop results describe one machine and cannot predict other networks.

In the first Chrome receiver attempt the local offer appeared at 3 ms after peer construction, ICE checking at 1,939 ms, stable SDP at 2,374 ms, ICE connected at 2,376 ms, peer connected at 2,382 ms and channel open at 2,386 ms. The UI measured 2,619.2 ms from authorization to readiness including initial sync. The clocks have different starting points, so subtracting those two totals would overstate handshake duration. Heartbeat RTT was 1.2 ms on the receiver and 1.4 ms on the sender. No separate handshake-only duration was collected.

Chrome used 10 receiver and four sender signaling requests during setup. Individual calls took 102–255 ms. No additional signaling was observed over a 5.2-second stable interval. Authorization polls remain separate. The warm inbox used ten SQL statements including test savepoints for either one or 16 messages. No transfer throughput was measured. Local targets of three seconds to ready and under 100 ms control RTT were met in the recorded desktop trials, with no production guarantee.

### Failures and limitations

- The first backend suite exposed one extra status query. Joining negotiation state in the original locked lookup restored the four-statement heartbeat test. The final UI rerun caught a missing In development label on Home. Restoring the disclosure returned the full 53-test run to green. All pre-existing checks were preserved.
- Early manual-pairing development exposed two missing setup messages and one test variable conflicting with PowerShell's built-in home variable. Both problems were fixed. A single-threaded browser harness stalled on the second page. The threaded isolated harness passed.
- The laptop Wi-Fi driver repeatedly disconnected during earlier trials. A transient profile mismatch stopped the first Phase 4 launch. The rule now remains disabled during profile identification and a persistent mismatch stops the trial. The restarted window used the same verified network and original time limit. No firewall or CSRF protection was disabled.
- At 10:40:30 local time the Wi-Fi profile was Public again. The launcher and port 8001 listener had exited, no temporary rule remained and Windows Firewall was enabled on all three profiles. The final scan found no known current or historical credential values in 132 Git-visible files. This is a targeted comparison, not a general security audit.
- No paid relay, external STUN, cross-network test, production deployment, screen-reader audit or real device suspension test was performed. Different networks may need TURN. A page reload loses that page's file selection. The peer can recover without refreshing the sender. Timers can be delayed by suspended tabs. Keep one active tab per participant.

## Windows verification

Run from an ordinary Windows PowerShell window in the project root. The existing virtual environment and packages are sufficient. For a clean checkout only, follow [setup](../README.md#setting-up-another-checkout), including `.\.venv\Scripts\python.exe -m pip install -r requirements.txt` and `npm.cmd ci`. Use a dedicated PostgreSQL test database and stop any other process using that test database before running tests. See [database isolation](TESTING_STRATEGY.md#phase-3-pairing).

```powershell
Set-Location 'C:\Users\Vanni\Desktop\Projects\flick_share'
$python = '.\.venv\Scripts\python.exe'
npm.cmd run build
& $python -B manage.py check
& $python -B manage.py showmigrations signaling
& $python -B manage.py makemigrations --check --dry-run --noinput
& $python -B manage.py migrate signaling --plan
& $python -B manage.py sqlmigrate signaling 0001
# Only on the reviewed checkout if 0001 is pending and the plan creates the two new tables
& $python -B manage.py migrate signaling 0001 --noinput
& $python -B manage.py migrate --check
npm.cmd test
& $python -B manage.py test --keepdb --noinput
& $python -B -m unittest discover -s tests -p test_remediation.py
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\tests\Test-PhonePairing.ps1
& $python -B manage.py cleanup_signaling --dry-run --batch-size 100
& $python -B manage.py runserver 127.0.0.1:8000
```

The initial migration was generated once with `.\.venv\Scripts\python.exe -B manage.py makemigrations signaling --noinput`. Never target an older migration if a later version is already applied. Stop the local server with Ctrl+C. Open [Receive](http://127.0.0.1:8000/receive/) and [Send](http://127.0.0.1:8000/send/) in separate browser profiles. Use the manual code on loopback. A phone cannot use the laptop's loopback address.

### Trusted home Wi-Fi

Check the current Wi-Fi IPv4 address first. Replace the sample below if it has changed. Use only a network whose other devices you trust. This launcher briefly switches that profile to Private, which can activate other existing Private rules, and permits only the approved local subnet, adapter, address, program and TCP 8001 for Flick Share. Review the [launcher guide](TESTING_STRATEGY.md#windows-home-wi-fi-launcher). Approve the Windows prompt and keep PowerShell open.

```powershell
Get-NetIPConfiguration
$ip = '192.168.100.66'
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\Start-PhonePairing.ps1 -Address $ip -AllowHomeWifi -Minutes 10 -WhatIf
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\Start-PhonePairing.ps1 -Address $ip -AllowHomeWifi -Minutes 10
```

Use the printed URLs. The trial used [laptop Receive](http://192.168.100.66:8001/receive/) and [phone Send](http://192.168.100.66:8001/send/). The links work only while the launcher is running at that address. HTTP setup is unencrypted. If a browser restricts an API, use a separately approved, private HTTPS origin with an exact allowed host, matching certificate and trusted chain on both devices. Keep CSRF, host checks and Windows Firewall enabled. Do not bypass TLS warnings or expose the development server publicly.

1. Select a harmless sample on Send if checking selection. Create an invitation on Receive. Use Connect Device on the phone and enter the six digits within five minutes, then Request pairing. Verify no camera or file is needed. Check the requesting device in person and Accept.
2. Separately check QR using a fresh invitation after disconnect. On HTTP take and confirm the photo. On supported secure pages allow live scanning. Verify explicit Request pairing is still required. A failed camera trial can return to manual entry.
3. Observe Devices paired, then peer negotiation. Open Connection diagnostics. Confirm the transport is connected, the Data Channel is open and the handshake is verified before Test Connection becomes available. Brief transitions may pass quickly. Inspect the network path only if available.
4. Test from the phone. Check Test received on the laptop and a matched acknowledgement with milliseconds on the phone. Reverse directions and repeat. Observe heartbeat time, round trip, stable file selection, layout, keyboard focus, light and dark themes. Never share codes, raw network diagnostics or signaling payloads.
5. For a temporary interruption keep the laptop connected, briefly turn Wi-Fi off on the phone and restore the same network. Watch for interruption or recovery. Wait for a fresh handshake or use Reconnect when offered. Retest. Refresh just the receiver separately to check new-generation recovery.
6. Disconnect, verify both channels close and the test becomes unavailable. An old pairing must not permit another publication. For independent server revocation use the isolated browser test described above or another tab in the same authorized receiver profile to disconnect. Re-pair using a fresh invitation.
7. Stop early with Ctrl+C. After shutdown check `Get-NetConnectionProfile` and `Get-NetFirewallRule -DisplayName 'Flick Share - temporary home pairing' -ErrorAction SilentlyContinue`. Expect the original category and no trial rule. Never disable the firewall.

## Change map and handoff

| Area | Files and purpose |
| --- | --- |
| Coordination | `config/settings.py`, `config/urls.py`, `pairing/services.py`, `pairing/views.py` configure optional STUN, mount signaling and expose the generation during existing authorization. |
| PostgreSQL and API | `signaling/models.py`, `migrations/0001_initial.py`, `validation.py`, `urls.py`, `views.py`, `management/commands/cleanup_signaling.py` and package initializers implement persistence, validation, delivery and cleanup. |
| Browser | `static/js/pairing.js`, `webrtc.mjs`, `negotiation.mjs`, `control.mjs` and `connection.mjs` coordinate authorization, peer lifecycle, protocol, feedback and diagnostics. |
| Interface | `templates/components/pairing.html`, `connection.html`, `templates/core/send.html`, `receive.html`, `help.html`, `home.html` and `assets/css/pairing.css` implement manual-first access, connection feedback and responsive controls. |
| Checks and Windows | `signaling/tests.py`, `tests/webrtc.test.cjs`, `package.json`, `pairing/tests.py`, `scripts/Start-PhonePairing.ps1`, `tests/Test-PhonePairing.ps1` cover signaling, peer logic and the preceding manual pairing recovery work. |
| Reference | README, progress, requirements, roadmap, UI, risks, testing, security, pairing, system and database guides plus the three protocol guides linked above. |

No commit or push was made. Suggested commit message `Add authorized WebRTC signaling and verified peer connection tests`. The [tracker](PROJECT_PROGRESS.md#phase-4--webrtc-communication) records outstanding verification.

**Phase 5 requires explicit approval.** It would add consent for a specific file offer, a bounded binary channel, chunking, backpressure, reconstruction, integrity checks, downloads and interruption handling. Future transfer benchmarks remain 5, 20 and 50 MB/s. The [future control events](COMMUNICATION_PROTOCOL.md#future-throw-and-catch) support a later convincing throw and catch using unique IDs, measured latency and immediate peer cues. No file engine, gesture or synchronized animation was implemented.
