# Development roadmap

Flick Share advances one explicitly approved phase at a time. This is the scope plan. The [progress tracker](PROJECT_PROGRESS.md) is the working checklist and evidence record. The [testing strategy](TESTING_STRATEGY.md) defines reproducible checks and [technical risks](TECHNICAL_RISKS.md) lists decisions requiring human input.

| Phase | Objective and delivery boundary | Acceptance gate |
| --- | --- | --- |
| 0 · Onboarding | Inspect existing files, environment, database and Git. Record scope, risks, engineering rules and verification. Documentation only. | Complete. The owner accepted the documented baseline with the credential finding open as an explicit exception. |
| 1 · Foundation | Review configuration, npm manifests and CSS build. Connect template and static discovery, routes and a reusable layout. Add initial Django tests. | Automated checks passed. The build produces discoverable CSS, Django renders the base page and PostgreSQL tests run in isolation. Human review pending. |
| 2 · UI/UX | Implement the responsive design system, navigation, reusable screens, themes and accessible states. | Accepted by the developer. Physical-device coverage remains pending. |
| 3 · Secure pairing | Review schema, migrations and QR approach. Implement two roles, one-use invitations, authorization, limits, expiry and cleanup. | Both methods checked on loopback. Local security remediation verified. Manual code entry and approval passed on iPhone Safari and a Windows laptop. Physical QR pairing remains open. |
| 4 · WebRTC | Authorized bounded signaling, ordered offer/answer and ICE delivery, optional STUN and a verified control channel. | Real bidirectional tests acknowledged in desktop browsers and between iPhone Safari and Windows. [Phase 4 report](PHASE_4_REPORT.md). Phase 5 requires approval. |
| 5 · Transfer | Extend local selection with file handles, consent, chunking, flow control, progress, cancellation, reconstruction, checksums and saving. Benchmark transfer performance. | P3–P6 demonstrated for single and multiple files with independently verified downloads and negative cases. |
| 6 · Safe motion | Investigate intentional flicks and held-phone throws alongside shaking. Integrate explicit permission, deliberate gesture detection, configurable sensitivity, debounce, cooldown and manual fallback. | P7 demonstrated on physical smartphones including denial, accidental movement and duplicate prevention. |
| 7 · Experience | Complete settings, optional history, accessible notifications, connection feedback, error recovery and help. | P8–P10 demonstrated with local data controls, accessibility checks and actionable recovery. |
| 8 · Security and reliability | Review and strengthen controls already introduced, rate limits, validation, expiry, cleanup, interruptions, privacy and resource lifetimes. | Reproducible negative and resilience checks, documented residual risks and no unresolved release-blocking findings. |
| 9 · System testing | Execute integrated backend, JavaScript, PostgreSQL, security, network, performance, accessibility and device trials. Repeat transfer benchmarks on the release candidate. | Human acceptance on the agreed matrix, supported limits measured, failures fixed and retested or explicitly dispositioned. |
| 10 · Deployment | Recheck Vercel and Neon compatibility, configure production secrets and static assets, plan approved migrations, verify HTTPS and release. | Production pairing, WebRTC and verified smartphone transfer demonstrated, deployment limits recorded and rollback ready. |

P1–P10 refer to [product acceptance requirements](PRODUCT_REQUIREMENTS.md#observable-acceptance-requirements). Security, privacy, accessibility and tests apply from the phase that introduces a feature. Later reviews extend earlier evidence.

## Signature throw and catch milestones

Phase 3 records the requirement only. Phase 4 should provide a real authorized WebRTC control path. Phase 5 should define offer, acceptance, animation cues, byte progress, cancellation, failure and verified completion events. Receiver consent must precede payload. Phase 6 should compare safe, grip-retained flicks, throws and shaking with manual Send, without inferring relative location. Phase 7 should coordinate tangible card acceleration, rotation, departure, arrival, landing and settling on actual events. Include reduced-motion, nonanimated, optional sound and supported haptic alternatives. Phase 9 should test slow arrivals, verification failure, interruptions and throughput with and without effects.

## Dedicated transfer benchmarks · Phases 5 and 9

These are **provisional engineering targets** for suitable local networks. No speed was measured or achieved in Phase 2. Aim initially for **5 MB/s**, prefer **20 MB/s or higher** and treat **50 MB/s or higher** as a stretch target. Use decimal bytes and report actual results even when below target.

- In Phase 5 establish a repeatable protocol baseline using 1 MB, 10 MB, 100 MB and 500 MB files and, only where browser memory limits permit, 1 GB. Start small, respect measured limits, repeat trials and document skipped sizes and reasons.
- In Phase 9 repeat on the agreed browser and physical-device matrix with representative local Wi-Fi, constrained links and different networks. Separate direct and relayed results if a relay is configured. Record versions, sender and receiver hardware, route, network type and connection conditions.
- For every run record actual payload bytes, elapsed transfer duration, verified bytes per second, acceptance-to-verification duration, integrity comparison and peak memory on each peer where measurable. Separate connection setup, waiting for acceptance, transfer, verification and save time. Report failures and interruptions alongside successful trials. Never use preview numbers as measurements.

## Close each phase

1. Identify objectives, files, dependencies, risks and approval boundaries. Preserve the working baseline.
2. Complete only authorized tasks. Update design decisions and tests alongside changes. Record expected command output and actual results, including database and security checks when relevant.
3. Provide a repeatable human walkthrough, known limitations, unresolved issues and explicit acceptance criteria. Link evidence and any available commit in the tracker.
4. Report the working tree, changed files, verification and next proposed scope. Wait for human approval. A completed phase never starts its successor automatically.
