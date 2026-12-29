# Pairing database design

The additive `pairing.0001_initial` migration creates three PostgreSQL tables alongside the 18 built-in Django migrations. Use timezone-aware UTC dates. No file bytes, manifests, raw invites, participant secrets, user accounts, transfer history or signaling records are added by the pairing app.

## Relationships and constraints

| Implemented model | Data and enforcement |
| --- | --- |
| `PairingSession` | UUID PK, five checked states, nullable unique manual and QR digests, created and updated timestamps, fixed invitation deadline, effective expiry, paired and closed times. Only waiting rows have invitation digests. Waiting and pending deadlines must match invitation expiry. Paired requires a pairing time. Terminal states require closure. Index `(status, expires_at)` and `closed_at`. |
| `SessionParticipant` | UUID PK, session FK with Django cascade, name, checked device type, role and status, unique participant digest, joined, last-seen and disconnection times. Only senders may be pending or rejected. Terminal members require a disconnection time. The two-role check and unique `(session, role)` cap each session at two participants. Never recycle a slot. |
| `PairingAttempt` | HMAC bucket primary key, nonnegative request count and indexed window reset. Per-source and global buckets cover nonexistent invitations. No plaintext source address or individual guess is stored here. |

## Claim and authorization

Create the waiting receiver inside a transaction. Retry unique digest allocation conflicts under savepoints. Look up one waiting digest with `select_for_update()` and check expiry after locking. Clear both digests and create a pending sender in that same transaction. Competing QR or manual requests must lose even before approval. Only the receiver can approve or reject the specific sender. Replacement closes the prior waiting session and creates a fresh one atomically.

Protected actions join through a unique participant HMAC, qualify the session ID where supplied and lock only the session first. This serializes claims, decisions, heartbeat extensions and close. Keep member writes inside that lock. [PostgreSQL row locks](https://www.postgresql.org/docs/current/explicit-locking.html) last through the transaction. No browser interaction occurs inside a transaction. Counters commit independently of the attempted operation. A stale cookie can resolve a terminal notice only.

See the [state machine and timeout policy](PAIRING_API.md#invitation-and-lifecycle). A separate invitation deadline lets the paired expiry move forward without reviving an invitation. Expiry is checked on access. The [bounded cleanup command](PAIRING_API.md#limits-and-recovery) skips locked rows and removes old terminal sessions with their participants. Read-only admin lists lifecycle dates, counts and roles. No counter admin, digests, device names, search, bulk actions or state overrides are exposed.

## Future signaling design · Phase 4

A possible `SignalingMessage` would have a UUID, session, sender and recipient FKs, negotiation identifier, integer sequence, client message ID, type, bounded JSON payload, creation and expiry. Require distinct participants, a positive sequence, offer, answer or ICE only, expiry after creation, uniqueness of `(session, recipient, sequence)` and `(session, sender, client_message_id)`, and an expiry index. No such model exists today.

A single-column participant FK proves existence only. Resolve both participants through the authorized session and derive the recipient on the server. For database enforcement, evaluate composite foreign keys from each `(session_id, participant_id)` pair to a matching unique key on participants. Review migration support first. Do not rely on a row-local check constraint to enforce cross-table membership. Validate message expiry against the session in the same write transaction. Add indexes only when existing unique or FK indexes do not already serve the query.

## Delivery and retention

- Serialize sequence allocation with the session lock, for example via a monotonically increasing counter on the session. This avoids advancing a cursor past a lower number still awaiting commit. UUIDs and timestamps alone are unsuitable as delivery cursors.
- Check request byte limits before JSON parsing, then validate a per-type schema, maximum strings, item count, direction and negotiation state. A duplicate ID with identical content returns its original result while retained. Reject conflicting reuse. Cap queued rows and bytes per session.
- Fetch only the authenticated recipient's live messages for the current negotiation after its last processed sequence. Sort ascending, limit page size and bytes and return the last delivered cursor. Use idempotent consumers. If necessary messages expire, fail negotiation and restart safely.
- Expiry denies access at read and write time even if cleanup never runs. Reap expired signals and terminal sessions in small indexed batches, rechecking eligibility under lock. Bound cascades with the queue cap. Repeat runs must be safe. Track deletion lag without logging payloads. [Cleanup options](TECHNICAL_RISKS.md#hosting-and-cleanup) address periods with no traffic.
