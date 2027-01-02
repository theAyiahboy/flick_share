# Control channel protocol v1

Both the channel label and protocol are `flickshare-control-v1`. The receiver creates one ordered, reliable RTCDataChannel. There is no maximum retransmit count or packet lifetime. The sender accepts one matching inbound channel. Both peers validate the parameters. The same peer also carries the [file channel](FILE_TRANSFER_PROTOCOL.md) after the control handshake.

Each frame is one JSON string of at most 1,024 UTF-8 bytes, except a TRANSFER offer capped at 12,288 bytes. Exactly five keys are allowed. The version `v` is the number 1, `id` is a fresh random UUIDv4, `type` is one of the names below, `replyTo` is the request UUID for replies and null otherwise, and `payload` is an object.

| Type | Payload | Effect |
| --- | --- | --- |
| HELLO | session, generation, from, to, role | Validate the session UUID, positive generation and exact remote/local member IDs and opposite role from the approved pairing. Reply with HELLO_ACK. |
| HELLO_ACK | Same fields in the reply direction | Confirm the outstanding HELLO ID. Both a valid greeting and a correlated reply are required. |
| PING / PONG | Empty | Echo the request ID in replyTo. Record time elapsed on the requesting device only. |
| TEST_MESSAGE | text | The button sends a fixed short test with a new unique ID each time. The receiver displays a numbered notification and acknowledges it. |
| TEST_MESSAGE_ACK | Empty | Only the matching pending test yields a verified round trip. Timeout after eight seconds. |
| DISCONNECT_NOTICE | Empty | Release locally and recheck server authorization. Delivery is best effort. Django revocation is authoritative. |
| TRANSFER | op and exact operation-specific fields | [Batch protocol](FILE_TRANSFER_PROTOCOL.md) with fresh envelope ID, null replyTo and separate batch and file IDs. |
| PROTOCOL_ERROR | Empty | Close the attempt without reflecting untrusted details. |

Text must be a nonblank string of up to 120 JS code units without ASCII or directional control characters. The view uses textContent. No HTML, code evaluation, arbitrary attachment or browser cookie belongs on this channel. Unknown versions, types, binary messages, malformed envelopes and pre-handshake application frames fail the attempt. An invalid frame may elicit one protocol error. Correlation mismatches and the last 128 duplicate IDs are ignored. A peer sending over 80 frames within a ten-second receive window fails the attempt. Local buffering above 16 KiB blocks new sends. Pending operations are bounded by type.

## Trust and timing

The application authorizes the sender and receiver through the same locked session used by [signaling](SIGNALING_API.md). Browser DTLS authenticates the certificate fingerprint conveyed through that signaling path. The role and session handshake checks agreement with this context and proves a fresh round trip. These identifiers are public to both members. They do not independently prove a person's identity. A compromised server, compromised browser or active attacker on plaintext setup HTTP can undermine the binding. Use trusted HTTPS for sensitive use. See the [WebRTC security architecture](https://www.rfc-editor.org/rfc/rfc8827.html) and [browser data channel guidance](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Using_data_channels).

PING is immediate after handshake, then about every five seconds. A one-second timer checks the deadline. A missed reply degrades health. Three consecutive misses trigger bounded recovery. A new PONG clears the missed count. Heartbeats and manual tests each use performance.now() on a single device. The display shows milliseconds and the local time of the last heartbeat. These are round trips, never one-way timings or transfer speeds.

## Throw and catch

Use v1 TRANSFER controls on the existing ordered channel. See the [exact payloads](FILE_TRANSFER_PROTOCOL.md) and [timing plan](ANIMATION_SYNCHRONIZATION.md). A new pairing starts in review mode unless the receiver explicitly selected automatic receipt. CAPS may include the remaining automatic file count. READY binds authorization to one batch. Only a correlated THROW_ACK permits the sender to start IO. FLIGHT is optional presentation timing. Never use a visual cue to infer progress or delivery. Refresh both pages when upgrading from Phase 5.
