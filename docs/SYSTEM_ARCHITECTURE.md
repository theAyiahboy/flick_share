# System architecture

## Implemented communication · Phase 4

The [WebRTC coordinator](WEBRTC_ARCHITECTURE.md) uses the existing Django pairing API for ongoing authorization. [HTTP signaling](SIGNALING_API.md) persists only temporary setup data in PostgreSQL. The [control protocol](COMMUNICATION_PROTOCOL.md) carries greetings, peer tests, heartbeats and closure notices directly between browsers. Transfer and animation events are outside this release.

## Implemented pairing · Phase 3

Django serves the shared page shell and the [pairing API](PAIRING_API.md). Send and Receive load `pairing.js` and a small scheduling module. Each browser explicitly consents to its role. The sender requests access and the receiver decides on one pending sender. Django validates the CSRF token, host, source, body, member credential, role, state and deadline. PostgreSQL provides shared attempt counters, row locks, uniqueness and an authoritative clock policy using UTC timestamps from Django. Keep instance clocks synchronized.

The receiver displays a locally generated QR with a fragment-based invitation and a six-digit code. Both are single-use. A host-only participant cookie restores a single membership. Polling synchronizes two server snapshots. Approval starts peer negotiation. A future transfer still requires separate consent. The existing file list stays local throughout a manual join.

