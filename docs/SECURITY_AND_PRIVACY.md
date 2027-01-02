# Security and privacy

## Phase 3 remediation

**29 December 2026 · Local remediation verified. Ready for controlled private LAN testing.** All values in the working copy of `.env.example` are blank. The private Django signing key was regenerated from 64 random bytes. A fresh Django process loaded the new key with no fallbacks. The independent pairing key was preserved. Both private files remain ignored and untracked. Restart existing Django processes after changing configuration. Signed artifacts from the old key can no longer be verified. Expect to sign in again. No database records need to be deleted.

The operator confirmed PostgreSQL password rotation. Fresh password-authenticated connections to both local databases now use a value that differs from the historical example. The login has no `SUPERUSER`, `CREATEDB`, `CREATEROLE`, `REPLICATION`, `BYPASSRLS` or role memberships. It retains access to all 13 public tables and 9 sequences in each database. Django successfully created and altered an empty probe table in a transaction in the isolated test database. Rollback removed the probe. The development database was only inspected. All 54 existing tests and four additional offline checks passed. The physical device trial remains pending.

The steps below are a reference for future rotations. **No further rotation is needed for this checkout.** Recheck access and reuse elsewhere. The historical copy still exists.

### Administrator steps on Windows

Stop local Django servers and close application database connections first. Use a private PowerShell window on the verified PostgreSQL 18 host. Leave database ownership, authentication rules, data, CSRF and Windows Firewall intact.

