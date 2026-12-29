# Development roadmap

Flick Share advances one explicitly approved phase at a time. This is the scope plan. The [progress tracker](PROJECT_PROGRESS.md) is the working checklist and evidence record. The [testing strategy](TESTING_STRATEGY.md) defines reproducible checks and [technical risks](TECHNICAL_RISKS.md) lists decisions requiring human input.

| Phase | Objective and delivery boundary | Acceptance gate |
| --- | --- | --- |
| 0 · Onboarding | Inspect existing files, environment, database and Git. Record scope, risks, engineering rules and verification. Documentation only. | Complete. The owner accepted the documented baseline with the credential finding open as an explicit exception. |
| 1 · Foundation | Review configuration, npm manifests and CSS build. Connect template and static discovery, routes and a reusable layout. Add initial Django tests. | Automated checks passed. The build produces discoverable CSS, Django renders the base page and PostgreSQL tests run in isolation. Human review pending. |
| 2 · UI/UX | Implement the responsive design system, navigation, reusable screens, themes and accessible states. | All 14 screens or states are reviewable on mobile and desktop. Unavailable actions are clearly identified. |
| 3 · Secure pairing | Review schema, migrations and QR approach. Implement two roles, one-use invitations, authorization, limits, expiry and cleanup. | P1 works by both entry methods, including concurrent redemption, misuse and expiration tests. |
| 4 · WebRTC | Add authorized bounded signaling, ordered offer/answer and ICE delivery, STUN and peer/channel lifecycle. | P2 demonstrated in two browsers with a real data-channel exchange, truthful readiness and bounded failure. |
| 5 · Transfer | Implement selection, manifest consent, chunking, flow control, progress, cancellation, reconstruction, checksums and saving. | P3–P6 demonstrated for single and multiple files with independently verified downloads and negative cases. |
| 6 · Shake | Integrate permission, deliberate gesture detection, configurable sensitivity, debounce, cooldown and manual fallback. | P7 demonstrated on physical smartphones including denial, accidental movement and duplicate prevention. |
| 7 · Experience | Complete settings, optional history, accessible notifications, connection feedback, error recovery and help. | P8–P10 demonstrated with local data controls, accessibility checks and actionable recovery. |
| 8 · Security and reliability | Review and strengthen controls already introduced, rate limits, validation, expiry, cleanup, interruptions, privacy and resource lifetimes. | Reproducible negative and resilience checks, documented residual risks and no unresolved release-blocking findings. |
| 9 · System testing | Execute integrated backend, JavaScript, PostgreSQL, security, network, performance, accessibility and device trials. | Human acceptance on the agreed matrix, supported limits measured, failures fixed and retested or explicitly dispositioned. |
| 10 · Deployment | Recheck Vercel and Neon compatibility, configure production secrets and static assets, plan approved migrations, verify HTTPS and release. | Production pairing, WebRTC and verified smartphone transfer demonstrated, deployment limits recorded and rollback ready. |

P1–P10 refer to [product acceptance requirements](PRODUCT_REQUIREMENTS.md#observable-acceptance-requirements). Security, privacy, accessibility and tests apply from the phase that introduces a feature. Later reviews extend earlier evidence.

## Close each phase

1. Identify objectives, files, dependencies, risks and approval boundaries. Preserve the working baseline.
2. Complete only authorized tasks. Update design decisions and tests alongside changes. Record expected command output and actual results, including database and security checks when relevant.
3. Provide a repeatable human walkthrough, known limitations, unresolved issues and explicit acceptance criteria. Link evidence and any available commit in the tracker.
4. Report the working tree, changed files, verification and next proposed scope. Wait for human approval. A completed phase never starts its successor automatically.