The Send page loads `scanner.mjs` in the pairing dialog. Opening it asks for consent. A second action requests rear-facing video on supported secure origins or opens a photo capture input on HTTP. The scanner bounds canvas dimensions and sends one frame at a time to a local Web Worker. A missed photo is retried on its central 60% square using the original image. Live video alternates whole and center views. The [jsQR](https://github.com/cozmo/jsQR) 1.4.0 decoder and its license are copied into generated static assets during the build. No external camera or QR service is used. Only a same-origin Send invitation can populate the confirmation dialog. The file selection and camera image are separate. The existing join POST still requires confirmation.

Each foreground browser waits two seconds between pending checks and eight seconds once paired. One pair can issue about 60 pending or 15 paired requests per minute before network time. Every invocation may use a Neon connection when hosted. Measure Vercel invocation cost, connection pooling, idle wake-up, skew and global budget lock contention before rollout. Keep cleanup in separate bounded invocations.

## Interface boundary · Phase 2

- `core.urls` maps `/`, `/send/`, `/receive/`, `/history/`, `/settings/`, `/help/` and `/preview/` to GET and HEAD views. Template names are fixed in the URL configuration. UI tests use Django's database-free `SimpleTestCase`. The existing admin and isolated database tests remain separate.
- The shared shell loads `theme.js` before the compiled stylesheet. It applies the saved preference to the root element, follows the system media query and synchronizes changes across tabs. `app.js` handles native modal dialogs, focus return and direct links to Help topics. Only Send and Preview load additional scripts.
- `send.js` receives a native file list, projects each entry to display metadata via `selection.mjs`, clones the file row and inserts text safely. Selections accumulate until removal, clearing or page exit. There is no file read, form submission, server persistence, object URL or browser storage of file data.
- `preview.js` matches URL fragments against a fixed set of 16 sections. Navigation only changes the visible example. No clocks, live device checks, network negotiation or simulated progress run. Sample history and results exist only in the preview template.
- Layout, component styles and semantic tokens live in `assets/css/`. The build scans `templates/` and `static/js/`. [UI guidelines](UI_UX_GUIDELINES.md) and [browser verification](TESTING_STRATEGY.md#phase-2-interface) document controls, limitations and evidence.

## Implemented in Phase 1

Django includes `core.urls` at the root and keeps the admin route. The read-only `core:home` view renders `templates/core/home.html` through `templates/base.html` and a shared header. It needs no database query. The default database remains PostgreSQL. No project model or migration was added.

The Tailwind v4 CLI reads `assets/css/input.css`, explicitly scans `templates/` and writes `static/css/app.css`. Keeping the input outside the served directories avoids publishing the build source. The output is generated locally and ignored by Git. Django searches `static/` for CSS and SVG assets and reserves `staticfiles/` for collection. Phase 2 extends [Tailwind source discovery](https://tailwindcss.com/docs/detecting-classes-in-source-files) to JavaScript. See [the working layout](../README.md#what-is-here).

The sections below describe the target architecture, including future JavaScript modules and transfer services. Transfer states and wire details remain proposals.

## One application, two communication paths

```text
Phone browser  <-- HTTPS pages, pairing, bounded signaling -->  Django (config)
Laptop browser <-- HTTPS pages, pairing, bounded signaling -->       |
                                                              PostgreSQL
Phone browser  <==== encrypted WebRTC data channel ========>  Laptop browser
                      direct or optional TURN relay
```

Django renders HTML and serves same-origin endpoints. PostgreSQL coordinates short-lived state across requests. Only the browsers interpret the transfer protocol. A configured TURN relay can carry encrypted traffic. No Django upload, download, file proxy or fallback storage path is planned.

| Owner | Responsibilities and boundary |
| --- | --- |
| `config` | Settings, middleware, routing, templates and static discovery. Keep application logic in apps. |
| `core` | Home, send and receive page shells, shared layout, history, settings and help. No server history model. |
| `pairing` | Invitations, roles, credentials, expiration, authorization and closure. Share a single authorization check with signaling. |
| `signaling` | Validate and store limited SDP offers, answers and ICE candidates, deliver ordered pages to the other participant and expire messages. |
| Browser | Render state, select and validate files, manage permissions, negotiate WebRTC, transfer and verify bytes, offer saves and manage local preferences/history. |

Add further assets, cross-app tests and deployment files as needed. Keep app-specific tests near their code. Node runs the CSS toolchain and its tests. Django remains the single application server.

Introduce JavaScript modules by feature. `app.js` coordinates page lifecycle, `pairing.js` handles invitation and authorized HTTP state, `webrtc.js` owns negotiation and channel lifecycle, `transfer.js` owns selection and protocol state, `motion.js` emits an eligible send intent, and `settings.js` and `history.js` handle small local records. Use the same send action for click and motion. Keep state scoped to the current session so stale callbacks cannot affect the next pair.

## Pairing and connection

1. The receiver creates a session via a CSRF-protected POST. Django returns a limited invitation and the receiver's participant authorization. A QR link or manual code redeems the same one-use slot. The [database design](DATABASE_DESIGN.md) defines the transaction. Only approval permits future negotiation.
2. Both peers obtain session-scoped authorization. The receiver creates the ordered reliable `RTCDataChannel` and SDP offer. The sender handles `datachannel` and answers. Both exchange ICE candidates. Early candidates wait until the remote description is set.
3. Authorized POST requests carry all signaling. Short sync polls read bounded pages after a recipient cursor. Ignore duplicate message IDs, process in order and advance only after handling. Bound retries and lifetime, cancel in-flight requests on teardown and stop negotiation polling on readiness. Do not maintain a waiting HTTP request per peer.
4. Require a live authorized session, connected `RTCPeerConnection`, channel `readyState === "open"` and compatible protocol handshake before showing **Ready**. A paired response, SDP answer or ICE candidate alone is insufficient.
5. On disconnect, immediately disarm motion and suspend sending. Allow only a bounded recovery window. Fail interrupted work safely if continuity is uncertain. On explicit close, expiry, terminal failure or page teardown, stop timers and listeners, close channel and peer, and release temporary resources. Signal closure to the peer where possible and invalidate server authorization. Enforce a local deadline even after polling stops. A server cannot directly sever an established browser channel. Revalidate on foreground return and before a new offer.

## Future synchronized throw and catch

After Phase 4 provides a live channel, define idempotent, ordered WebRTC control events bound to the current session, transfer ID and file ID. Candidate events are transfer offered, transfer accepted, throw animation initiated, file transmission started, incoming file animation initiated, transfer progress updated, file integrity verified, transfer completed, transfer cancelled and transfer failed. Include rejection and ignore late or duplicate events after a terminal outcome. These names are provisional. No message exchange is implemented in Phase 3.

A local gesture may animate anticipation and offer a selection. Gate actual payload on receiver acceptance. Coordinate departure, directional entry, landing and settling from real events. Show byte progress separately. Require full reconstruction and verification before completion feedback. A delayed or missing animation must never block transfer, fabricate readiness or change protocol state. Support manual, silent and static paths.

## Proposed transfer contract for Phase 5

Use versioned, size-limited control messages and bounded binary frames. The following describes semantics, without freezing an encoding or buffer size.

| Step | Sender | Receiver |
| --- | --- | --- |
| Negotiate | Exchange supported versions and limits. Freeze one manifest with a fresh transfer ID and per-file IDs, names, types and byte counts. | Reject unsupported versions, conflicting IDs, unsafe totals and messages outside the current state. |
| Offer | Send metadata over the channel. Wait for the matching decision. Reject stale approvals. | Check local capacity and ask for explicit acceptance. Reject or time out without accepting payload. |
| Stream | Read sequential file slices on demand. Bound frame size by negotiated support and the tested cap. Pause at a high `bufferedAmount`, resume below `bufferedAmountLowThreshold` and stop on close, cancel or timeout. | Validate transfer ID, file ID, offset, frame length, remaining bytes and order before appending. Bound receiver memory independently of sender buffering. |
| Verify | Send per-file completion information including expected SHA-256. Wait for a matching result. | Check length and independently computed digest, including for zero-byte files. Reject incomplete or corrupt files. Return a per-file result. |
| Finish | Declare batch success only after every matching verification acknowledgement. Missing confirmation means unconfirmed. | Enable explicit download for verified files. Report partial failures individually. A saved-to-disk claim requires actual evidence. |

Measure progress from bytes processed, distinguish queued bytes from confirmed receipt and show **Verifying** after the last frame. Estimate speed from elapsed intervals and ETA from remaining bytes only when stable. Support cancellation from either side through an idempotent terminal transition. Discard partial buffers and ignore late frames. Revoke object URLs when no longer needed. Require a fresh offer for retries. No automatic resume is assumed.

See [WebRTC data channels](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Using_data_channels), [buffer low events](https://developer.mozilla.org/en-US/docs/Web/API/RTCDataChannel/bufferedAmountLowThreshold) and [feasibility decisions](TECHNICAL_RISKS.md). The transfer checksum detects inconsistent bytes. Trust in the peer also depends on authorized pairing and signaling.
