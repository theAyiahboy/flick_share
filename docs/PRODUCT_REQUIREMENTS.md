# Product requirements

**Flick Share · Select. Shake. Share.** This is the target product. The [tracker](PROJECT_PROGRESS.md) contains implementation evidence. Phase 5 implements manual, receiver-approved browser transfers over WebRTC. See the [report](PHASE_5_REPORT.md) for evidence and physical-device status.

## Who and why

A person with files on a smartphone wants to save them on a laptop without a cable, account or permanent upload. A first-time user should be able to discover how to start, see which device is involved and understand what happens next. Support manual transfers between other compatible phones, tablets and computers in either direction by choosing the appropriate roles.

## Primary journey

1. On the laptop, choose **Receive Files**. See a temporary QR invitation, manual code and expiration. On the phone, open the invitation or choose **Send Files** and enter the code.
2. Request pairing explicitly and have the receiver check the self-reported name and accept exactly one sender. Show the peer label and separate waiting, pairing and connection states. Both browsers negotiate a WebRTC data channel. Show readiness only once it can carry the protocol.
3. Choose files locally after connecting. The receiver explicitly chooses automatic receipt for this trusted device or per-batch review. No transmission on selection or practice.
4. In automatic mode, select files then make one deliberate gentle shake when ready, or tap Send. Resolve the offer and matching readiness on the channel without another receiver tap. Review mode requires Offer files and an explicit approval before launch. Either side may cancel.
5. Track real progress. Verify the reconstructed data. Request automatic browser downloads for fully verified trusted batches and retain recovery copies within the session allowance. Allow manual saving and repetition. Keep history off.

## Signature throw and catch

The signed-off interaction must feel like a physical file crossing screens. Use a controlled wrist flick, maintaining a secure grip. Ordinary movement and repeated shaking should be ignored. Manual sending stays available when motion is off, denied or unsupported.

Pairing offers a clear choice of receiver permissions. Never send bytes until an exact authorized offer has been acknowledged. Coordinate matching departure, entry, landing and settling with actual WebRTC events. Show incomplete transfers honestly through landing. Keep reduced motion, static and silent paths. See [Phase 6](PHASE_6_REPORT.md) for the outstanding physical and visual review.

## Observable acceptance requirements

| ID | Capability | A reviewer must be able to see |
| --- | --- | --- |
| P1 | Pairing | A five-minute QR invitation or six-digit code permits one pending request. Approval is required before pairing. An expired, replayed, throttled or already claimed invitation cannot add a participant. Either peer can explicitly end the session. |
| P2 | Connection | Show readiness only after approval, connected transport, an open channel and mutual handshake. Local diagnostics can test a round trip. Offer bounded recovery and preserve the selection on interruption. |
| P3 | Selection | File picker supports single and multiple selection. Desktop drop has an equivalent button. Show safe names, types, sizes, count and total, update on removal and explain limits before offering. |
| P4 | Consent | Require a valid pair, channel, valid selection and idle sender. Each offer needs an exact READY. Use explicit per-batch decisions in review mode or one bounded pairing decision for automatic receipt. |
| P5 | Transfer | Send bounded chunks with backpressure. Show per-file and total progress. Keep detailed rates and estimates in diagnostics. Handle empty files, multiple files, cancellation, interruption and invalid input. |
| P6 | Integrity and saving | Only matching lengths and cryptographic checksums permit a save. A mismatch fails visibly. Both sides distinguish verification from saving. No automatic execution or success inferred from bytes sent. |
| P7 | Intentional throw and synchronized catch | Prepare motion after a valid selection with platform permission, clear instructions, sensitivity, cooldown and an off control. Suppress accidental and duplicate starts, including during an offer or transfer. Manual Send stays discoverable after denial, missing events or unsupported sensors. |
| P8 | Personalization | Offer System, Light and Dark themes, an editable device label, shake enablement and sensitivity. Recover safely if preference storage is unavailable. |
| P9 | History | Let the user opt into local records of name, size, direction, time and result. Label the browser scope. Provide clear history and disable options. Never store file contents or credentials in history. |
| P10 | Inclusion and trust | Support touch, keyboard, visible focus, labels, reduced motion and readable status changes. Explain what leaves the device, foreground requirements, network failures and how to retry. Never promise universal browser support or unlimited size. |

Use the [UI states](UI_UX_GUIDELINES.md) and [verification plan](TESTING_STRATEGY.md). Respect the [transfer limits](FILE_TRANSFER_ARCHITECTURE.md#budgets-and-performance). Both manual and gesture initiation share the same transfer engine.

## Scope limits

The approved MVP pairs two participants. It excludes accounts and registration, permanent server or cloud file storage, payments, ads, AI integrations, native mobile and desktop clients and unrelated services. No React, Vue, Angular, Next.js, split frontend, Django Channels, WebSockets, Redis, Celery, Firebase, Docker or microservices without explicit approval. Optional TURN requires a separate operational decision. No promise of background, closed-browser or locked-device shake detection.