**Guided option.** Run the following from the project root. For a dry run append `-WhatIf`. The script checks the installed tools and database owners, calls psql to apply the role restrictions and prompt for the new password, then launches the local helper. Use the existing **postgres administrator** password once, then enter the same **new flick_share_user** password three times at separate hidden prompts. Choose a fresh password in a password manager. Stop on errors.

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\Update-LocalDatabaseRole.ps1
```

**Manual alternative.** Follow these steps only if you did not already complete the guided procedure.

```powershell
Set-Location 'C:\Users\Vanni\Desktop\Projects\flick_share'
& 'C:\Program Files\PostgreSQL\18\bin\psql.exe' -X -W -h 127.0.0.1 -p 5432 -U postgres -d postgres
```

The first hidden prompt takes the current **postgres administrator password**. At the psql prompt, run each line separately. Stop on any error.

```sql
ALTER ROLE flick_share_user NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS LOGIN;
SET password_encryption = 'scram-sha-256';
\password flick_share_user
\q
```

At `\password` enter a **new flick_share_user password** twice. Generate a unique password in a password manager. A random 32-character or longer alphanumeric value avoids dotenv quoting issues. The [psql password command](https://www.postgresql.org/docs/18/app-psql.html) sends a verifier to PostgreSQL. Never put passwords in SQL, shell arguments, chat or screenshots. The encryption setting applies to this administrator session. The [role attributes](https://www.postgresql.org/docs/18/role-attributes.html) apply across this PostgreSQL cluster. Review any unexpected connections with the administrator. Rotation alone does not terminate existing sessions.

After `\q` run the following in PowerShell. Use the **same new flick_share_user password** at its hidden prompt.

```powershell
.\.venv\Scripts\python.exe -B .\scripts\sync_db_password.py
```

The helper requires an interactive terminal and an ignored local file. It checks password authentication, database, login and reduced role attributes through a read-only connection. It replaces only `DB_PASSWORD` in `.env` after verification. If sync fails, check the role flags and credentials locally, then rerun the helper. Never restore the exposed password. Confirm success without disclosing values. Complete the [verification sequence](TESTING_STRATEGY.md#remediation-checks) before LAN use.

### Development and test privileges

The local role owns `flick_share_db`, `test_flick_share_db` and their existing public tables and sequences. Both public schemas belong to `pg_database_owner`. These rights support schema migrations without cluster administration. No blanket grants or ownership transfers are required. This remains a local development owner with DDL access. Use a separate migration owner and narrower table and sequence permissions in production.

Use `manage.py test --keepdb --noinput` with the existing `test_flick_share_db`. Django checks for this database before attempting creation. Test data can still be reset. Stop if isolation is uncertain. Only if that database is missing in a new checkout can a separate administrator provision it once with `CREATE DATABASE test_flick_share_db OWNER flick_share_user;`. Never recreate an existing database or grant `CREATEDB` to the app for tests. Keep the development database as `DB_NAME`. Avoid parallel test clones with this arrangement.

### Historical exposure

Both known values occurred in historical `.env.example` blobs in all three locally reachable commits, `14ae569`, `dcc5697` and `e463433`, including the local `origin/main` reference. Neither private dotenv path appeared in reachable history. The scan compared known values in memory. It cannot assess unknown secrets, remote access, other clones, forks, backups or logs.

Keep raw Git patches private. Even the deleted lines of the template diff contain the old values. Review filenames and counts only. After revocation, publish the sanitized template through a separately approved commit. Check for reuse, rotate other affected environments and review access logs, database activity and secret alerts. Assess whether history cleanup is required with the repository owner, including cached views, clones and forks. [GitHub guidance](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository) prioritizes revocation. No rewrite, force push or remote change was made.

### Local and production diagnostics

The normal system check and [Django deployment checks](https://docs.djangoproject.com/en/6.1/howto/deployment/checklist/) have different purposes. The six findings below block production use of the development settings. No checks have been silenced.

| Finding | Development behavior | Before production |
| --- | --- | --- |
| `mail.E001` | Console mail prints messages locally. Pairing sends no mail. | Configure and verify an actual mail backend with private credentials. |
| `security.W004` | HSTS is off for local HTTP. | Verify TLS coverage before staging an HSTS lifetime. Review subdomains and preload separately. |
| `security.W008` | HTTP is reachable locally. | Enforce HTTPS. Verify proxy handling without trusting arbitrary forwarded headers. |
| `security.W012` | Session cookies can work on local HTTP. | Require Secure session cookies over HTTPS. |
| `security.W016` | CSRF cookies can work on local HTTP. Middleware remains active. | Require Secure CSRF cookies and keep origin checks. |
| `security.W018` | Debug is enabled for loopback development. | Disable debug before network use. Verify generic error pages and redacted logs. |

For the phone trial, follow the [restricted private LAN procedure](TESTING_STRATEGY.md#trusted-lan-procedure). The optional Windows launcher requires explicit consent to trust the whole selected home subnet. It requests elevation only for a temporary Private-profile firewall rule and profile changes. The laptop server runs unelevated and excludes the admin route. Switching a profile to Private can activate other existing Private rules. Check cleanup after interruption. Prefer a single-phone rule on shared networks. HTTP provides no transport confidentiality. Use synthetic data and avoid admin login. Public deployment and provider configuration remain outside Phase 3.

## Phase 0 finding

**Historical baseline · 29 December 2026.** At onboarding, the tracked `.env.example` at `14ae569` contained nonempty `SECRET_KEY` and `DB_PASSWORD` entries matching the private file and effective Django settings. The local `origin/main` reference then pointed to that commit. `.env` itself was ignored and untracked. See [current remediation](#phase-3-remediation).

The owner acknowledged this risk and approved Phase 0 closure on 29 December 2026. Local remediation was completed in Phase 3. Treat historical copies as exposed. Do not copy or display the historical template. Phase 0 did not rotate credentials, edit the template or rewrite history.

1. **Owner action now.** Limit further distribution, check repository visibility and access, identify all environments using either value, and review available access logs privately. Record scope without recording secret values.
2. **Rotate first.** Replace the affected database role password and Django signing key with independent fresh values in each affected environment. Update private configuration consistently and restart affected processes. Revoke old access, invalidate affected sessions or signed artifacts and keep the compromised signing key out of fallbacks. Check the app can reconnect and the old credentials are retired.
3. **Protect the template.** Use empty credential fields or unmistakable nonfunctional placeholders. Review only redacted results and scan the proposed commit. Recheck [the safe comparisons](TESTING_STRATEGY.md#credential-review). Mismatch alone cannot prove rotation.
4. **Assess remaining copies.** A later edit leaves the original commit intact. Decide separately whether coordinated history cleanup is warranted, including clones, forks and caches. Require explicit approval before any rewrite or force push. Record owner, date, affected systems and closure evidence in the tracker.

Follow [GitHub's credential exposure guidance](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository) and [Django's deployment checklist](https://docs.djangoproject.com/en/stable/howto/deployment/checklist/).

## Phase 1 database privilege review

A read-only check on 29 December 2026 found that the local application role has both `SUPERUSER` and `CREATEDB`. This increases the impact of the open credential finding. [PostgreSQL role attributes](https://www.postgresql.org/docs/current/role-attributes.html) describe the scope of superuser access. No role, password or authentication policy was changed. The reachability of the database outside this machine was not tested.

The [Phase 3 ownership review](#development-and-test-privileges) records the local privilege changes and the separate administrator responsibility for provisioning.

## Phase 2 recheck · 29 December 2026

**At Phase 2, all three prior findings were open.** Boolean comparisons confirmed both example credentials still match the active configuration. The tracked example remains in the history of `dcc5697`. The local database role still reports superuser and database creation privileges. The deployment check still reports the six diagnostics below. The later remediation is recorded above. No secrets, authentication, privileges or history were changed in this phase.

The UI renders names as isolated text, strips direction overrides and derives file icons from a small allowlist. File objects are used for metadata only. The picker resets after selection. The browser never sends a selected file, its name or its size to a server. Names remain visible to anyone viewing the screen until cleared or the page is left. Use non-sensitive files when taking screenshots. The only application storage key is `flick-share.theme`. No telemetry, remote fonts, QR generator or sensor request is installed.

The pairing input is an unsubmitted demonstration. Never enter real credentials. The isolated example route labels all sample states. SVGs, styles and JavaScript are served locally. Testing found no unexpected page requests. Future transfer phases must independently validate metadata received from peers and enforce authorization.

## Phase 3 checkpoint

**Initial checkpoint.** Before the focused remediation, the effective Django key and database password matched the tracked example and the local role had elevated privileges. See [current remediation](#phase-3-remediation) for the latest evidence and network decision.

Use a fresh, independent 32-byte random key for the [pairing HMACs](PAIRING_API.md#invitation-and-lifecycle). The [local setup](../README.md#setting-up-another-checkout) uses ignored `.env.pairing`. Environment variables take precedence. All instances must share this key through private configuration. Missing, short or Django-key reuse configurations fail closed. Rotation invalidates active credentials and changes counter keys. Coordinate a quiescent restart and allow stranded rows to expire. Never publish environment files, cookies, screenshots of active invitations or raw request logs.

## Current controls and gaps

Environment loading and Django security, CSRF and clickjacking middleware are present. All seven public UI views accept GET and HEAD. Tests cover method rejection and Django's CSRF rejection for an unsafe request without a token. Pairing now uses POST and Django CSRF. Signaling remains unimplemented. The local `check --deploy` failed with `mail.E001` for the console backend. It also reported missing HSTS (`W004`), HTTPS redirect (`W008`), secure session and CSRF cookies (`W012`, `W016`) and active debug mode (`W018`). No production settings were tested.

## Pairing and access

The [pairing contract](PAIRING_API.md) describes implemented controls. QR and code are consumed at the first claim. Approval, rejection and role checks are mandatory. The pairing API permits local sources by default and requires an explicit private host and host allowlist for LAN use. This gate cannot protect other Django routes or replace Windows Firewall. Never forward the development port. Private HTTP still exposes requests to network observers. Do not assume a device name proves identity.

The browser stores participant authorization only in a host-only HttpOnly Strict cookie scoped to pairing, secure over HTTPS. Deny active permissions immediately on closure. Terminal outcomes remain available until cleanup. Polls and member actions currently lack independent request budgets. Review trusted proxies, TLS, site-wide request limits, body limits at ingress, debug and logging configuration before deployment. The following requirements also guide later reviews.

- Use random, unguessable session IDs and independent high-entropy participant tokens. Store only server-side verifiers. Prefer a same-origin Secure, HttpOnly, SameSite cookie for participant authorization with a reviewed session scope. Resolve concurrent tabs and expiry explicitly. Keep participant secrets out of URLs, browser history, JavaScript storage and analytics.
- Make QR invitations one-time and short-lived. Use a [URL fragment](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment) for the invitation secret, remove it from the visible URL immediately and redeem via CSRF-protected POST. Avoid third-party scripts and link previews containing credentials. A copied QR can be redeemed by its holder before the intended phone.
- Manual codes are convenient, guessable and observable. Limit their lifetime and attempts, consume both entry methods together and throttle creation, guesses and joins by source, session where known and aggregate traffic. Use atomic shared counters across instances, with short retention and reviewed privacy impact. A per-process cache or session-only counter cannot cover unknown codes. Bound lockouts, support fresh invitations and use a generic unavailable response for strangers.
- Present the peer label as self-reported. Require the receiver to verify the applicant in person before approval. WebRTC encrypts transport. It cannot establish the intended human's identity by itself. Keep transfer acceptance separate from joining. See [WebRTC security architecture](https://www.rfc-editor.org/rfc/rfc8827.html).
- Deny by default. Check membership, role, session lifetime and target object for every request, including polling, retry and close. Derive sender and recipient from the authorized pair. Enforce [transactional constraints](DATABASE_DESIGN.md) and test cross-session isolation. Follow OWASP guidance on [authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html), [throttling](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html) and [session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).

### Phase 4 peer security

The existing HttpOnly cookie remains limited to `/api/pairing/`. [Signaling](SIGNALING_API.md) checks origin, CSRF, network, both active participants, session state, expiry, generation and role. It derives destinations, bounds queues and uses shared PostgreSQL rate limits. The database necessarily stores ephemeral SDP and candidate content. Treat them as sensitive network metadata. Restrict operator access, backups and error reporting. Never log signaling bodies, cookies or raw peer frames. No permanent TURN credentials are configured.

WebRTC encrypts the control transport. Trust in the other device still depends on the approved participant, the authentic signaling path and an uncompromised browser. The two-way [handshake](COMMUNICATION_PROTOCOL.md) detects mismatched context. A hostile party able to rewrite HTTP pages or signaling could substitute its own code or fingerprint. The home HTTP launcher is limited to trusted local tests. For stronger assurance serve HTTPS with a browser-trusted certificate for the exact allowed host, retain same-origin CSRF and cookie checks, and never bypass certificate warnings. No deployment is authorized.

### Windows home pairing

Use the [time-limited launcher](TESTING_STRATEGY.md#windows-home-wi-fi-launcher) only on a trusted home network. Other devices in the approved subnet can reach the page. HTTP is unencrypted. Keep codes private and check the requesting device in person before accepting. The server remains bound to one address and the firewall exception applies only to the selected Python program, Private interface, address, subnet and TCP port 8001.

If the profile or address disappears, the guard disables its temporary rule while waiting. A changed profile is blocked while Windows identifies the network and a persistent mismatch ends the trial. Resumption requires the original profile identity, Private category, adapter, IP and prefix. The deadline does not move. The rule is removed before the guard attempts to restore the previous profile category. A lost connection can delay or prevent category restoration. Verify the profile and rule after an interruption. The app reconciles membership after a failed join and never retries a join or approval on its own.

### In-app QR scanning

Opening Scan QR code displays a Flick Share confirmation every time. No video request or photo capture starts until the user chooses the camera action. Not now returns to manual entry. This choice is separate from the browser’s [camera permissions](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia), which may persist on secure origins. The page cannot force a new system prompt.

On local HTTP, a [capture input](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/capture) or image picker supplies a photo. The system camera can show a moving preview while the page receives only a confirmed image. The phone may save a copy. Treat any such image as a private invitation.

The browser decodes the selected photo or camera frames in a local worker, with an in-page fallback if the worker cannot load. The app does not upload those pixels, save them in browser storage or put the photo into the file list. The scanner stops media tracks, terminates decoding and revokes temporary object URLs on completion, cancellation, timeout or page exit. An unrelated URL, mismatched host or port, malformed token, or unexpected path is rejected without navigation. The user still confirms the request and the server enforces validity and receiver consent.

## HTTP, browser and file boundaries

- Require production HTTPS and a strict host and origin allowlist. Disable debug, review trusted proxy handling, redirect HTTP, secure cookies and stage HSTS only after TLS coverage is proven. Review CSP, framing protection, referrer policy, MIME sniffing protection and permissions policy. Avoid caching sensitive responses.
- Keep GET reads safe. Retain Django CSRF middleware, use form tokens or the same-origin `X-CSRFToken` header for unsafe requests, and test rejected requests. See [Django CSRF guidance](https://docs.djangoproject.com/en/stable/howto/csrf/).
- Bound HTTP bodies, types, schema, nesting, lengths and request rates. Permit only required signaling data. Reject arbitrary blobs, upload fields and file metadata in these endpoints. A malicious client can submit arbitrary input, so validate before persistence. Never log request bodies, codes, QR URLs, cookies, tokens, passwords, SDP or ICE data. Redact proxy, platform and error logs too. See [OWASP logging guidance](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html).
- Treat labels, file names, MIME types, lengths, local records and control frames as untrusted. Use escaped templates and text nodes. Reject invalid counts and sizes, strip paths and unsafe filename characters for saving and disambiguate collisions. Never interpret received HTML or auto-open files. Require consent, byte checks and checksum verification. A matching checksum cannot make malicious content safe.

## Phase 5 transfer safeguards

Every [offer](FILE_TRANSFER_PROTOCOL.md) requires authorization for the exact batch. Review mode asks each time. Automatic mode requires a prior receiver decision bound to the current participant, session and channel. Check schema, names, count, bytes, sequence and deadlines on both paths. Abort on authorization loss. Never resume an offset. Transport resources remain a concern with hostile peers.

File metadata, digests and bytes stay between browsers. No automatic opening or preview. Downloads use sanitized names and an opaque Blob. Verify SHA-256 before offering a download. A matching hash cannot detect malware or prove who sent a file. Closing or clearing releases page references. Downloads and browser-managed cache or disk artifacts may remain on the device.

### Development Wi-Fi

The [Windows launcher](TESTING_STRATEGY.md#windows-home-wi-fi-launcher) keeps debug off, excludes admin and scopes the firewall rule to the selected private interface, laptop IPv4 address, local subnet, TCP 8001 and Python program. Manual-stop mode keeps this exposure open until stopped. Other Private-profile rules may activate. HTTP bootstrap and pairing are vulnerable to interception. Only use disposable samples with trusted devices. Stop before changing networks and verify cleanup afterward. Never forward this port to the internet. The production diagnostic and historical credential reviews above still apply.

## What users should know

Explain before pairing that the app temporarily handles device labels, identifiers and network negotiation details. Peers and connection services may learn network addresses. An optional TURN operator can observe traffic timing and volume while relaying encrypted traffic. Disclose the approved providers and retention windows before launch. Keep file contents and file lists on the channel. Limit server data by expiry and [bounded deletion](TECHNICAL_RISKS.md#hosting-and-cleanup).

Propose history off by default. Warn that file names can reveal sensitive information to people using the same browser. Store only selected preferences and optional history metadata, provide deletion and handle storage denial. Never store file contents, tokens or sensor readings in LocalStorage. Process motion locally while armed. See [OWASP browser storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html).

## Automatic receipt and motion

Only enable [visibility](PAIRING_API.md#nearby-devices) on a trusted network. Check the short comparison label in person. Device names are self-reported. The automatic pairing button gives this participant a bounded grant for one channel. It is neither a stored preference nor a general permission to write to disk. Review mode remains available. The receiver charges up to 10 files and one receiver byte allowance across offers. A hidden receiver declines. A fresh channel defaults to review. Clear recovery copies and renew permission only after checking downloads. A malicious authorized sender can consume this allowance. Disconnect to revoke it.

Automatic save requests use verified opaque Blobs and sanitized names. The app never opens files. Examine downloads safely before opening them. Browser download policies remain in force. A digest alone does not establish origin or safety.

The pairing or file picker tap can trigger a native permission prompt. On a supported secure sender, a valid selection with a current receiver grant starts a 45-second motion window automatically. Review mode waits for approval. Users can turn shake off and always use Send. Practice is isolated in Settings. The [gesture design](MOTION_GESTURE_ARCHITECTURE.md) retains only a bounded calibration factor, training flag and user preferences. No raw samples, manifests or paths enter Django. The selected peer receives a bounded presentation description over the control channel. Readings are local in the development view. A valid local HTTPS origin and a separate security review are needed for sensitive use. See [device trust and removal](HTTPS_DEVICE_TESTING.md).
