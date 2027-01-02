# Pairing database design

The additive `pairing.0001_initial` migration creates three PostgreSQL tables alongside the 18 built-in Django migrations. Use timezone-aware UTC dates. No file bytes, manifests, raw invites, participant secrets, user accounts, transfer history or signaling records are added by the pairing app.

## Phase 5 storage boundary

No schema or migration change. The [transfer protocol](FILE_TRANSFER_PROTOCOL.md) runs between authorized browser participants. Offers, names, file identifiers, digests, chunks, progress, download URLs and transfer outcomes never enter the project models. Django continues managing temporary pairing and negotiation records. The browser benchmark uses the pre-existing isolated test database only.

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

## Signaling design · Phase 4

The additive `signaling.0001_initial` migration creates two tables. `Negotiation` has a one-to-one session primary key, positive generation, last allocated sequence and generation start time. `Signal` has a UUID, negotiation FK, sender and recipient FKs, generation, sequence, client message UUID, kind, bounded JSON payload, creation and expiry. The unique order is (negotiation, generation, sequence). Idempotency uses (negotiation, sender, message_id). A conditional unique constraint prevents a second non-candidate of the same kind per sender and generation. Checks enforce valid kind, distinct members, positive order and an expiry later than creation. The ordered inbox index covers negotiation, generation, recipient and sequence. Expiry and FK indexes support maintenance.

A participant FK proves existence only. The [signaling service](SIGNALING_API.md) resolves both participants through the locked authorized session and derives the recipient. Reads filter by both identities. Composite cross-table membership is enforced in this service, so direct writes outside it must be prohibited. No signaling admin is registered.

## Delivery and retention

- Serialize sequence allocation with the session lock, for example via a monotonically increasing counter on the session. This avoids advancing a cursor past a lower number still awaiting commit. UUIDs and timestamps alone are unsuitable as delivery cursors.
- Check request byte limits before JSON parsing, then validate a per-type schema, maximum strings, item count, direction and negotiation state. A duplicate ID with identical content returns its original result while retained. Reject conflicting reuse. Cap queued rows and bytes per session.
- Fetch only the authenticated recipient's live messages for the current negotiation after its last processed sequence. Sort ascending, limit page size and bytes and return the last delivered cursor. Use idempotent consumers. If necessary messages expire, fail negotiation and restart safely.
- Expiry denies access at read and write time even if cleanup never runs. Reap expired signals and terminal sessions in small indexed batches, rechecking eligibility under lock. Bound cascades with the queue cap. Repeat runs must be safe. Track deletion lag without logging payloads. [Cleanup options](TECHNICAL_RISKS.md#hosting-and-cleanup) address periods with no traffic.
