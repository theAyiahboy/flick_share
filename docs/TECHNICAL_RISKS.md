# Technical feasibility and decisions

## Phase 5 observations

The [measured desktop transfers](PERFORMANCE_BENCHMARKS.md) include a verified 500 MB file. Native browser memory and disk usage remain partly opaque. Background suspension, mobile memory pressure, browser download behavior and hostile content need physical testing. Keep the [conservative budget](FILE_TRANSFER_ARCHITECTURE.md#budgets-and-performance), sequential flow and fresh consent on retry. Small samples and some alternative frame configurations fell below the initial 5 MB/s target. An early large-queue run interrupted. Track speed and heartbeat delays before increasing buffers.

The opt-in server without a time limit leaves the trusted subnet rule and Windows Private category active while it runs. Use the [stop procedure](TESTING_STRATEGY.md#windows-home-wi-fi-launcher). A crash, reboot or network change can prevent automatic restoration. Inspect the original profile and firewall if this happens.

## Phase 4 observations

Real local Data Channels worked on desktop and phone. Blocking UDP, enterprise policies, isolation, symmetric NAT, iOS suspension and expiring permissions can still prevent a connection. No TURN service or paid infrastructure exists. Host candidates are the default. Get explicit provider approval before enabling external infrastructure. The [transport guide](WEBRTC_ARCHITECTURE.md) explains fallback behavior, privacy and signaling budgets.

Keep one tab per device. Same-origin tabs share cookies and can compete for generations. A large number of peers behind one address may hit the shared request budget. Measure polling, cleanup lag and database wake-up costs before deploying. The home laptop had repeated driver disconnects. A successful device test cannot guarantee stability on subsequent networks. File throughput remains unmeasured, with future targets of 5 MB/s initial, 20 MB/s preferred and 50 MB/s stretch.

**Phase 0 review · 29 December 2026.** The proposed architecture has a plausible path to a two-browser MVP. No device, network, scale or production claim has been verified. The owner acknowledged [credential exposure](SECURITY_AND_PRIVACY.md#phase-0-finding) at Phase 0 closure and deferred remediation. The remaining items are design risks and decision points.

## Phase 3 observations

The [verified local remediation](SECURITY_AND_PRIVACY.md#phase-3-remediation) allows a controlled private LAN trial. Historical copies require an external reuse and access review. Desktop loopback results cannot establish physical QR scanning, real clipboard permissions, firewall reachability or mobile suspension behavior. A phone camera may record links or open a separate browser profile. Use manual entry on the existing Send tab to retain a selection. Loss of the receiver cookie requires waiting for expiry or creating another session. Same-host tabs share membership.

Single-use invitations and receiver confirmation limit harm from guessing. Short codes remain observable. Attackers can still consume a slot or exhaust shared budgets. Rejection requires a fresh invitation. Fixed-window bursts, NAT sharing and shared database lock contention need load testing. Do not accept client-supplied forwarding headers as trusted provenance. Paired tabs can expire while hidden. Cleanup is logical on access and physical only when invoked. A long idle period can leave private labels in the database beyond the one-hour pruning threshold.

## Throw, discovery and automatic receipt risks

Sensor availability, rotations, browser scheduling and device differences need [physical tests](PHASE_6_REPORT.md#phone-and-laptop). The detector estimates relative intensity only. A static landing and manual send remain available. The [benchmarks](PERFORMANCE_BENCHMARKS.md) show same-host variability. Check sustained load, slow networks and thermal effects separately.

Discovery relies on a single local server process. Names are self-reported. Visible receivers can be claimed by an unwanted pending request, which must be rejected. Compare the label in person. Automatic permission allows unsolicited files from the chosen sender within the grant. A valid checksum cannot guarantee a safe file. Browser policies can block saves. Keep copies until saved. Hotspot isolation, untrusted HTTP and unsupported phone APIs remain possible blockers.

## Phase 2 observations

- The local interface passed Chromium-based desktop checks. iOS Safari, Android touch, native picker variations, screen readers and WebRTC remain unverified. Browser emulation cannot resolve these risks.
- Application JavaScript handles metadata only. Many thousands of rows could still tax the DOM. Before enabling real sends, measure selection responsiveness, impose tested limits and decide how long file handles may remain available. The current UI discards the selection when leaving Send.
- Browser storage may be denied. Theme changes then last for the current page only. No history fallback or tracking is added.
- The build grew from 10,435 to 20,307 bytes of minified CSS to cover navigation, themes, components and seven routes. All static project assets together total 41,128 bytes before transport compression. Local scripts and SVGs avoid additional providers. Measure transfer behavior independently using the [Phase 5 and 9 plan](DEVELOPMENT_ROADMAP.md).
- [Security findings](SECURITY_AND_PRIVACY.md#current-controls-and-gaps) still apply. Keep development on loopback and address the exposed credentials, elevated role and production settings before wider testing.

## Browser and transfer constraints

| Risk | Proposed mitigation | Evidence needed |
| --- | --- | --- |
| Motion permission and iOS Safari | Use a trusted HTTPS origin on the phone. Feature-detect the event and permission method. Call `requestPermission()` directly from a tap where available. Handle denied, missing, invalid or silent sensor data. Keep manual Send usable. | Real iPhone Safari and Android Chrome trials with permission granted, declined, previously denied and unavailable. A laptop's loopback test says nothing about phone HTTPS. |
| Background suspension and false triggers | Disarm when hidden, disconnected or busy. Require fresh readiness and deliberate arming after interruption. Tune a short sequence of acceleration peaks with debounce, adjustable sensitivity and cooldown. Route both inputs through one atomic transition to offering. | Try lock, app switch, walking, setting down, repeated shakes and simultaneous tap. Verify zero duplicate offers and no background promises. |
| NAT, firewalls and STUN | ICE gathers possible routes. STUN helps discover an external address but cannot guarantee a path across restrictive NATs. Bound negotiation and offer retry on a different network. Optional TURN can relay encrypted traffic at bandwidth cost. Use time-limited relay credentials if approved. | Test same Wi-Fi, separate mobile and home networks and restricted paths. Record direct, relay and failure outcomes separately. Test relay-only when configured. |
| Browser memory and large files | Read slices on demand, keep frames below negotiated limits, cap buffered sends and guard receiver allocation. A Blob and accumulated chunks can coexist. Start with a conservative measured batch cap. Evaluate browser-managed temporary storage only with support and cleanup tests. | Measure peak memory and responsiveness on low-memory phones as well as desktops. Test many small files and just below, at and above proposed caps. Publish only demonstrated limits. |
| Whole-file integrity | Propose SHA-256 per file. Native `SubtleCrypto.digest()` takes a complete input. Budget for that extra memory on both sides or evaluate a maintained incremental implementation with explicit dependency review. Hash the complete ordered byte sequence. | Independently compare originals and downloads. Test empty, truncated, reordered and corrupted input. A missing verification acknowledgement must never become success. |

[WebKit's iOS permission history](https://webkit.org/blog/9674/new-webkit-features-in-safari-13/), [MDN motion permission](https://developer.mozilla.org/en-US/docs/Web/API/DeviceMotionEvent/requestPermission_static) and [page visibility](https://developer.mozilla.org/en-US/docs/Web/API/Page_Visibility_API) inform the foreground policy. Browser behavior varies. See [ICE and NAT traversal](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Protocols), [TURN](https://webrtc.org/getting-started/turn-server), [data channel buffering](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Using_data_channels) and [Web Crypto digest input](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/digest).

## Hosting and cleanup

**Bound HTTP work.** Vercel Functions have runtime, duration and payload limits. Use short requests, small bounded envelopes and indexed queries. Keep state outside any one invocation. Never depend on local disk, process memory, a permanent worker or an open request for a transfer. Check Python and Django support, static collection and routing, host and proxy settings, request limits, prices and regional latency in Phase 10 against the selected [Vercel plan and runtime](https://vercel.com/docs/functions/limitations).

**Budget polling.** A trial could use one outstanding request per active peer every second during negotiation, slower waiting-room checks, randomized backoff to a cap, a request timeout and a hard negotiation deadline. Respect server retry instructions. Stop on readiness, cancellation, expiry, terminal failure or closure. Abort stale requests on navigation. Recheck state on return. With 50 negotiating pairs and two peers polling every second, the estimate is 100 HTTP polls per second before writes or retries. Actual database load and capacity remain unmeasured. Measure requests per connection, p95 latency, rate limits, database occupancy and cost before choosing intervals.

**Manage PostgreSQL connections.** A burst of invocations can exhaust a direct database connection budget. Test a TLS-verified [Neon Django connection](https://neon.com/docs/guides/django) with an environment-managed endpoint. Start by evaluating request-scoped connections and a pooled runtime endpoint. [Neon transaction pooling](https://neon.com/docs/connect/connection-pooling) limits session state. Check [Django server-side cursor behavior](https://docs.djangoproject.com/en/stable/ref/databases/) and use a direct connection for administrative work that needs session affinity. Bound statement and connect timeouts. Test cold starts, retries and pool saturation. Verify migration access separately from the least-privileged runtime role.

**Enforce logical expiry immediately.** Check deadlines on every operation. Use indexed, bounded deletion on selected requests with short transactions. Under zero traffic this cannot guarantee a physical deletion deadline. Propose an authenticated scheduled invocation of the same idempotent cleanup routine if a retention bound is required. Limit work per run, guard against overlap and monitor the age of the oldest expired record. Verify the plan's scheduling frequency and [cron execution behavior](https://vercel.com/docs/cron-jobs/manage-cron-jobs). Never depend on the scheduler for access denial.

## Human decisions to record

| When | Decision and evidence |
| --- | --- |
| Deferred at Phase 0 closure | Authorize incident remediation separately. Confirm affected environments, rotation, template repair and whether historical copies require further action. |
| Phase 1 | The npm manifests were reviewed, generated CSS excluded from Git and tests run on an isolated database. Review the elevated local PostgreSQL role alongside credential remediation. Include both manifests in a future authorized commit. |
| Phase 3 | Verify the [implemented policies](PAIRING_API.md) on physical devices. Follow up on any historical credential reuse outside the verified local checkout. |
| Phase 4 | Select STUN service, decide TURN availability, operator, privacy and budget, then set message, polling and timeout limits from trials. |
| Phases 5–7 | Approve file and memory caps, digest strategy, motion defaults and opt-in history retention using browser and device evidence. |
| Phases 8–10 | Approve supported browser matrix, residual risks, provider plans, regions, database pooling, cleanup schedule, deployment controls and release or rollback plan. |

These proposals grant no implementation permission. Record the decision, reason and evidence in [project progress](PROJECT_PROGRESS.md) in the authorized phase.
