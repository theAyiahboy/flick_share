# Peer communication · Phase 4

## What connects

One Django project serves the pages, [pairing](PAIRING_API.md) and [signaling](SIGNALING_API.md). A session UUID identifies a pairing. Two approved participant cookies authorize the negotiation. PostgreSQL holds all shared state between requests. The receiver creates a single reliable, ordered control channel and sends an offer. The sender sets the remote description, answers and handles the incoming channel. Both sides trickle ICE until the end marker. Browsers handle transport security, path selection and SCTP using the [WebRTC API](https://www.w3.org/TR/webrtc/). The actual tests and replies travel over the [control protocol](COMMUNICATION_PROTOCOL.md). Phase 5 adds the [reliable binary channel](FILE_TRANSFER_ARCHITECTURE.md) to the same peer once the control handshake is ready. A 20-second guard covers binary opening and capability exchange. The receiver creates the channel deterministically. The sender accepts the matching ordered channel with no retransmission or lifetime limit. No HTTP payload proxy exists.

## Lifecycle and module ownership

- `static/js/pairing.js` updates the coordinator with authenticated snapshots. The stable paired status request includes the current generation using a joined lookup, without a new round trip. Normal foreground polls are two seconds before approval and eight seconds after. Pending authorization is separate from readiness.
- `webrtc.mjs` owns one active attempt per page. Each attempt has an identity, a request controller and timers. Old asynchronous continuations check the current attempt. Repeated authorization for the same generation preserves the peer. Use one active tab per device. Multiple tabs share a participant cookie and can force competing new generations until the server limits apply.
- `negotiation.mjs` creates one offer per generation. Only the receiver can publish OFFER. The sender alone can publish ANSWER. Keep at most 64 outgoing messages and 64 early remote ICE candidates. Apply candidates after the remote description, including the null end marker. One serialized pump publishes the local description before its ICE queue, drops repeats and ignores obsolete generations. Unexpected distinct second descriptions fail the attempt.
- `control.mjs` handles frames, greetings, correlated acknowledgements and health. `connection.mjs` renders the live view. No SDP, raw candidates, device credentials or addresses are displayed in diagnostics.

| State | Entry condition or next action |
| --- | --- |
| CLOSED | No approved pairing or explicit local closure. Timer, channel and peer teardown. |
| PAIRED | Session accepted. Fetch generation and ICE configuration. |
| NEGOTIATING | Peer created, description or ICE negotiation in progress. |
| CONNECTING | Remote description or connected transport, waiting for the channel. |
| CHANNEL_OPEN | Ordered channel open, waiting for verified application handshake and transport. |
| READY | Live authorization, connected peer, open channel and matching two-way handshake. Enables Test Connection only. |
| DEGRADED | ICE or peer disconnection, or missed heartbeat. Allow a short recovery window. |
| RECONNECTING | Close the old channel and peer, then request a new generation. |
| FAILED | Retries exhausted, invalid request, budget exhausted or access denied. Reconnect after correcting the cause. |
| DISCONNECTED | Peer notice received. Recheck authoritative membership. |
| SUSPENDED | Authorization deadline passed. Recheck membership before rebuilding. |
| UNSUPPORTED | Browser does not expose RTCPeerConnection. Try a supported browser over trusted HTTPS. |

## Timing and recovery

Sync every 250 ms for the first four seconds, then every 850 ms, with request time added. Drain pending batches immediately. Only one signaling operation runs at once per attempt. The HTTP timeout is 4.5 seconds. Retry transport failures after 400, 800 and 1,600 ms using the same queued publication. The overall negotiation limit is 20 seconds per attempt. On readiness, finish pending publications and cease scheduled signaling. The pairing status check remains active. Two visible pages generate up to about 15 paired status invocations per minute plus network time, even when signaling stops. Measure serverless cold starts, database connections and billing before deployment.

Before binding the file channel, transient ICE disconnection gets six seconds. A bound file link treats degraded health as interruption and uses bounded connection recovery. The transfer itself requires fresh consent. ICE failure, channel loss, three missed pings or negotiation timeout can trigger two automatic fresh attempts after one and three seconds. Manual Reconnect resets the local retry count. Each new generation uses a fresh peer, ICE credentials, description and channel instead of mutating an obsolete connection in place. Restart uses a locked compare-and-swap. A refresh that finds an earlier local publication also starts a fresh generation. Obsolete traffic cannot be replayed into the new transport.

Disconnect sends a best-effort notice, closes local resources and requests server revocation. On a failed close POST, keep the local channel off and retry Disconnect. Other pages detect revocation on their next successful status check, normally within eight seconds plus request time. Signaling also checks revocation. A lost coordinator suspends communication after at most 20 seconds from the last successful authorization or earlier known expiry, subject to browser timer scheduling. Send and receive handlers recheck the local deadline. Hidden tabs stop pairing polls. Returning to the foreground reconciles membership. Navigation closes the transport. While frozen, the browser may defer handlers. Keep both screens awake and visible.

## ICE configuration and privacy

The default empty list avoids sending network information to an external provider. It is appropriate for same-network trials. For a wider test use an operator-approved STUN server. In the server process set `$env:WEBRTC_STUN_URLS = 'stun:stun.example.org:3478'` with a real approved hostname in place of the example, then start Django. Comma-separated plain STUN URLs are supported, at most three. Clear with `Remove-Item Env:WEBRTC_STUN_URLS` in that shell. The operator may observe client IP addresses and timing. DNS, UDP filtering, gateways, network isolation and WebKit candidate policies can prevent connection. There is no external provider dependency by default.

No TURN relay was provisioned. For a future integration mint short-lived per-session relay grants in the authenticated ice_servers configuration path, with a protected server-side issuer, quotas and expiry. Never embed a permanent TURN password. Direct access may fail across NATs. The diagnostic uses [selected candidate pair statistics](https://developer.mozilla.org/en-US/docs/Web/API/RTCTransportStats/selectedCandidatePairId). A selected successful pair with a relay candidate reads Relayed. Two known non-relay candidates read Direct. Missing, ambiguous or unsupported stats read Unknown. Wi-Fi membership alone proves no path type.

## Home network and Phase 6

The local launcher sets PAIRING_LAN_HOST. Signaling returns no external ICE servers in this mode even if optional STUN URLs are configured elsewhere. Both browsers still need local connectivity to Django for authorization. The WebRTC channel carries control and file traffic directly. There is no cloud relay fallback. Phone hotspot policies, client isolation and OS network switching can block the path. Traffic on the LAN is nonzero. Other applications and the operating system may use cellular data independently.

The sender uses a measured heartbeat RTT when creating the [flight cue](ANIMATION_SYNCHRONIZATION.md). A new channel requires a fresh CAPS. An automatic grant is never restored from a cookie. Technical readings and peer tests are available from the development URLs in the [Phase 6 guide](PHASE_6_REPORT.md#windows-verification).
