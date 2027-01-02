# Flick Share project progress

**2 January 2027 · PHASE 6 COMPLETE — READY FOR HUMAN VERIFICATION**

See [Phase 6](PHASE_6_REPORT.md), [device guide](PHASE_6_REPORT.md#phone-and-laptop) and [benchmarks](PERFORMANCE_BENCHMARKS.md). Phase 5 passed the prerequisite with desktop binary verification and the developer's iPhone image download. Physical gesture testing and developer visual approval are outstanding. Phase 7 awaits authorization.

[Roadmap](DEVELOPMENT_ROADMAP.md) · [Verification guide](TESTING_STRATEGY.md) · [Security remediation](SECURITY_AND_PRIVACY.md#phase-3-remediation)

Use [x] only for demonstrated items. Keep physical approval, risks and next actions separate from automated results. Phases 7–10 are plans.

## Phase 0 — Onboarding

**Complete with one acknowledged exception.** Establish a reproducible baseline, agree on boundaries and document future decisions without implementing features. **Commit.** Inspected `14ae569` on `main`. No Phase 0 commit.

### Tasks and acceptance criteria

- [x] 01. Inspect repository contents and existing work. See the [baseline inventory](../README.md#what-is-here).
- [x] 02. Document the existing structure and missing templates, static assets and documentation in the README.
- [x] 03. Review Django settings, middleware, apps, entry points and URLs. Local system check passed.
- [x] 04. Verify PostgreSQL connectivity with a read-only transaction, expected database and application role.
- [x] 05. Review applied and pending migrations. See evidence below.
- [x] 06. Review environment handling, ignored files and potential secrets in reachable history. Exposure flagged under item 21.
- [x] 07. Review branch, status, origin, history and local tracking reference.
- [x] 08. Review Tailwind packages, lock, CLI, sample compilation and missing project integration.
- [x] 09. Write [product requirements](PRODUCT_REQUIREMENTS.md) including consent and measurable outcomes.
- [x] 10. Describe [architecture](SYSTEM_ARCHITECTURE.md) and the browser/server boundary.
- [x] 11. Propose [database design](DATABASE_DESIGN.md) including constraints, races and expiry.
- [x] 12. Describe [UI/UX](UI_UX_GUIDELINES.md) across 14 screens and states.
- [x] 13. Record [security and privacy requirements](SECURITY_AND_PRIVACY.md) and recovery steps.
- [x] 14. Define [testing strategy](TESTING_STRATEGY.md) and evidence levels.
- [x] 15. Set the [roadmap](DEVELOPMENT_ROADMAP.md) through Phase 10.
- [x] 16. Review [technical risks](TECHNICAL_RISKS.md) and decisions.
- [x] 17. Establish [engineering rules](../AGENTS.md).
- [x] 18. Create [README](../README.md) and document the working baseline.
- [x] 19. Establish this persistent phase tracker.
- [x] 20. Keep product code, configuration, migrations and dependencies unchanged. Only Markdown added.
- [ ] 21. **Acknowledged exception — credential exposure.** The tracked example and initial commit contain credentials matching the local configuration at inspection. The owner deferred remediation when closing Phase 0. No values were printed or added to the guides.
- [x] 22. Avoid destructive changes, staging, commits, pushes and history edits.
- [x] 23. Provide [Windows commands and human review steps](TESTING_STRATEGY.md#reproduce-the-phase-0-checks).

### Automated and inspection evidence

| Check | Result on 29 December 2026 |
| --- | --- |
| Git and files | 30 tracked files before documentation. One reachable commit. Local `main` and `origin/main` at `14ae569`. Git 2.54.0.windows.1. Only `package.json` and `package-lock.json` untracked initially. No live remote query. |
| Environment | Virtual environment Python 3.14.6. All seven pins match, including Django 6.1.4 and Psycopg 3.3.11. `pip check` passed. |
| Django | `check` reported zero issues. Temporary loopback `runserver` returned HTTP 302 from `/admin/` to admin login and was stopped. No login or product screen tested. |
| PostgreSQL | Read-only `SELECT 1` succeeded on local server 18.6 with expected `flick_share_db` and `flick_share_user`. Migration counts 3 admin, 12 auth, 2 contenttypes, 1 sessions. `showmigrations` showed all applied, `migrate --check` exited 0, model dry run found no changes. |
| Frontend tooling | Node v24.21.0, npm 11.19.0, both Tailwind packages 4.3.5. PowerShell's JSON parser rejected the empty root package key. Node parsed the lock successfully. Offline listing, CLI help and in-memory flex sample passed. |
| Test discovery | Django ran zero tests and skipped database setup. npm test exited 1 with a placeholder. No product test evidence. |
| Security | `.env` ignored, untracked and absent from reachable history. Targeted secret comparisons failed for the tracked example. `check --deploy` exited 1 with one error and five warnings on local settings. See [details](SECURITY_AND_PRIVACY.md#current-controls-and-gaps). |
| Documentation | An in-memory check validated 11 files, 57 relative links and anchors, Markdown tables and fences, 11 phase sections and 23 Phase 0 criteria. Neither exposed value appeared in the new files. Tracked and staged diffs were empty. |

**Known issues.** The security finding remains open. Missing project CSS pipeline, zero tests, untracked npm files and local deployment diagnostics are baseline gaps. Browser, physical-device, isolated test database and production behavior remain unverified.

### Closure and follow-up

- [x] **Owner approval · 29 December 2026.** The owner explicitly approved closing Phase 0 with the credential risk acknowledged and instructed work to stop before Phase 1.
- [ ] **Awaiting human verification.** Record the reviewer's independent results, date and discrepancies when available.
- [ ] **Deferred.** Record credential retirement, template repair and the history decision once confirmed. Keep all values private.

## Phase 1 — Foundation

**Complete · Awaiting human verification · 29 December 2026.** The owner authorized Phase 1 only. The objective was to make the Django foundation reproducible. **Commit.** Phase 1 baseline `dcc5697` was present when Phase 2 started.

### Implementation and acceptance

- [x] Review existing Django settings, installed apps, routes, test stubs and npm manifests. Reuse all existing dependencies.
- [x] Configure root templates and static discovery with a distinct collection directory.
- [x] Add Tailwind v4 build, watch and test scripts. Scan project templates explicitly. Generate ignored CSS from `assets/css/input.css`.
- [x] Route `/` to `core:home` and retain `/admin/`. Create the shared layout, header, skip link, development notice and local SVG assets.
- [x] Exercise the read-only page, assets, CSRF protection and an isolated PostgreSQL database. Verify a nonempty passing test suite.
- [x] Verify Django serves the page and compiled assets alone. Document repeatable setup and [verification steps](TESTING_STRATEGY.md#phase-1-foundation).
- [ ] **Awaiting human verification.** Reproduce the build and page walkthrough. Record reviewer, date, discrepancies and acceptance.

### Phase 1 evidence

| Check | Observed result |
| --- | --- |
| Build and watch | `npm.cmd --offline run build` created the CSS from an absent output. The watcher rebuilt after a temporary template change and stopped. A clean rebuild removed the probe rule. An initial check hit a Windows console encoding error printing the CLI banner. The repeat check verified the file change and exit code directly. |
| CSS tests | `npm.cmd --offline test` rebuilt the sheet and passed 2 Node tests for directive expansion and layout, component and page classes. |
| Django checks | `check --database default` found zero issues, `findstatic` found all three assets and `collectstatic --noinput --dry-run` listed 133 files. No collection directory was created. `migrate --check` and the dry-run model check found no pending changes. |
| PostgreSQL and tests | Confirmed a local connection, separate unused test name and 18 applied development migrations. Django created `test_flick_share_db` and applied the built-in migrations there. `manage.py test --keepdb --verbosity 2` passed 6 tests on repeat and preserved the test database. No application migrations or development schema changes. |
| HTTP and browsers | Temporary Django server returned 200 for `/`, CSS and both SVGs, 302 for `/admin/` and 404 for `/send/`. Headless Chrome at 320, 390, 768 and 1440 CSS pixels and Edge at 1024 showed no horizontal overflow and loaded both images. Verified keyboard skip navigation in both browsers. An initial cropped preview was superseded by measured viewports. Temporary servers stopped. |
| Known issues | The [credential and database privilege findings](SECURITY_AND_PRIVACY.md#phase-1-database-privilege-review) remain open. Local `check --deploy` still exits 1 with `mail.E001` and five warnings. Both npm manifests were untracked during the Phase 1 run and are now in `dcc5697`. No fresh install, physical-device or production validation. |

No pairing, signaling, transfer or motion features were implemented. Phase 2 was subsequently authorized separately.

## Phase 2 — UI and UX

**Accepted · 29 December 2026.** Objective — turn the foundation into a navigable, accessible interface while keeping unimplemented services clearly separate. **Commit.** The working tree began clean on `main` at `dcc5697`. Phase 3 began at `e463433`.

**Acceptance.** All 50 requested implementation and QA items have evidence within the Phase 2 scope. Functional controls operate locally. The 16 preview states use labeled examples and disabled service actions. Phone hardware, manual screen reader review and later-phase services are outside these automated results.

### Design system

- [x] Brand identity established.
- [x] Original logo implemented.
- [x] Favicon implemented.
- [x] Semantic color tokens established.
- [x] Typography established.
- [x] Spacing system established.
- [x] Reusable components implemented.

### Application screens

- [x] Homepage implemented.
- [x] Send page implemented.
- [x] Receive page implemented.
- [x] Pairing interface designed.
- [x] Connected device interface designed.
- [x] Shake-to-send interface designed.
- [x] Incoming transfer interface designed.
- [x] Transfer progress interface designed.
- [x] Transfer completion interface designed.
- [x] Transfer failure interface designed.
- [x] History page implemented.
- [x] Settings page implemented.
- [x] Help page implemented.

### Functional frontend features

- [x] Desktop navigation functional.
- [x] Mobile navigation functional.
- [x] Native multi-file chooser activation and file input handling verified through browser automation.
- [x] Multiple-file selection functional.
- [x] Drag-and-drop event handling verified with synthetic browser drops.
- [x] File metadata displayed safely.
- [x] File removal functional.
- [x] Clear-all functional.
- [x] Total file size calculated.
- [x] Light mode functional.
- [x] Dark mode functional.
- [x] System theme functional.
- [x] Theme preference persists.

### Quality assurance

- [x] Responsive layouts verified using desktop browser emulation.
- [x] Keyboard navigation verified.
- [x] Accessibility checks performed.
- [x] Reduced-motion behavior verified.
- [x] Existing automated tests preserved.
- [x] New automated tests added.
- [x] Django system checks passed.
- [x] PostgreSQL integration verified.
- [x] Tailwind compilation passed.
- [x] Static assets verified.
- [x] Browser console reviewed.
- [x] No unauthorized backend functionality implemented.
- [x] No fake live transfer functionality introduced.
- [x] No credentials exposed by the Phase 2 changes. The pre-existing exposure remains open.
- [x] Outstanding security findings documented.
- [x] Project documentation updated.
- [x] Human verification instructions provided.

### Phase 2 evidence

| Check | Evidence |
| --- | --- |
| Design and navigation | The [design guide](UI_UX_GUIDELINES.md) records tokens, contrast, typography, shared components and navigation. [Route list](../README.md#explore-the-interface) includes six main pages and the isolated preview. |
| Existing baseline | Before edits, `npm.cmd test` passed two CSS tests, `manage.py check` found zero issues and `manage.py test --keepdb` passed six tests with PostgreSQL. |
| Build and automation | `npm.cmd run build` passed. `npm.cmd test` rebuilt CSS and passed ten Node tests. `manage.py check` returned zero issues. `manage.py test --keepdb` passed 14 Django tests including PostgreSQL on `test_flick_share_db`. All eight existing tests were preserved. No new dependencies, migrations or network services. |
| Browser layout | Headless Chrome and Edge 159 each checked seven routes × ten viewport sizes × two themes. 280 page checks and 640 preview-state checks passed. Images loaded, reduced-motion rules applied, and no tested control clipping or horizontal overflow was detected. Local screenshots in `artifacts/phase2/` are excluded from Git. |
| Interaction | Both browsers exercised keyboard skip and dialog focus, Escape, mobile More, appearance reload, system changes, blocked storage and Help. Browser automation intercepted picker activation and supplied 500 B and 1,500 B files. The total was 2 KB. Tests covered removal, empty files, long and HTML-like names, clearing, leaving and returning, and disabled preview actions. |
| Browser diagnostics | No unexpected requests, missing resources, warnings or errors in final browser runs. Server requests were local GETs. The existing loopback instance returned 200 for all routes and CSS. The [test guide](TESTING_STRATEGY.md#phase-2-interface) records initial harness issues and reruns. |
| Known issues | [Exposed credentials and superuser role](SECURITY_AND_PRIVACY.md#current-controls-and-gaps) remain unresolved. Local `check --deploy` still exits 1 with `mail.E001` and five security warnings. The app is unsuitable for public deployment. |

### Human verification and approval

- [x] **Developer acceptance.** The Phase 3 authorization explicitly accepts Phase 2. No independent physical-device observations were provided.
- [ ] **Pending.** Review real Android and iPhone interaction, screen reader output and zoom on a suitable private test setup. Do not expose the debug server.
- [x] **Authorized.** Phase 3 approved with a security readiness checkpoint. Existing findings remain open.

## Phase 3 — Pairing

**PHASE 3 — MANUAL PAIRING VERIFIED · 30 December 2026.** Objective — authorize a temporary receiver and one approved sender. **Git** — began on `main` at `e463433`. The 30 December manual pairing follow-up is unstaged on top of `9d32960`.

**Initial findings** — the initial Phase 3 review found matching historical credentials and elevated PostgreSQL privileges. The latest status appears below.

### Focused security remediation · 29 December 2026

**Local remediation verified.** The developer authorized template cleanup, local signing key rotation and guided PostgreSQL administration. The [administrator guide](SECURITY_AND_PRIVACY.md#administrator-steps-on-windows) and [check commands](TESTING_STRATEGY.md#remediation-checks) cover the current checkout. No Phase 4 work, firewall edits, database replacement, history rewrite, staging or commit.

- [x] Sanitized `.env.example` with empty fields. Verified the private `.env` and `.env.pairing` are ignored and untracked, with no matching paths in reachable history.
- [x] Rotated the Django key privately. Verified the effective key differs from the historical value, no fallback keys are configured and the independent pairing key still loads.
- [x] Scanned all three reachable commits and the current tracked and nonignored untracked files in memory. Matches found only in the historical template. See [exposure recovery](SECURITY_AND_PRIVACY.md#historical-exposure).
- [x] Reviewed ownership and existing test isolation. Both project databases belong to the local development role. A separate administrator handles database provisioning. Django reuses the reserved database with `--keepdb`.
- [x] Checked the development deployment diagnostics. One console-mail error and five HTTPS, cookie and debug warnings remain production requirements. No security checks were suppressed.
- [x] Verified the rotated Django key with 37 existing Django tests and 17 frontend tests. Four separate offline helper tests passed. Django system checks and both migration consistency checks passed. The guided PowerShell script passed `-WhatIf`. A private-host simulation with debug off loaded Send, Receive and required assets and rejected a POST with no CSRF token. No LAN listener was started.
- [x] Verified the application password differs from the historical example and that both databases require and accept the updated credentials. An initial recheck still saw the old configuration. After the guided procedure and operator confirmation, fresh connections showed LOGIN enabled, all five elevated cluster attributes off, no role memberships and no other connections for the login. Development and test databases retained their owners and 19 applied migrations.
- [x] Confirmed schema usage and creation, table DML on 13 of 13 public tables and sequence usage on 9 of 9 sequences in both databases. Verified Django schema creation and alteration on an empty table in `test_flick_share_db` within a rolled-back transaction. Confirmed the probe no longer existed. No development schema or application data changes.
- [x] Repeated all 54 existing tests under the restricted role and reran the four offline remediation checks. All passed. Django system checks, migration consistency, dependency check and Tailwind build passed. The sandbox could not reach PostgreSQL. Approved host-side checks used the confirmed local service. The six local deployment diagnostics remain documented production requirements.
- [x] **Network decision** — ready for the [controlled private LAN trial](TESTING_STRATEGY.md#trusted-lan-procedure) with debug off, synthetic data, exact host binding, CSRF and a restricted firewall. Keep credentials private. Historical copies and any reuse outside this checkout need an owner review. Public deployment remains unverified.

**Automated verification** — [commands, measurements and browser evidence](TESTING_STRATEGY.md#phase-3-pairing). Preserved the original 24 tests. Passed 37 Django and 17 Node tests including three concurrent PostgreSQL races. The only new migration was reviewed, applied and checked. The initial development cleanup dry run found no eligible rows. The final dry run found zero due sessions, zero sessions eligible for pruning and four elapsed counter windows. A read-only check found two closed sessions. No development records were deleted. Tested actual pruning only on test data. Corrected test assumptions about empty tables after browser trials and verified with unrelated test sessions present. Checked manual approval, independent QR decoding and rejection, selection, reload, countdown, disconnect and polling in separate headless Chrome and Edge profiles. See the [API and lifecycle](PAIRING_API.md) for limits, errors and retention.

**Human verification** — follow the [phone walkthrough](TESTING_STRATEGY.md#loopback-and-physical-walkthrough) on a trusted private network. Record device, browser, date, outcomes, accessibility feedback and discrepancies without credentials. Phase 4 requires separate approval.

**Checklist** — 62 of 63 items verified. Physical verification is partial. Manual pairing passed on iPhone Safari and Windows. QR and the remaining device scenarios are still open. The separate pairing key is in an ignored private file. The future signature throw and catch requirement is documented in product, UI, architecture, risk and roadmap guides.

### Phone connectivity follow-up · 29 December 2026

- A physical phone initially could not open the scanned URL. Inspection found Django bound only to `127.0.0.1:8000` and the home Wi-Fi classified Public. Receive now distinguishes computer-only codes from Wi-Fi invitations, hides loopback QR images and shows a usable Send URL on Wi-Fi.
- Added [Start-PhonePairing.ps1 instructions](TESTING_STRATEGY.md#windows-home-wi-fi-launcher) for an explicit, time-limited home test. The developer authorized a temporary Private profile and a 30-minute rule on the trusted home subnet. Verified a single scoped inbound Python rule for TCP 8001, bound to the selected Wi-Fi address, with Windows Firewall enabled. Admin was excluded on that server.
- The first launcher exited early. The rule was gone and the original category restored on recheck. Restarted independently for the remaining time. Confirmed both pages, stylesheet, modules and image sprite returned 200 over the actual laptop Wi-Fi address, admin returned 404 and an unverified POST returned 403. This confirms the laptop side only. The developer subsequently confirmed the phone loaded Send at the Wi-Fi address. The temporary network guard later exited and the original Windows profile and firewall state were observed again. Full pairing on the phone remains pending.
- Passed 38 isolated Django tests, 19 frontend tests and four offline remediation tests. Added a CSRF-enforced Wi-Fi QR join and approval test on port 8001 and frontend coverage for hiding loopback destinations and preserving the Wi-Fi origin without secrets. Django and migration checks passed.

### In-app QR scanner · 29 December 2026

- The developer requested camera scanning from Send after confirming the phone could reach the application. Added Scan QR code, live video on supported secure pages, local photo capture on HTTP, image selection, origin validation and an explicit Request pairing step. Manual codes remain available.
- Added pinned `jsqr@1.4.0` for local browser decoding and a build step for the worker’s dependency and license. No server upload or new API route. An initial dependency download failed in the sandbox and the authorized retry succeeded.
- Passed 20 Node tests, bringing the current total to 62 with 38 Django and four offline tests. The Wi-Fi server stopped before the first scanner check. A subsequent launcher was closed while waiting for Windows approval. Restarted with `-Minutes 6` inside the original test window. Confirmed the scanner module, worker and decoder returned 200 on the Wi-Fi address, admin returned 404 and a tokenless POST returned 403.
- Headless Chrome at phone width decoded a synthetic QR image on the Wi-Fi page, rejected a foreign origin and preserved file selection. Simulated live video on loopback released tracks after success and cancellation. No automatic join or photo upload occurred. Physical camera and receiver approval on the phone remain unconfirmed.
- At 17:32:52 the original trial had exited. Verified the original Public profile, zero temporary rules and no listener on port 8001. The launcher reported the guard’s successful deadline exit as an error because the guard includes the time spent at the Windows prompt. Updated the launcher to handle exit code zero normally. An offline PowerShell parser check exercised the live guard branch, normal expiry and four failure codes.

### iPhone camera consent and QR follow-up · 29 December 2026

- The developer saw the iPhone Safari camera preview without an in-app permission question. Pointing at the laptop QR did not trigger detection. The home HTTP page receives the photo only after confirmation. Added an explicit camera choice, Not now for manual entry, mode-specific instructions on Send and shutter guidance on Receive. Enlarged the displayed QR and added a higher detail center pass after a missed photo. Live video alternates full and center views.
- The developer authorized a new ten-minute home Wi-Fi test at 17:42. Verified the temporary Private-profile inbound rule, updated scanner assets, admin exclusion and CSRF rejection. The developer confirmed that the new permission question appeared and that the first attempt involved pointing at the QR without pressing the shutter.
- Passed 38 Django tests against the verified isolated database, 23 Node tests including the consent and frame checks, and four offline remediation tests. Django checks and migration consistency passed. Headless Chrome decoded the rendered sample at 1024, 1366 and 1920 pixel viewport widths across dark and light modes. The [scanner walkthrough and evidence](TESTING_STRATEGY.md#in-app-scanner-evidence) distinguish browser simulation from the iPhone test.

- The developer subsequently confirmed that the photo returned without a successful join. No specific failure message was isolated. Added a smaller image pass and an in-page decoder fallback before QR work was paused. The simulated worker-failure case passed. An additional browser run was blocked by an automatic approval quota error. No successful physical QR pairing is claimed.

### Manual pairing and Wi-Fi recovery · 30 December 2026

- Prioritized Connect Device and the manual code on both pages. A fresh manual attempt discards any prior invitation link. The six-digit field keeps leading zeros and opens first. Updated the [manual instructions](../README.md#pair-with-six-digits).
- The previous iPhone window was confirmed closed with the original Public profile and zero temporary rules. In a new ten-minute manual trial, the phone reported a network error. The server had stopped with guard code 23. A restart within that window stopped after losing the laptop address. Windows recorded repeated driver disconnects. On each early exit the rule was gone and the profile was still Private. Restored and verified Public on the same Wi-Fi. No driver settings were changed.
- Added a second profile lookup, outage handling and restoration retries. The launcher pauses the scoped rule when a profile or address disappears. A different network or non-private category ends the test. Reconnection does not extend its deadline. The phone now offers a connection check inside the open dialog and retains its code after a failed request.
- Ran `powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\tests\Test-PhonePairing.ps1` after correcting a test variable that conflicted with PowerShell's built-in home directory variable. All offline guard decisions passed. The launcher dry run passed. The first Django run caught two missing UI disclosures. Restored them and passed all 39 isolated Django tests, including the new two-client manual join with CSRF enforcement. Passed 23 Node and four offline remediation tests. See [recovery evidence](TESTING_STRATEGY.md#recovery-after-a-wi-fi-interruption) for the browser trial.

- **Physical success.** In a fresh approved ten-minute trial, the developer entered the manual code on iPhone Safari, accepted on the Windows laptop and reported **Devices paired** on both screens. No driver disconnect was observed during the successful join. The interrupted-request recovery test was simulated. Browser versions and the laptop browser were not supplied.

### Security readiness

- [x] Existing security findings reviewed.
- [x] Environment secrets verified as untracked.
- [x] Credential exposure status documented.
- [x] PostgreSQL privileges reviewed.
- [x] Security blockers identified and communicated.

### Database

- [x] PairingSession implemented.
- [x] SessionParticipant implemented.
- [x] Appropriate constraints implemented.
- [x] Appropriate indexes implemented.
- [x] Migrations created.
- [x] Migrations safely applied.
- [x] PostgreSQL integration verified.
- [x] Concurrency controls implemented.

### Pairing functionality

- [x] Session creation functional.
- [x] Secure manual codes functional.
- [x] Secure QR invitations functional.
- [x] Manual joining functional.
- [x] QR joining functional.
- [x] Receiver approval functional.
- [x] Receiver rejection functional.
- [x] Participant authorization functional.
- [x] Maximum two participants enforced.
- [x] Invitation expiration functional.
- [x] Invitation reuse prevented.
- [x] Disconnection functional.
- [x] Session closure functional.
- [x] Session regeneration functional.

### Frontend integration

- [x] Real QR code displayed.
- [x] Real pairing code displayed.
- [x] Copy-code action functional with a test clipboard. Native permission remains a device check.
- [x] Countdown functional.
- [x] Waiting state functional.
- [x] Approval interface functional.
- [x] Device identification displayed.
- [x] Pairing status polling functional.
- [x] Expiration interface functional.
- [x] Error states functional.
- [x] Existing file selection preserved.
- [x] Existing themes preserved.
- [x] Responsive layout preserved.
- [x] Accessibility preserved in markup, reduced-motion, keyboard and notification paths. Assistive technology review is pending.

### Security and reliability

- [x] Rate limiting implemented.
- [x] Protected endpoints authorized.
- [x] CSRF protections preserved.
- [x] Local application credentials rotated and private. Template sanitized. Historical exposure and remaining external review recorded separately.
- [x] Invalid state transitions prevented.
- [x] Concurrent joining tested.
- [x] Expired sessions rejected.
- [x] Cleanup command implemented.
- [x] Django admin integration implemented.

### Quality assurance

- [x] Existing automated tests preserved.
- [x] New automated tests passed.
- [x] PostgreSQL integration tests passed.
- [x] Django system checks passed.
- [x] Tailwind compilation passed.
- [x] Browser verification completed where available.
- [x] Local network testing instructions provided.
- [ ] **Partial** — Physical smartphone verification. Manual code entry and receiver approval passed. QR and remaining walkthrough scenarios are pending.
- [x] Documentation updated.
- [x] Realistic throw-to-share requirement documented.
- [x] No unauthorized WebRTC implementation introduced.
- [x] No fake file transfer functionality introduced.
- [x] No new credentials exposed by Phase 3 changes or verification. See the inherited exception above.

## Phase 4 — WebRTC communication

**PHASE 4 COMPLETE — READY FOR HUMAN VERIFICATION · 30 December 2026.** The [implementation report](PHASE_4_REPORT.md) contains exact commands, observations, risks and a change map. Work remains unstaged on `main` at `9d32960`.

- [x] Reviewed credential rotation, ignored files, restricted PostgreSQL roles and Phase 3 phone evidence. Preserved CSRF and participant cookie scope.
- [x] Reviewed and applied the additive signaling migration. Implemented authorized inbox, publication, rate limits, cursor, duplicate detection, generation restart, expiry and bounded cleanup. Initial dry run found zero eligible development messages.
- [x] Deterministic offer and answer, queued ICE, optional STUN, future TURN boundary, glare handling, timeouts, stale-work guards, real channel creation and resource cleanup implemented.
- [x] Reliable control protocol, two-way handshake, bounded validation, heartbeat RTT, test notification, correlated acknowledgement, diagnostics, disconnect and bounded fresh-generation recovery implemented. File selection and themes preserved.
- [x] Passed 53 Django tests including concurrency, 39 Node tests including 16 WebRTC logic tests, four offline remediation tests and the Windows guard suite. System checks, migration consistency, Tailwind build and whitespace checks passed.
- [x] Real browser trials — Chrome to Chrome and Chrome to Edge. Bidirectional acknowledgements, receiver reload recovery, simulated lost HTTP response, server revocation and explicit closure verified. See [measurements](PHASE_4_REPORT.md#measurement-conditions).
- [x] Physical device — developer confirmed **Test acknowledged** on iPhone Safari and Windows in both directions. An initial profile change stopped the first launcher. Verified the original network identity before restarting for the remaining time. No external ICE provider was configured.
- [x] Verified at 10:40:30 that the last test ended with Public restored, no temporary rule, no listener on port 8001 and Windows Firewall enabled. Known-value checks on 132 Git-visible files returned zero matches.
- [x] Documented protocol evolution for consent, throw and catch. No file transmission, motion or deployment implemented.
- [ ] **Awaiting human verification** — optional phone RTT reading, phone refresh and network interruption, additional browsers, screen-reader review, other network combinations and final developer acceptance. The developer skipped the extra phone check. Physical QR remains deferred.

## Phase 5 — Transfer engine

**Implemented 30 December 2026 · Awaiting human verification.** Baseline `205ce3e` on `main`. No commit or push. Exact commands, outcomes, limitations and file inventory appear in the [implementation report](PHASE_5_REPORT.md).

- [x] Rechecked existing WebRTC and control path, authorization, CSRF, scoped login, blank example, ignored environment files and historical key exclusion. Normal system and migration checks passed. A private comparison found zero known credential values in 144 Git-visible files. No server payload path or schema change.
- [x] Preserved picker, drop, list, remove and clear. Added receiver review, explicit per-offer decision, expiration and one sequential queue. [Protocol](FILE_TRANSFER_PROTOCOL.md) defines version, identifiers, bounded schemas, states, duplicate handling, stale data and final ACK.
- [x] Added reliable ordered binary channel, incremental reads, negotiated frames, bounded drain waits, cancellation, interruption, cleanup and retry. Both sides compute SHA-256. Verified reconstruction gates individual downloads. Failed and untransmitted items remain separate.
- [x] Displayed confirmed progress, per-file amounts, current and average rates, remaining bytes, elapsed time, ETA, verification and manual repeat actions. [Architecture](FILE_TRANSFER_ARCHITECTURE.md) documents limits, lifecycle events and consent before future intentional motion.
- [x] Passed 54 Django, 59 Node and four offline security tests, plus PowerShell guard checks, Tailwind and static asset discovery. See the [testing guide](TESTING_STRATEGY.md#phase-5-transfer).
- [x] Chrome to Chrome and Chrome to Edge real transfers passed with exact download comparison, SHA-256, zero-byte and multiple files, safe display, rejection, sender and receiver cancellation, interruption, repeat batches and HTTP inspection. [Benchmarked](PERFORMANCE_BENCHMARKS.md) 1, 10, 100 and 500 MB with 16/32/64 KiB comparisons. The final 500 MB repeat completed in 53.642 seconds at 9.321 MB/s. Early load, interruption and download-check failures are recorded. A later stress failure prompted a second flow-control bound based on receiver reports. Chrome and Edge stress tests passed with connection checks during streaming and a deliberately corrupted fixture blocked.
- [x] Added opt-in manual-stop home testing while preserving timed mode. Verified the offline clock cases and the local stop signal against a test listener. The authorized live launcher returned 200 on both pages and required hash modules. Verified one private rule, home subnet only, bound Wi-Fi listener and all firewall profiles enabled after 12 minutes, beyond the previous cutoff.
- [x] Physical iPhone Safari → Windows image transfer on home Wi-Fi. The developer reported verification on both devices and a successful laptop download. No file, name, code or hash was collected.
- [ ] **Awaiting human verification** — repeat with the final delivery-window adjustment, independently compare the phone original, test PDF/video, multiple items, cancellation, interruption and reverse direction. Check mobile memory, Android, accessibility and QR separately. Verify profile and rule cleanup when the developer ends the ongoing session.
- [ ] **Deferred** — 1 GB exceeds the current memory budget. Production mail and five security checks, historical credential access review and higher performance targets remain open. No production release.

## Phase 6 — Realistic gesture-based throw and synchronized catch

**Implemented 30–31 December 2026 on main · Awaiting human verification.** The developer authorized Phase 6 after the Phase 5 gate, then requested a single pairing decision, automatic downloads, nearby devices and no technical panel on the main screens. See [implementation report](PHASE_6_REPORT.md).

- [x] Rechecked the Phase 5 transfer, paired roles, control channel, isolated database, credential exclusions, CSRF and baseline tests. Preserved existing code and data.
- [x] Feature and permission checks, practice, calibration, sensitivity, stable start, acceleration, braking, direction, intensity, rejection, cooldown, foreground gating, disable and fallback. [Motion](MOTION_GESTURE_ARCHITECTURE.md).
- [x] Session-scoped automatic permission and per-offer review, bounded readiness, launch guards, withdrawal, timeouts, deduplication, one sequential queue and independent verification. [Protocol](FILE_TRANSFER_PROTOCOL.md).
- [x] File and bundle cards, anticipation, trajectory, rotation, departure, matching entry, impact, settling, cleanup, optional local sound and haptics, preferences, static and reduced motion. [Animation](ANIMATION_PHYSICS.md) and [synchronization](ANIMATION_SYNCHRONIZATION.md).
- [x] Opt-in local discovery, manual code and existing QR paths, comparison label, local-only ICE in Wi-Fi mode, simplified connected view and automatic save requests after verified receipt.
- [x] Django 60, Node 83, offline security 4, TLS 1, PowerShell guards, migration checks and Tailwind. Direct Chrome and Edge runs verified real bytes, landing geometry, automatic downloads and repeat batches. [Measurements](PERFORMANCE_BENCHMARKS.md).
- [x] Reproduced verification rejection with a null origin and stale cookies. Kept Django CSRF enforcement. Recovered in desktop browsers with a real same-origin request and one masked-token renewal. The developer reported iPhone verification failure on opening Send or Connect Device. The developer subsequently confirmed successful iPhone connection and automatic download after the script version change. This was a button trial.
- [x] Local HTTPS server option and [owner trust instructions](HTTPS_DEVICE_TESTING.md). No device trust settings changed. Restarted the authorized HTTP trial with manual stop and verified the Wi-Fi rule.
- [x] 2 January 2027 · Wi-Fi recovery. After a network change the old listener and rule were gone. With the developer's approval, previewed and restarted the HTTP launcher on the new Wi-Fi address with `-AllowHomeWifi -UntilStopped`. The [Windows procedure](TESTING_STRATEGY.md#windows-home-wi-fi-launcher) now resolves the address at launch. The offline guard tests, Django check, PostgreSQL read and asset checks passed. Verified one Private-only local subnet rule and one address-bound listener on port 8001. Both pages, JavaScript and two anonymous current-session checks returned HTTP 200 from the laptop. Physical phone reachability on the new Wi-Fi needs separate confirmation.
- [x] The developer requested direct shake-to-send after selection. Removed Throw, Enable and Arm from the sender. Practice remains optional in Settings. Two selections with separate simulated shakes transferred and downloaded in Chrome. The normal Send fallback passed with permission denied and Edge receiving. This does not establish iPhone motion access.
- [x] 2 January 2027 · [Connect before browsing](PHASE_6_REPORT.md#connecting-before-file-selection). Sender selection waits for the approved file channel. Chrome and Edge transfers verified an empty picker after delivery, repeat browsing with the same peer, no Send Again button and hiding on disconnect.
- [x] Tested the live, cached Send template at phone width in Chrome. Connect Device was visible and the picker stayed hidden and disabled. The existing Wi-Fi session was left running.
- [ ] Check the revised Send screen on iPhone Safari. Pair, browse, send two harmless batches separately, check the second includes only the new file and disconnect.
- [ ] **Awaiting human verification** — iPhone and Android motion on trusted HTTPS, automatic saves on actual phones, false positives, two-screen timing, accessibility, light/dark and tactile/audio quality. Check isolated hotspots and physical QR separately.
- [ ] **Developer decision** — assess realism on physical screens and accept P7 or request adjustments. Do not start Phase 7. No commit or push.

## Phase 7 — Experience

**Pending · Commit unavailable.** Objective — complete preferences, feedback and help. Known issues include local storage denial and sensitive file names.

- [ ] Add settings, history opt-in and clearing, notifications, connection feedback, accessibility refinements and troubleshooting.
- [ ] Automated verification — check storage failures, escaping, preference defaults and deletion. Expect metadata only and safe fallback.
- [ ] Human verification — review both themes and System, clear records, inspect empty states and use keyboard and screen reader.
- [ ] Accept when P8–P10 hold and privacy and recovery controls are understandable.

## Phase 8 — Security and reliability

**Pending · Commit unavailable.** Objective — verify the full protection and recovery model. Known issues include distributed throttling and cleanup lag.

- [ ] Review authorization, rate limits, validation, privacy, cleanup and interrupted connections. Correct verified gaps.
- [ ] Automated verification — exercise negative cases, racing requests, expiry, bounded load and cleanup retries in isolation. Expect controlled rejection and eventual deletion.
- [ ] Human verification — inspect redacted logs, resource release and user recovery following failures.
- [ ] Accept when critical findings are closed and remaining risks have a documented disposition.

## Phase 9 — System testing

**Pending · Commit unavailable.** Objective — establish release evidence. Known issue — device and network coverage needs human trials.

- [ ] Run integrated backend, browser, JavaScript, PostgreSQL, security, performance and accessibility suites.
- [ ] Automated verification — reconcile regressions and integrity results with P1–P10. Expect no unexplained failures or skips.
- [ ] Human verification — execute the device matrix, failure scenarios and acceptance walkthrough. Record supported limits.
- [ ] Accept when each supported scenario has evidence and the release candidate has human sign-off.

## Phase 10 — Deployment

**Pending · Commit unavailable.** Objective — release on Vercel and Neon after approval. Known issues include production settings, plan limits and provider compatibility.

- [ ] Verify current hosting support and budgets. Configure production secrets, TLS, static assets and cleanup. Review migration, release and rollback steps before execution.
- [ ] Automated verification — run production configuration checks and approved smoke checks. Expect valid HTTPS, database connectivity, assets, cleanup and no unresolved deployment diagnostics.
- [ ] Human verification — pair production devices, transfer from a real phone, verify a download and review privacy and release limitations.
- [ ] Accept when release evidence, operator instructions and rollback are reviewed and approved.
