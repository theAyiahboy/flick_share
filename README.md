# Flick Share

**Select. Shake. Share.**

Flick Share aims to move files between two browsers without accounts, cables or permanent cloud storage. The first journey pairs a phone with a laptop, then lets the sender tap **Send** or deliberately shake the phone. The recipient chooses whether to accept.

**Phase 1 · Application foundation · 29 December 2026.** Django serves a branded development page at `/`. It uses a shared layout, local assets and compiled Tailwind CSS. Pairing, file transfers and shake detection are future features. The [progress tracker](docs/PROJECT_PROGRESS.md) records the checks and remaining approvals.

> **Security action required.** The tracked `.env.example` at `14ae569` contains credentials matching the local configuration at inspection. Do not copy, print or distribute it. The configured local database role also has superuser privileges. Keep development on loopback. See [incident and recovery](docs/SECURITY_AND_PRIVACY.md#phase-0-finding).

## Run locally on Windows

Use PowerShell from the repository root. The existing checkout has Python 3.14.6 in `.venv`, Node 24.21.0, npm 11.19.0 and local PostgreSQL 18.6. The commands below assume the private settings and local service are in place.

```powershell
npm.cmd run build
.\.venv\Scripts\python.exe -B manage.py check
.\.venv\Scripts\python.exe -B manage.py runserver 127.0.0.1:8000
```

Open [Flick Share locally](http://127.0.0.1:8000/) and expect “Select. Shake. Share.” and an “In development” notice. Use Ctrl+C to stop Django. For live CSS rebuilding, run `npm.cmd run watch` in another terminal while editing templates. Django is the only web server.

### Setting up another checkout

1. Start from the complete Phase 1 working tree, including both npm manifests. These were already untracked at onboarding and must be included in a future approved commit.
2. In a fresh checkout use `py -3.14 -m venv .venv`, `.\.venv\Scripts\python.exe -m pip install -r requirements.txt` and `npm.cmd ci`. Skip these steps when dependencies are already installed.
3. Provision a local PostgreSQL database and scoped role. Supply a fresh `SECRET_KEY`, local-only `DEBUG` and `ALLOWED_HOSTS`, and `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST` and `DB_PORT` privately. The project uses `flick_share_db` and `flick_share_user` locally. Use `localhost,127.0.0.1` for loopback hosts and enable debug only for local development. Never reuse the tracked example's credentials.
4. Confirm the database target before initialization. Inspect `manage.py showmigrations --list` using the virtual environment. On a newly provisioned development database only, review the migration plan and apply approved migrations before running the commands above. The verified local database already has all 18 Django migrations.

## What is here

| Path | Current role |
| --- | --- |
| `manage.py`, `config/` | Django configuration, project URLs, WSGI and ASGI. Existing Django admin remains at `/admin/`. |
| `core/urls.py`, `core/views.py` | Named route `core:home` renders the development page for GET and HEAD without a database query. |
| `templates/` | `base.html` provides the document, title and content blocks, stylesheet and skip link. `components/header.html` and `core/home.html` provide the shared header and first page. |
| `assets/css/input.css`, `static/` | Tailwind v4 scans the project templates and builds `static/css/app.css`. Local SVGs are source assets. Generated CSS and collected `staticfiles/` are ignored by Git. |
| `package.json`, `package-lock.json` | Existing Tailwind CSS and CLI locked at 4.3.5. Build, watch and CSS test scripts use the local installation. |
| `requirements.txt` | Seven pinned packages, including Django 6.1.4, Psycopg 3.3.11 and python-dotenv 1.2.5. |
| `core/tests.py`, `tests/css.test.cjs` | Django route, template, CSRF, static, PostgreSQL and Node CSS checks. |
| `pairing/`, `signaling/` | Registered Django app scaffolds. No product models, migrations or endpoints yet. |

The [Phase 0 inspection](docs/PROJECT_PROGRESS.md#automated-and-inspection-evidence) records the original scaffold at `14ae569`. The three project apps had empty migration packages and no implemented views or tests. Only admin was routed. Shared templates, static assets and the CSS pipeline arrived in Phase 1.

## Verify the foundation

Stop the watcher before running the build tests. Confirm Django's separate test database is reserved for this project before reusing it. The [verification guide](docs/TESTING_STRATEGY.md#phase-1-foundation) includes database checks and expected results.

```powershell
npm.cmd test
.\.venv\Scripts\python.exe -B manage.py test --keepdb --verbosity 2
```

Expect two CSS tests and six Django tests. The PostgreSQL test uses `test_flick_share_db`. The development server and tests do not establish production readiness.

## Project guide

| For | Read |
| --- | --- |
| Scope and user journeys | [Product requirements](docs/PRODUCT_REQUIREMENTS.md) and [UI/UX guidelines](docs/UI_UX_GUIDELINES.md) |
| Design and tradeoffs | [System architecture](docs/SYSTEM_ARCHITECTURE.md), [database design](docs/DATABASE_DESIGN.md) and [technical risks](docs/TECHNICAL_RISKS.md) |
| Safeguards | [Security and privacy](docs/SECURITY_AND_PRIVACY.md) and [testing strategy](docs/TESTING_STRATEGY.md) |
| Delivery | [Engineering rules](AGENTS.md), [roadmap](docs/DEVELOPMENT_ROADMAP.md) and [project progress](docs/PROJECT_PROGRESS.md) |

Each phase needs explicit human approval. Phase 2 has not started.
