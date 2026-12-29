# Working on Flick Share

Read [the current evidence](docs/PROJECT_PROGRESS.md) and [phase boundaries](docs/DEVELOPMENT_ROADMAP.md) before editing. Check the user's latest authorization, branch, working tree, relevant code and existing tests. Preserve unrelated and untracked work. A proposed design, checklist or passing test never grants approval to start a phase.

## Scope and safety

- Work only in the explicitly authorized phase. Stop at its report and wait for human approval. Phase 0 covers inspection, non-destructive verification and documentation only. During Phase 0 leave code, packages, settings, migrations, data, environment files and Git history untouched.
- Never print `.env`, dump settings or include secrets in logs, diffs, screenshots, tests or commits. Treat example files and remote URLs as potentially sensitive. See the [open credential finding](docs/SECURITY_AND_PRIVACY.md#phase-0-finding). Report affected names and locations only.
- Never delete databases or user data, run destructive migrations, rewrite history, commit or push without explicit authorization for that action. Review migration effects before applying any change. Preserve PostgreSQL authentication, Django CSRF and endpoint authorization.
- Keep changes small, readable and relevant. Follow Django conventions and accessible HTML practices. Explain architectural changes and the purpose of any proposed dependency. Obtain approval before changing scope or stack.

## Product boundaries

- Keep one Django project, `config`, with `core` for shared pages, `pairing` for session authorization and `signaling` for bounded HTTP negotiation. Use PostgreSQL via Psycopg 3, python-dotenv locally, Django templates, Tailwind v4 CLI and modular vanilla JavaScript. Django serves pages and endpoints. A CSS watcher is optional.
- Keep file bytes and transfer manifests in the browsers. Require authorization, an open WebRTC data channel, explicit receiver acceptance before payload and verified integrity before success. Offer manual Send independently of motion. Treat peer input as untrusted.
- Respect [the scope exclusions](docs/PRODUCT_REQUIREMENTS.md#scope-limits). Add files when needed. Avoid placeholder modules and controls that claim unfinished behavior. Vercel and Neon are deployment targets subject to Phase 10 validation.

## Evidence and handoff

1. Use the existing Windows virtual environment. Follow the [verification guide](docs/TESTING_STRATEGY.md). Add tests for implemented behavior and run relevant checks. Use an isolated test PostgreSQL database for database tests. Stop if isolation is uncertain.
2. Record exact commands, outcomes, failures, skipped or blocked checks, limitations and manual steps. Distinguish a clean system check, zero tests, automated coverage, browser evidence and physical-device evidence. Never weaken a control to obtain a pass.
3. Update the corresponding docs and [tracker](docs/PROJECT_PROGRESS.md). Mark `[x]` only with evidence. Keep unverified work open with an explicit status and next action.
4. Report changed files, significant decisions, verification, remaining risks, human checks, Git status and proposed commit message. Leave the next phase pending until expressly authorized.
