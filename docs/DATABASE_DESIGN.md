# Preliminary database design

**Proposal for Phases 3 and 4.** No custom tables or migrations were created in Phase 0. Local verification found 18 applied migrations across Django admin, auth, content types and sessions. The three project apps have empty migration packages.

## Relationships and constraints

One `PairingSession` owns one receiver and at most one sender. Each `SignalingMessage` belongs to one session and connects two distinct participants in that session. Use timezone-aware UTC timestamps. Cascading deletion of a session should remove only its participants and signaling. Keep participants for the lifetime of their session. Never reopen a closed pairing or recycle its slots.

| Entity | Proposed fields | Constraints and useful indexes |
| --- | --- | --- |
| `PairingSession` | Random UUID primary key, nullable `pairing_code_hash` and QR secret digest, status, creation, invitation deadline, session expiry, closure time, failed-attempt count and optional block deadline. | Allow only waiting, paired, closed or expired. Require creation before both deadlines and invitation deadline at or before session expiry. Require a closure time for terminal states. Nonnegative attempts. Index expiry for cleanup and status plus invitation deadline for waiting sessions. Unique non-null lookup digests with collision retry. |
| `SessionParticipant` | Random UUID primary key, session FK, bounded device label, receiver or sender role, token digest, joined and last-seen times, optional revocation time. | Role check plus unique `(session, role)` enforces two lifetime slots. Unique token digest. Last seen and revocation cannot precede join. Use session FK and role for lookup. Avoid updating last seen on every poll. |
| `SignalingMessage` | UUID primary key, session, sender and recipient FKs, negotiation identifier, integer sequence, client message ID, type, bounded JSON payload, creation and expiry. | Distinct sender and recipient. Allow offer, answer or ICE only. Require positive sequence and expiry after creation. Unique `(session, recipient, sequence)` for ordered reads and `(session, sender, client_message_id)` for retries. Index expiry. |

A single-column participant FK proves existence only. Resolve both participants through the authorized session and derive the recipient on the server. For database enforcement, evaluate composite foreign keys from each `(session_id, participant_id)` pair to a matching unique key on participants. Review migration support first. Do not rely on a row-local check constraint to enforce cross-table membership. Validate message expiry against the session in the same write transaction. Add indexes only when existing unique or FK indexes do not already serve the query.

## Claim and authorization

1. In one transaction, create a waiting session and receiver credential using cryptographically secure randomness. The UUID identifies the session. It grants no rights. Return each raw credential only to its intended browser. Store a digest of each high-entropy token.
2. For manual entry without a session ID, propose a keyed HMAC lookup over the normalized code with a dedicated secret outside PostgreSQL. A plain digest of a short code leaves a small search space. Use an independent, high-entropy one-time QR secret. Generate fresh codes on uniqueness conflicts. Do not base a partial index on the current clock. Clear lookup values at claim, closure or expiry.
3. Apply shared rate limits even to failed lookups. A nonexistent code has no session row to count against. See [abuse controls](SECURITY_AND_PRIVACY.md#pairing-and-access). Locate the candidate and lock the session with `select_for_update()` in `transaction.atomic()`. Recheck current time, block state, credential, status and vacancy after acquiring the lock.
4. On success insert the sender, consume both invitation methods and transition to paired atomically. Return credentials after commit. A racing join must lose, including QR versus manual. On failure preserve applicable attempt counts even when access is denied. Handle contention without exposing row details.
5. For every protected read and write, verify participant token, role, membership, revocation, session status and expiry. A waiting receiver can query its own status or close. Only paired participants can exchange signals. Close under the same session lock, invalidate both credentials and refuse all further use. A lost join response should lead to safe re-pairing unless a secure retry design is approved.

[PostgreSQL row locks](https://www.postgresql.org/docs/current/explicit-locking.html) last through the transaction. Keep locks short and acquire the session first on every competing path. Never hold one while waiting for a browser.

## Delivery and retention

- Serialize sequence allocation with the session lock, for example via a monotonically increasing counter on the session. This avoids advancing a cursor past a lower number still awaiting commit. UUIDs and timestamps alone are unsuitable as delivery cursors.
- Check request byte limits before JSON parsing, then validate a per-type schema, maximum strings, item count, direction and negotiation state. A duplicate ID with identical content returns its original result while retained. Reject conflicting reuse. Cap queued rows and bytes per session.
- Fetch only the authenticated recipient's live messages for the current negotiation after its last processed sequence. Sort ascending, limit page size and bytes and return the last delivered cursor. Use idempotent consumers. If necessary messages expire, fail negotiation and restart safely.
- Expiry denies access at read and write time even if cleanup never runs. Reap expired signals and terminal sessions in small indexed batches, rechecking eligibility under lock. Bound cascades with the queue cap. Repeat runs must be safe. Track deletion lag without logging payloads. [Cleanup options](TECHNICAL_RISKS.md#hosting-and-cleanup) address periods with no traffic.

No file bytes, file manifests, raw invitations, raw participant tokens, account profiles or transfer history belong in these models. Decide TTLs, digest key management, limits, attempt accounting, cleanup cadence and any extra database constraints before migrations.
