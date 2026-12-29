# Security and privacy

## Phase 0 finding

**Open · credential exposure · 29 December 2026.** The tracked `.env.example` at `14ae569` contains nonempty `SECRET_KEY` and `DB_PASSWORD` entries matching both the private file and effective Django settings. At onboarding the local `origin/main` reference pointed to that commit. `.env` itself is ignored and untracked. A targeted scan covered the one locally reachable commit and both local npm manifests. It cannot establish remote visibility, access, reuse, absence of other secrets or misuse.

The owner acknowledged this risk and approved Phase 0 closure on 29 December 2026. Remediation remains open. Treat both credentials as exposed. Do not copy this example or display its contents. Phase 0 did not rotate credentials, edit the template or rewrite history.

1. **Owner action now.** Limit further distribution, check repository visibility and access, identify all environments using either value, and review available access logs privately. Record scope without recording secret values.
2. **Rotate first.** Replace the affected database role password and Django signing key with independent fresh values in each affected environment. Update private configuration consistently and restart affected processes. Revoke old access, invalidate affected sessions or signed artifacts and keep the compromised signing key out of fallbacks. Check the app can reconnect and the old credentials are retired.
3. **Repair the template in separately authorized work.** Use empty credential fields or unmistakable nonfunctional placeholders. Review only redacted results and scan the proposed commit. Recheck [the safe comparisons](TESTING_STRATEGY.md#credential-review). Mismatch alone cannot prove rotation.
4. **Assess remaining copies.** A later edit leaves the original commit intact. Decide separately whether coordinated history cleanup is warranted, including clones, forks and caches. Require explicit approval before any rewrite or force push. Record owner, date, affected systems and closure evidence in the tracker.

Follow [GitHub's credential exposure guidance](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository) and [Django's deployment checklist](https://docs.djangoproject.com/en/stable/howto/deployment/checklist/).

## Phase 1 database privilege review

A read-only check on 29 December 2026 found that the local application role has both `SUPERUSER` and `CREATEDB`. This increases the impact of the open credential finding. [PostgreSQL role attributes](https://www.postgresql.org/docs/current/role-attributes.html) describe the scope of superuser access. No role, password or authentication policy was changed. The reachability of the database outside this machine was not tested.

During separately approved remediation, review ownership and required grants, plan a non-superuser runtime role, separate test or administrative privileges and verify the application after rotation. Keep the existing finding open until retirement and access controls have evidence.

## Phase 2 recheck · 29 December 2026

**All three prior findings remain open.** Boolean comparisons confirmed both example credentials still match the active configuration. The tracked example remains in the history of `dcc5697`. The local database role still reports superuser and database creation privileges. The deployment check still reports the six diagnostics below. Promptly rotate both exposed values and move to a least-privilege runtime role in separately authorized work. No secrets, authentication, privileges or history were changed in this phase.

The UI renders names as isolated text, strips direction overrides and derives file icons from a small allowlist. File objects are used for metadata only. The picker resets after selection. The browser never sends a selected file, its name or its size to a server. Names remain visible to anyone viewing the screen until cleared or the page is left. Use non-sensitive files when taking screenshots. The only application storage key is `flick-share.theme`. No telemetry, remote fonts, QR generator or sensor request is installed.

The pairing input is an unsubmitted demonstration. Never enter real credentials. The isolated example route labels all sample states. SVGs, styles and JavaScript are served locally. Testing found no unexpected page requests. Future transfer phases must independently validate metadata received from peers and enforce authorization.

## Current controls and gaps

Environment loading and Django security, CSRF and clickjacking middleware are present. All seven public UI views accept GET and HEAD. Tests cover method rejection and Django's CSRF rejection for an unsafe request without a token. Pairing and signaling endpoints do not exist yet. The local `check --deploy` failed with `mail.E001` for the console backend. It also reported missing HSTS (`W004`), HTTPS redirect (`W008`), secure session and CSRF cookies (`W012`, `W016`) and active debug mode (`W018`). No production settings were tested.

## Pairing and access

The following are design requirements for future phases.

- Use random, unguessable session IDs and independent high-entropy participant tokens. Store only server-side verifiers. Prefer a same-origin Secure, HttpOnly, SameSite cookie for participant authorization with a reviewed session scope. Resolve concurrent tabs and expiry explicitly. Keep participant secrets out of URLs, browser history, JavaScript storage and analytics.
- Make QR invitations one-time and short-lived. Consider a [URL fragment](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment) for the invitation secret, remove it from the visible URL immediately and redeem via CSRF-protected POST. Avoid third-party scripts and link previews containing credentials. A copied QR can be redeemed by its holder before the intended phone.
- Manual codes are convenient, guessable and observable. Limit their lifetime and attempts, consume both entry methods together and throttle creation, guesses and joins by source, session where known and aggregate traffic. Use atomic shared counters across instances, with short retention and reviewed privacy impact. A per-process cache or session-only counter cannot cover unknown codes. Bound lockouts, support fresh invitations and use a generic unavailable response for strangers.
- Present the peer label as self-reported. Consider receiver confirmation of a new peer or a cross-device comparison before trusting a pairing. WebRTC encrypts transport. It cannot establish the intended human's identity by itself. Keep transfer acceptance separate from joining. See [WebRTC security architecture](https://www.rfc-editor.org/rfc/rfc8827.html).
- Deny by default. Check membership, role, session lifetime and target object for every request, including polling, retry and close. Derive sender and recipient from the authorized pair. Enforce [transactional constraints](DATABASE_DESIGN.md) and test cross-session isolation. Follow OWASP guidance on [authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html), [throttling](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html) and [session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).

## HTTP, browser and file boundaries

- Require production HTTPS and a strict host and origin allowlist. Disable debug, review trusted proxy handling, redirect HTTP, secure cookies and stage HSTS only after TLS coverage is proven. Review CSP, framing protection, referrer policy, MIME sniffing protection and permissions policy. Avoid caching sensitive responses.
- Keep GET reads safe. Retain Django CSRF middleware, use form tokens or the same-origin `X-CSRFToken` header for unsafe requests, and test rejected requests. See [Django CSRF guidance](https://docs.djangoproject.com/en/stable/howto/csrf/).
- Bound HTTP bodies, types, schema, nesting, lengths and request rates. Permit only required signaling data. Reject arbitrary blobs, upload fields and file metadata in these endpoints. A malicious client can submit arbitrary input, so validate before persistence. Never log request bodies, codes, QR URLs, cookies, tokens, passwords, SDP or ICE data. Redact proxy, platform and error logs too. See [OWASP logging guidance](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html).
- Treat labels, file names, MIME types, lengths, local records and control frames as untrusted. Use escaped templates and text nodes. Reject invalid counts and sizes, strip paths and unsafe filename characters for saving and disambiguate collisions. Never interpret received HTML or auto-open files. Require consent, byte checks and checksum verification. A matching checksum cannot make malicious content safe.

## What users should know

Explain before pairing that the app temporarily handles device labels, identifiers and network negotiation details. Peers and connection services may learn network addresses. An optional TURN operator can observe traffic timing and volume while relaying encrypted traffic. Disclose the approved providers and retention windows before launch. Keep file contents and file lists on the channel. Limit server data by expiry and [bounded deletion](TECHNICAL_RISKS.md#hosting-and-cleanup).

Propose history off by default. Warn that file names can reveal sensitive information to people using the same browser. Store only selected preferences and optional history metadata, provide deletion and handle storage denial. Never store file contents, tokens or sensor readings in LocalStorage. Process motion locally while armed. See [OWASP browser storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html).
