# Flick Share project progress

**29 December 2026 · PHASE 1 COMPLETE — READY FOR HUMAN VERIFICATION**

The owner authorized Phase 1 after closing Phase 0 with the credential risk acknowledged. The Django foundation and automated checks are complete. Human verification is outstanding. Phase 2 awaits explicit approval.

[Roadmap](DEVELOPMENT_ROADMAP.md) · [Verification guide](TESTING_STRATEGY.md) · [Open finding](SECURITY_AND_PRIVACY.md#phase-0-finding)

Use `[ ]` for pending or unverified work and `[x]` only for completed work supported by evidence. Write **In progress**, **Blocked** or **Awaiting human verification** beside an open item as applicable. For each phase record dates, commands, outputs, manual observations, changes, limitations and commit when available. Future checks below are plans. None has run for Phases 2–10.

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

**Complete · Awaiting human verification · 29 December 2026.** The owner authorized Phase 1 only. The objective was to make the Django foundation reproducible. **Commit.** Working tree on `main`, based on `14ae569`. No Phase 1 commit.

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
| Known issues | The [credential and database privilege findings](SECURITY_AND_PRIVACY.md#phase-1-database-privilege-review) remain open. Local `check --deploy` still exits 1 with `mail.E001` and five warnings. Both npm manifests remain untracked. No fresh install, physical-device or production validation. |

No pairing, signaling, transfer or motion features were implemented. Phase 2 requires separate approval.

## Phase 2 — UI and UX

**Pending · Commit unavailable.** Objective — deliver accessible screen states. Known issue — later services remain unavailable.

- [ ] Build shared components, responsive navigation, 14 screen states and themes. Identify unavailable actions.
- [ ] Automated verification — render templates and check navigation and accessible labels. Expect valid targets and no simulated live success.
- [ ] Human verification — check phone and desktop layouts, keyboard, zoom, contrast, themes and reduced motion.
- [ ] Accept when all states are reviewable, readable and truthful across the agreed sizes.

## Phase 3 — Pairing

**Pending · Commit unavailable.** Objective — authorize one receiver and one sender. Known issues include short-code risk and undecided invitation limits.

- [ ] Review schema and migrations. Implement credentials, QR and manual claim, throttling, authorization, closure, expiry and cleanup.
- [ ] Automated verification — test CSRF, replay, wrong roles, simultaneous claims, deadlines and deletion in PostgreSQL. Expect one winner and no unauthorized access.
- [ ] Human verification — pair by both methods, try a third device, close and retry an expired invitation.
- [ ] Accept when P1 and cleanup are demonstrated, including concurrent failure cases.

## Phase 4 — WebRTC communication

**Pending · Commit unavailable.** Objective — establish a usable data channel. Known issues include NAT restrictions, relay availability and polling cost.

- [ ] Implement authorized SDP and ICE exchange, ordered polling, timeouts, STUN configuration and peer lifecycle.
- [ ] Automated verification — test isolation, limits, ordering, duplicates, state changes and timer cancellation. Expect no polling after termination.
- [ ] Human verification — exchange a test message between real browsers and exercise loss, closure and retry across networks.
- [ ] Accept when P2 holds and readiness always reflects a usable channel.

## Phase 5 — Transfer engine

**Pending · Commit unavailable.** Objective — transfer selected files safely. Known issues include receiver memory and unmeasured file caps.

- [ ] Implement selection, versioned consent, bounded chunks, backpressure, progress, integrity, saving and interruption handling.
- [ ] Automated verification — test rejection, malformed frames, buffer limits, zero-byte and multi-file batches, cancellation and corruption. Expect zero payload before consent and no false success.
- [ ] Human verification — compare original and downloaded hashes, observe both peers, interrupt a batch and retry.
- [ ] Accept when P3–P6 hold within measured limits and temporary resources are released.

## Phase 6 — Shake-to-send

**Pending · Commit unavailable.** Objective — add deliberate foreground motion. Known issues include permission differences and false activations.

- [ ] Implement feature detection, permission, sensitivity, debounce, cooldown, off control and the common send action.
- [ ] Automated verification — feed controlled events and concurrent clicks. Expect one offer only while eligible.
- [ ] Human verification — test physical Android and iPhone devices, permission denial, ordinary motion, repeated shakes, backgrounding and manual fallback.
- [ ] Accept when P7 is evidenced on devices and unsupported cases stay usable.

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
