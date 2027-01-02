# Temporary pairing API

Phase 3 covers application pairing. Phase 4 [signaling](SIGNALING_API.md) uses the same protected namespace and HttpOnly participant cookie. An approved snapshot adds the current negotiation generation, initially 1. This authorizes setup only. The [peer handshake](COMMUNICATION_PROTOCOL.md) determines communication readiness. Loopback is the default. The Wi-Fi launcher uses a dedicated port, exact host, debug off and no admin route. After [local remediation](SECURITY_AND_PRIVACY.md#phase-3-remediation), use the [trusted LAN procedure](TESTING_STRATEGY.md#trusted-lan-procedure) for physical checks.

## Browser contract

Load `/receive/` or `/send/` to obtain the Django CSRF cookie and masked page token. Every route below is relative to `/api/pairing/`. Use same-origin POST with `Content-Type: application/json` and the [Django CSRF header](https://docs.djangoproject.com/en/stable/howto/csrf/) `X-CSRFToken`. Keep default origin checks. Each body must be a JSON object of at most 2,048 UTF-8 bytes with only the listed fields. Send `{}` for empty requests. Responses are JSON with `Cache-Control: no-store`. Never log bodies, cookies, QR images or full invitation links.

| Route | Body | Permission and result |
| --- | --- | --- |
| `create/` | `name`, `type` and optionally `visible` equal to `yes` | Creates a waiting receiver with no other active membership. Returns 201, cookie, invitation and display code. Visibility is opt-in. |
| `nearby/` | `{}` | Returns at most 16 visible waiting devices on this local server origin. Each has only `name`, `type` and a temporary `nearby` handle. Same local-source and CSRF checks as create. |
| `join/` | `name`, `type` and exactly one of `code`, `invitation` or `nearby` | Claims one waiting invitation under a row lock and returns 201 with a pending sender cookie. Compare the six-character `match` label on both screens in person before granting access. |
| `current/` | Empty | Restore the cookie's own session on navigation. Returns 200 with a snapshot, terminal notice or `{"status":"IDLE"}` for an absent or unknown cookie. |
| `<uuid>/status/` | Empty | Matching participant. Returns 200 with a snapshot or terminal notice. Both status routes can update heartbeat and mark expiry. |
| `<uuid>/accept/` | `participant_id` as a UUID string | Active receiver and exact pending sender. Returns 200 with the paired snapshot. |
| `<uuid>/reject/` | Same as accept | Same permission. Ends the session and returns 200 with a rejection notice. The sender sees rejection on polling. |
| `<uuid>/disconnect/` | Empty | Either participant, including a pending sender. Closes both sides. Returns 200 with a terminal notice. |
| `<uuid>/regenerate/` | Empty | Waiting receiver only. Atomically closes the old session and issues a new session, code and cookie. Returns 201. After expiry or rejection use create. |

A device name is a trimmed, NFC-normalized string of 1–40 printable characters. Controls and directional overrides fail validation. Device type is `phone`, `tablet`, `computer` or `unknown`. The manual code is a string of six ASCII digits. A QR invitation is a 43-character URL-safe token. The separate participant cookie never appears in a response body.

In-app scanning accepts only the current origin followed by `/send/#invite=` and exactly 43 URL-safe token characters. It never follows scanned URLs. An external camera can still open the original invitation link. Both paths populate the same explicit confirmation. No photo, video or file data is added to the API.

## Responses

- Snapshots contain `id` (UUID), `status`, `me`, `peer`, `expires_at` and `server_time` (UTC ISO 8601). Members include `id`, `name`, `type`, `role` and `status`. The receiver can see the pending applicant. The applicant sees `peer: null` until approval. Both see each other once paired.
- Create and regenerate additionally return `code`, `qr` (PNG data URI) and `local_only` (Boolean). None can be retrieved again. The loopback UI hides the QR to keep a phone from opening its own localhost. Wi-Fi invitations display the QR and a separate Send address containing only the current origin and path. The JS timer calculates the difference between the server timestamps. The server enforces the deadline.
- Terminal notices contain only `status` (`CLOSED` or `EXPIRED`) and `message`. The cookie loses all permissions to read device details or change state. Its verifier can still resolve the terminal outcome until pruning. The 70-minute host-only [HttpOnly cookie](https://docs.djangoproject.com/en/stable/ref/request-response/) uses `SameSite=Strict` and the pairing API path, with `Secure` on HTTPS. It is separate from the admin session. Cookies are shared by tabs and ports on one host. Use one active pairing per browser profile and host. Simultaneous first requests in separate tabs can strand an earlier invitation until timeout.
- Errors use `{"error":{"code":"…","message":"…"}}`. A 400 `invalid` means malformed input. A 403 covers `csrf`, `network`, `unauthorized` and `forbidden`. A 404 `unavailable` treats invalid, used, closed and expired invitations alike. Unsupported methods return 405 `method`. On 409 `conflict` or 410 `ended` reconcile via current. A 429 `limited` includes `Retry-After` seconds. A 503 reports `configuration` or `temporary` without diagnostics. Routing errors, host validation and upstream request rejection can happen before the API.

## Invitation and lifecycle

1. `WAITING` starts with an `ACTIVE` receiver. Allocate with `secrets.randbelow` and zero padding. Retry unique-index collisions inside savepoints up to eight draws. Use independent 32-byte random values for QR and each browser's authentication. Store domain-separated HMAC-SHA-256 digests under a dedicated key outside PostgreSQL.
2. [Segno](https://pypi.org/project/segno/) 1.6.6 generates a [PNG data URI](https://segno.readthedocs.io/en/latest/serializers.html) locally. The server never uploads or saves the image. Send can decode a QR locally using jsQR without a separate camera endpoint. The QR contains the validated request origin plus `/send/#invite=<token>`. A [fragment](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment) stays out of HTTP page requests. JS removes it with `replaceState` and retains it in memory for explicit confirmation. Submission uses a POST body without a referrer. A camera app, clipboard or screenshot may retain an invitation. Keep these private.
3. The first valid claim consumes both digests and enters `APPROVAL_PENDING` with one `PENDING` sender. Only the receiver can move that exact request to `PAIRED` and activate the sender. Both steps must finish before the original five-minute deadline. Reject marks the sender `REJECTED` and ends the session. Another attempt needs a fresh invitation.
4. At acceptance reset both last-seen times. The effective paired deadline is the earliest of acceptance plus one hour and each recorded heartbeat plus five minutes. Refresh a peer's heartbeat at most once per 30 seconds. The inactivity window uses recorded heartbeats, so background tabs may have less than five minutes left. Invitation expiry no longer applies.
5. Any live state can become `CLOSED` on disconnect or `EXPIRED` at its deadline. Replacement closes only a waiting session. Mark members `DISCONNECTED` except a rejected sender. Terminal sessions never reopen. Check deadlines under lock on access, independently of cleanup. See [persistence](DATABASE_DESIGN.md).

## Limits and recovery

PostgreSQL fixed windows start at the first request. Charge before parsing and independently of the session transaction. Join by either path shares 10 requests per source and 100 globally per 60 seconds. Create and regenerate share 10 per source and 100 globally per 300 seconds. Exhausted source budgets short-circuit the global check. The source is the socket address, stored only as part of a keyed bucket. Do not trust forwarded client headers. Current, status and participant actions have no separate server rate budget yet. Before deployment, validate proxy attribution, shared addresses, boundary bursts, denial of service and upstream protection.

A visible page reconciles once and polls after each response, every two seconds during waiting and approval and eight seconds while paired. Requests time out at ten seconds. A newer action cancels its predecessor and late responses are ignored. Transient failures trigger status reconciliation after 2, 4, 8 and 16 seconds, then manual retry. Never replay a failed decision automatically. Leaving or hiding the page cancels requests and timers. Foreground return checks current membership. Idle and terminal states have no poll loop. Losing a response before cookie receipt can require a new invitation.

Use `cleanup_pairings --dry-run` to count one batch. Each run handles at most 100 of each category by default, configurable from 1 through 1,000. Apply mode uses row locks and skips busy records. Expire overdue sessions, prune sessions closed at least an hour earlier with their participants and remove elapsed counter windows. Repeat as needed. Physical removal requires execution. No background worker or deployment schedule was installed.

## Nearby devices

Discovery is opt-in on Create. The single local Django process holds a random 32-character listing handle in its memory cache, scoped to the origin and waiting session. The handle expires within five minutes and visibility lapses after 20 seconds without a receiver check. The query considers at most 100 recent waiting receivers. An eviction or restart can drop the listing. Regenerate or use the private code. No device outside this application is probed. No code, QR token, participant cookie, session ID or mapping of network addresses is returned by search.

Anyone able to reach this local origin can see the listed label and request pairing. Use a non-identifying nickname. Search is limited to 20 calls per source and 120 overall per minute. Joining consumes the existing join budget and the invitation atomically. A matching comparison label helps spot the wrong sender before approval. Both sides rely on the server. HTTP is vulnerable to tampering. A stale listing or a rejected match needs a new invitation.

## Safe page verification recovery

The phone reported a verification error on Send or Connect Device. A POST with a valid page token and a null origin reproduced this on the live server. The [Fetch origin header algorithm](https://fetch.spec.whatwg.org/#append-a-request-origin-header) can serialize the origin as null under no-referrer. [Django also documents strict referer checks](https://docs.djangoproject.com/en/6.0/ref/csrf/). The browser now sends only the root as referrer within the same origin, with same-origin credentials and redirects rejected. There is no extra trusted origin.

On a 403 with the specific Django CSRF rejection code, request one uncached version of the same form and use its new masked token. Coalesce simultaneous refreshes. Retry the original operation once only after this pre-view rejection. Aborted operations stay aborted. Never retry uncertain mutations, timeouts, conflicts or unrelated authorization failures through this path. If rejection persists, use a fresh tab on the same origin with site cookies enabled. Never share tokens, cookies or screenshots. The actual headers from the physical iPhone were not collected.
