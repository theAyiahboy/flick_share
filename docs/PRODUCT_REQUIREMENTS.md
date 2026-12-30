# Product requirements

**Flick Share · Select. Shake. Share.** This is the target product. The [tracker](PROJECT_PROGRESS.md) contains implementation evidence. Phase 4 supports pairing, local selection and encrypted peer control messages. Transfers remain planned.

## Who and why

A person with files on a smartphone wants to save them on a laptop without a cable, account or permanent upload. A first-time user should be able to discover how to start, see which device is involved and understand what happens next. Support manual transfers between other compatible phones, tablets and computers in either direction by choosing the appropriate roles.

## Primary journey

1. On the laptop, choose **Receive Files**. See a temporary QR invitation, manual code and expiration. On the phone, open the invitation or choose **Send Files** and enter the code.
2. Request pairing explicitly and have the receiver check the self-reported name and accept exactly one sender. Show the peer label and separate waiting, pairing and connection states. Both browsers negotiate a WebRTC data channel. Show readiness only once it can carry the protocol.
3. Choose one or more files on the phone, review the list and remove unwanted items. Tap **Send** or explicitly enable shake and shake once. Both actions offer the same reviewed selection.
4. The laptop shows the proposed files and total. The receiver can decline without receiving bytes. Acceptance starts the transfer, and either person can cancel.
5. Both browsers track progress. The receiver verifies reconstructed files and offers a deliberate save action. The sender receives the verification result. Optionally record local metadata, then send again on a valid connection or disconnect.

## Signature throw and catch

The eventual experience must make selected files feel like tangible objects crossing screens. A deliberate, safe flick or throw while holding the phone drives the cards’ acceleration, momentum, rotation, directional departure beyond the edge and optional trails. A shake is another candidate. A gesture that merely invokes a button misses this requirement. Offer manual Send independently, including when permission is denied.

The receiver sees the offer in real time and authorizes payload transmission separately from pairing. Coordinate departure, entry, landing, settling and a subtle impact with real WebRTC lifecycle events. An arriving large file remains in progress until every byte arrives and integrity verification succeeds. Cancellation, failure and rejection must interrupt the sequence truthfully. Provide reduced-motion and static alternatives, optional sound and supported haptics without reducing transfer throughput. Motion APIs cannot establish precise positions or locate another device. This is a future requirement only.

## Observable acceptance requirements

| ID | Capability | A reviewer must be able to see |
| --- | --- | --- |
| P1 | Pairing | A five-minute QR invitation or six-digit code permits one pending request. Approval is required before pairing. An expired, replayed, throttled or already claimed invitation cannot add a participant. Either peer can explicitly end the session. |
| P2 | Connection | Show readiness only after approval, connected transport, an open channel and mutual handshake. Test Connection must yield a remote notification and a measured reply. An interruption must offer bounded recovery or a fresh session. Preserve the file selection in the open page. |
| P3 | Selection | File picker supports single and multiple selection. Desktop drop has an equivalent button. Show safe names, types, sizes, count and total, update on removal and explain limits before offering. |
| P4 | Consent | Send requires a valid pair, open channel, valid selection and idle transfer. One action yields one offer. The receiver sees the manifest, can accept or reject and must approve a changed selection again. |
| P5 | Transfer | Send bounded binary chunks with backpressure. Show per-file and total bytes, measured speed and an estimate when meaningful. Handle empty files, multiple files, cancellation, interruption and malformed data explicitly. |
| P6 | Integrity and saving | Only matching lengths and cryptographic checksums permit a save. A mismatch fails visibly. Both sides distinguish verification from saving. No automatic execution or success inferred from bytes sent. |
| P7 | Shake | Make motion opt-in with instructions, adjustable sensitivity, debounce, cooldown and an off control. Suppress accidental and duplicate starts, including during an offer or transfer. Manual Send stays discoverable after denial, missing events or unsupported sensors. |
| P8 | Personalization | Offer System, Light and Dark themes, an editable device label, shake enablement and sensitivity. Recover safely if preference storage is unavailable. |
| P9 | History | Let the user opt into local records of name, size, direction, time and result. Label the browser scope. Provide clear history and disable options. Never store file contents or credentials in history. |
| P10 | Inclusion and trust | Support touch, keyboard, visible focus, labels, reduced motion and readable status changes. Explain what leaves the device, foreground requirements, network failures and how to retry. Never promise universal browser support or unlimited size. |

Use [UI states](UI_UX_GUIDELINES.md) for presentation and [testing strategy](TESTING_STRATEGY.md) for evidence. File count and size limits, timeouts and supported browser versions remain decisions for measured trials.

## Scope limits

The approved MVP pairs two participants. It excludes accounts and registration, permanent server or cloud file storage, payments, ads, AI integrations, native mobile and desktop clients and unrelated services. No React, Vue, Angular, Next.js, split frontend, Django Channels, WebSockets, Redis, Celery, Firebase, Docker or microservices without explicit approval. Optional TURN requires a separate operational decision. No promise of background, closed-browser or locked-device shake detection.
