# File protocol v1

## Transport

Both peers require active approved roles, a current authorization lease, a connected peer, a verified [control handshake](COMMUNICATION_PROTOCOL.md) and an open reliable ordered binary channel with label and protocol `flickshare-file-v1`. The receiver opens the binary channel once. The sender may receive the capability frame before the file channel open event. Hold one such frame for this connection generation only.

Use exactly `{v:1,id,type:"TRANSFER",replyTo:null,payload}` as a JSON string on the control channel. The outer ID is a new lowercase UUIDv4 per message. In the following table each payload has `op` plus exactly the fields listed. Inner `id` identifies the batch for its lifetime. All file and batch IDs are random UUIDv4 values. The control envelope including payload is capped at 1,024 UTF-8 bytes, except `OFFER` at 12,288. Reject unknown types, versions, wrong fields or extra keys. Keep the last 128 message IDs for duplicate suppression. Over 80 received controls in a ten-second window terminates the attempt. Binary data has no JSON or Base64 wrapper.

| Operation | Additional fields | Valid direction and effect |
| --- | --- | --- |
| CAPS | limit, frame, optional automatic | Receiver byte and frame ceiling. Optional integer automatic from 0 to 10 is the remaining preauthorized count. Zero limit blocks offers. No field means review mode. |
| OFFER | id, frame, files | Sender proposes the entire sequential batch and negotiated frame length. Neither side reads or sends payload until acceptance. |
| READY / REJECT | id | Receiver only. Local review or the active scoped permission must authorize these exact files. READY starts a two-minute deadline. |
| THROW | id, flight, direction, power, speed, spin, kind, count, profile, rtt | Authorized sender proposes one launch. Validate against the accepted manifest. See [cue fields](ANIMATION_SYNCHRONIZATION.md). |
| THROW_ACK | id, flight | Receiver confirms this exact launch and prepares for bytes. |
| FLIGHT | id, flight, elapsed | Sender reports the control round trip once. Optional visual timing only. |
| PROGRESS | id, file, bytes | Receiver reports a strictly increasing cumulative offset for the current file, bounded by its size and the sender's submitted count. Coalesce normal reports for 250 ms, report the final chunk immediately, and use advancing offsets to release the bounded sender delivery window. A verified reply supplies the final count. |
| FILE_END | id, file, digest | Sender has submitted every chunk. Exactly 64 lowercase hexadecimal SHA-256 digits. Either this or the final binary frame can arrive first. |
| VERIFIED | id, file, digest | Receiver independently reconstructed and hashed exactly the declared bytes. Sender checks the echoed digest. Only then can the next file begin. |
| COMPLETE / ACK | id | Sender requests final confirmation after all verified replies. Receiver sends ACK only when every file is verified. Receiver success follows successful ACK submission. Sender success requires receiving it. |
| CANCEL / CANCEL_ACK | id | Either side cancels, releases partial data and tries to notify its peer. The peer acknowledges if still active. No dependence on acknowledgement to stop locally. |
| ERROR | id, reason | Terminal reason from the fixed set `timeout`, `integrity`, `invalid`, `io`, `busy` or `limit`. Never send raw exceptions. |

Each file entry has exactly `{id,name,size,type}`. Preserve order. Accept 1–10 entries with unique IDs and distinct names ignoring case. The sender strips directory components, normalizes NFC, replaces dangerous characters and directional controls, protects reserved names, and adds numeric suffixes before extensions on collision. Reject noncanonical peer names, empty names or names beyond 200 UTF-8 bytes. MIME is a lowercase restricted type/subtype of up to 120 characters. Unsupported local types become `application/octet-stream`. File sizes are nonnegative safe integers. Check the individual and running aggregate size against the local ceiling before any assembly. A zero-byte file still has a digest and verification reply.

## Binary channel

One message contains exactly one frame. Integers are unsigned, big endian. No padding after the payload.

| Byte offsets | Meaning |
| --- | --- |
| 0–3 | Magic `FSB1` including the version |
| 4–19 | Raw 16-byte batch UUID in printed hex order |
| 20–35 | Raw 16-byte file UUID |
| 36–39 | Sequence number starting at zero for each file |
| 40–43 | Absolute byte offset from the beginning of this file |
| 44–47 | Payload length excluding the header |
| 48 onward | Exact bytes of the current file |

Validate the whole message before appending. Required length is `min(frame - 48, file size - current offset)`. Reject any nonpositive, oversized, short, duplicated, extra, missing, reordered, foreign or incorrectly addressed chunk. At the default 16,384-byte ceiling there are 16,336 bytes of payload per full frame. Empty files send no frames. Sequence and offset advance together. The 512 MB ceiling fits unsigned 32-bit offsets. No allocation based solely on a declared length.

## Transitions and termination

1. `IDLE` or `FILES_SELECTED` → `OFFER_PENDING` on a valid offer. The receiver shows the peer, count, names, sizes and types. A second initiation is refused. A pending decision expires in 60 seconds on each local clock.
2. `OFFER_PENDING` → `REJECTED` or `READY_TO_THROW`. Review needs a receiver click. Automatic mode uses the receiver's explicit pairing grant, charges the validated count and bytes, and sends READY without a second prompt. The sender's single action in this mode starts the offer with a five-second response deadline. It consumes the stored intent on matching READY. A tap or armed flick in review mode consumes the same state directly. The sender enters `LAUNCHING` once. Wait at most five seconds or the remaining consent deadline for the correlated THROW_ACK. Receiver enters `PREPARING` on sending it and sender on receiving it. An empty file skips binary frames.
3. `PREPARING` → `TRANSFERRING` on the first chunk for this file. Sender → `WAIT_VERIFIED` after its digest. Receiver → `VERIFYING` only after the declared length and FILE_END. Each verified file implicitly starts the next. Inactivity expires after 30 seconds during streaming. Allow up to 120 seconds for the independent verification pass after final receipt. A blocked send has its own 15-second drain timeout.
4. All verified → receiver `WAIT_COMPLETE` and sender `WAIT_ACK`. The sender's COMPLETE is the commit point for its Cancel control. Missing acknowledgement cannot yield sender success. Both sides show `COMPLETED` only under the acknowledgement rules above. This is distinct from saving on disk.
5. Reject an invalid in-flight transition, control schema or binary frame with failure. Outside an active transfer an invalid peer can close the connection. `FAILED`, `INTERRUPTED`, `CANCELLED` and `REJECTED` never turn into success. An error stops the queue. Preserve already verified items, identify the current failed or stopped file, and label pending entries **Not sent**. Never expose a partial download.
6. Abort waits, detach listeners and release partial references. Each asynchronous continuation checks job identity, deadline and authorization. Ignore recently retired batch controls and a bounded amount of late in-flight binary data from a cancelled file. A fresh offer has fresh IDs and requires fresh consent. Reuse a healthy peer, never resume an interrupted offset.

The protocol protects honest receivers from malformed application data. It cannot prevent the browser transport from allocating a message before validation, prove the honesty of a remote acknowledgement, or guarantee delivery of a final ACK if a connection dies. See [limits, UI events and security](FILE_TRANSFER_ARCHITECTURE.md).
