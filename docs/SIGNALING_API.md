# Signaling API · Phase 4

Use POST with JSON at `/api/pairing/<session UUID>/signaling/` followed by one action below. The browser sends the existing host-only, HttpOnly, SameSite Strict participant cookie at its unchanged `/api/pairing/` path and the normal Django CSRF header. The cookie is Secure over HTTPS. No CORS exception, query token, browser storage or additional login is needed. Responses are private to the request and marked no-store.

## Requests and results

| Action | Exact request fields | Success |
| --- | --- | --- |
| `sync/` | Integer `generation` and `after`. Start with both zero. | 200 with current generation, expired flag, messages and more. Initial sync also returns public iceServers and whether this participant already published in the current generation. |
| `publish/` | Positive generation, UUID `message_id`, `type` and `payload`. | 201 with generation and sequence. Repeating an identical retained publication returns 200 and the original sequence. |
| `restart/` | Positive generation being replaced. | 200 with current generation. Only the first request matching the current generation advances it. Concurrent or retried requests naming an older generation return the new number. |

The server derives both identities from the approved session. Both roles must be active. Neither a participant ID nor a session UUID by itself authorizes any operation. Session expiry and closure take precedence. The endpoint shares the pairing host, source network, key checks and row lock. Signaling requests do not extend the pairing lifetime. The normal pairing status check returns the current generation.

| Type | Who can publish | Payload |
| --- | --- | --- |
| OFFER | Receiver, once | Object with one sdp string |
| ANSWER | Sender, once after an offer | Object with one sdp string |
| ICE_CANDIDATE | Either after its own description, before its end marker | Candidate string, sdpMid and sdpMLineIndex. At least one selector must be present and non-null. One media section means index zero. |
| END_OF_CANDIDATES | Each side once after its description | Empty object |

A message returned by sync has message_id, sequence, kind and payload. Only the authenticated recipient's messages from the other active participant are visible. Never log bodies. The endpoint rejects extra keys, duplicate JSON keys, unsupported types and invalid dimensions. The body cap is 40 KiB. SDP is capped at 32 KiB, 256 lines and one data application media section. It needs ICE fields, a SHA-256 DTLS fingerprint, a setup attribute and SCTP. ICE strings are limited to 1,024 characters and checked for structure and valid port. Browser parsing remains authoritative. New browser variations may require a validator adjustment.

## Delivery and limits

- The pairing session lock serializes publication, restart and revocation. The generation has a single sequence counter. A recipient can observe gaps where the other direction consumed a number. Poll with the last successfully applied sequence. Fetch up to 16 rows at once. A changed generation always resets the cursor. Future generations and cursors beyond the current sequence conflict.
- Delivery is replayable until expiry, restart or revocation. Reading changes no delivery state. Retry ambiguous writes with the original message ID and body. A different body with that ID conflicts. Peer consumers ignore duplicates, queue early candidates and advance their cursor after successful processing. A failed initialization uses a new generation.
- Each generation has a fixed 120-second signaling lifetime. A live Data Channel can continue after SDP expires. An expired generation cannot accept writes or disclose messages. Restart for a new connection. Up to 128 messages per generation and 24 generations per pairing bound the session to 3,072 rows before pruning.
- Shared database limits per minute are 600 requests per source, 240 per member and six new restarts per session. See [pairing cleanup](PAIRING_API.md#limits-and-recovery) for expired counter pruning.
- JSON errors follow the pairing error format. Expect 400 invalid, 403 unapproved or unauthorized, 405 method, 409 incompatible state or limit, 410 ended, 413 oversized body, 429 throttled with Retry-After or 503 temporarily unavailable. A host or reverse proxy can reject earlier. Error logs include only the exception class.

## Maintenance

Use `.\.venv\Scripts\python.exe -B manage.py cleanup_signaling --dry-run --batch-size 100`. Omit `--dry-run` only to remove eligible records. A transaction skips locked rows and selects at most 1–1,000 records by expiry and ID. Closed sessions and older generations are immediately eligible. Current unexpired signaling is retained. Repeated runs are safe. The existing pairing command cascades terminal session removal to negotiation state and messages. Run both commands regularly through an authorized external scheduler, for example every two minutes for signals and hourly for old pairings. No worker or hosted schedule was installed. Logical expiry is immediate but physical deletion depends on these runs. Database backups can outlive the rows.
