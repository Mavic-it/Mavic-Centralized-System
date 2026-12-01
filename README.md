# MAVIC Centralized Management System

A modular, multi-company and multi-branch business management system. The repository contains an internal admin/employee portal, a public client reservation frontend, and a shared REST API.

> **Deployment status:** The existing GitHub Actions workflow **validates and builds Docker images only**. It does not deploy to a VPS, publish images, provision PostgreSQL, or run migrations. The current `compose.yml` is a **Phase 1 build-validation configuration**, **not a production-ready hosting stack**.

## Applications and architecture

| Component | Location | Technology | Local port |
| --- | --- | --- | --- |
| Admin / employee portal | `application/web` | Next.js 16, React 19 | 3000 |
| Client booking portal | `application/client-booking` | Next.js 16, React 19 | 3005 |
| REST API | `application/api` | NestJS 12, TypeORM | 4000 |
| Database | External PostgreSQL server | PostgreSQL | 5432 |
| Optional infrastructure | External Redis / SMTP | Redis / mail server | Configurable |

The API serves modules including HR, operations, CRM, inventory, reporting, notifications, security, and work management. Company/branch access and module availability are enforced by application configuration and permissions; do not assume a newly installed company or branch has every module enabled.

```text
Mavic-Centralized-System/
├── application/
│   ├── api/             # NestJS API, migrations, .env.example
│   ├── web/             # Admin and employee portal
│   └── client-booking/  # Public client booking portal
├── docs/                # Technical and feature documentation
├── .github/workflows/   # Build / validation CI
├── compose.yml          # Phase 1 validation stack (NOT production)
├── package.json         # Bun workspace scripts
├── bun.lock
└── package-lock.json
```

## 1. Prerequisites for a new development device

Install:

1. **Git** and a code editor such as VS Code.
2. **Node.js 24 LTS** (Node 24 is used in the documented Docker images). Check with `node --version`.
3. **Bun** (the repository's root workspace scripts use Bun). Check with `bun --version`.
4. **PostgreSQL** on the device or a reachable development database server; `psql` is helpful for administration.
5. Optionally **Redis**, an SMTP account, and **Docker Engine / Docker Desktop**. Local Docker is **not required** for normal Bun development or to run GitHub Actions.

Use an authorized GitHub account if a future version of the repository becomes private.

## 2. Clone and install

In PowerShell, Terminal, or a VS Code terminal:

```bash
git clone https://github.com/Mavic-it/Mavic-Centralized-System.git
cd Mavic-Centralized-System
bun install --frozen-lockfile
```

If installation reports a stale lockfile, investigate changes to `package.json` / `bun.lock` before running an unlocked install. Do not commit incidental lockfile changes.

## 3. Set up PostgreSQL

Connect as a PostgreSQL administrator and run (replace the sample password with a new strong password):

```sql
CREATE USER mspaces_app WITH PASSWORD 'replace_with_a_strong_password';
CREATE DATABASE mspaces_db OWNER mspaces_app;
GRANT ALL PRIVILEGES ON DATABASE mspaces_db TO mspaces_app;
```

For existing deployments with real data, **restore an approved backup instead of initializing an empty database**. Never upload real database dumps or credentials to Git.

## 4. Configure the API environment

Create an untracked local environment file by copying the tracked example:

**PowerShell (Windows):**
```powershell
Copy-Item application/api/.env.example application/api/.env
```

**macOS/Linux:**
```bash
cp application/api/.env.example application/api/.env
```

Edit `application/api/.env`. Minimum local settings (use your own values):

```dotenv
APP_ENV=development
PORT=4000
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=mspaces_app
DB_PASSWORD=replace_with_a_strong_password
DB_DATABASE=mspaces_db
DB_SSL=false
DB_SYNCHRONIZE=false
DB_MIGRATIONS_RUN=true

SESSION_SIGNING_SECRET=replace_with_a_long_random_secret
JWT_ACCESS_SECRET=replace_with_a_different_long_random_secret
JWT_ACCESS_EXPIRES=15m
JWT_REFRESH_SECRET=replace_with_yet_another_long_random_secret
JWT_REFRESH_EXPIRES=7d
PAYMENT_ACCESS_SECRET=replace_with_a_stable_random_secret_at_least_32_characters

FRONTEND_URL=http://localhost:3000
CLIENT_BOOKING_URL=http://localhost:3005
CORS_ORIGINS=http://localhost:3000,http://localhost:3005
LEAVE_ALLOCATION_SCHEDULER_ENABLED=false
```

**Important:**
- Generate cryptographically secure, independent secrets. Example: `openssl rand -base64 48`. Retain secrets securely; rotating session/token secrets can invalidate sessions.
- `DB_SYNCHRONIZE=false` is intentional. The API's TypeORM configuration uses compiled migration files and `DB_MIGRATIONS_RUN=true` on startup. Confirm all migrations complete before using the application.
- Other supported variables (including `SMTP_*`, `DB_SSL_CA_PATH`, `TRUSTED_PROXY_IPS`, `REDIS_*`, payment proof settings, and leave allocation settings) are described in `application/api/.env.example`. Configure only as needed.
- The existing `application/client-booking/.env.example` describes `NEXT_PUBLIC_API_BASE_URL` and `NEXT_PUBLIC_APP_NAME`, but current routing uses the server-side `API_BASE_URL` Next.js rewrite. **Do not put secrets in any `NEXT_PUBLIC_*` variable.**
- Do **not** commit any real `.env`, dump, private key, or access token. Check `git status` before every commit. Add any newly introduced local secret paths to `.gitignore`.

## 5. Start the system locally

From the **repository root**, open **three separate terminals**:

**Terminal 1 — API:**
```bash
bun run dev:api
```

**Terminal 2 — admin portal:**
```bash
bun run dev:web
```

**Terminal 3 — client booking portal:**
```bash
bun run dev:booking
```

| Address | Purpose |
| --- | --- |
| http://localhost:3000 | Admin / employee portal |
| http://localhost:3005 | Public client booking |
| http://localhost:4000/health/db | Database connectivity check |

Run the API first and confirm that PostgreSQL is reachable. The admin server defaults to local API access; where necessary, set `AUTH_API_URL=http://localhost:4000` in the admin process environment. Client booking uses `API_BASE_URL` for its Next.js API rewrite and defaults to `http://127.0.0.1:4000` for local development.

**If working from a phone or another device on the LAN:** `localhost` refers to *that device*, not the development laptop. Configure accessible hostnames/URLs, permitted development origins, network bindings, and firewall rules. Do not expose the development API or database directly to the internet.

## 6. Validate builds and tests

Run from the repository root:

```bash
bun run build
bun run lint
bun run --filter api test
bun run --filter client-booking typecheck
```

See `application/api/package.json` for additional API tests such as `test:e2e`. A build passing is not proof that all unit, integration, or E2E tests pass.

## 7. Deploy to a server (VPS / production)

**Recommended architecture:** one Linux VPS or managed compute environment for the three applications; managed PostgreSQL (or a separately backed-up PostgreSQL instance); an HTTPS reverse proxy; DNS records; and a secrets manager or restricted environment files.

Example public routing (replace domains with yours):

| Service | Example HTTPS hostname | Upstream |
| --- | --- | --- |
| Admin | `app.example.com` | Next.js admin :3000 |
| Booking | `booking.example.com` | Next.js booking :3005 |
| API | `api.example.com` | NestJS :4000 |

These are **examples**, not preconfigured domains. Configure DNS A/AAAA records for your server, TLS certificates, and proxy routing before inviting users.

### Server preparation

1. Create a non-root deployment user; secure SSH, firewall, automatic security updates, and backups.
2. Install Node 24 and Bun for a **native deployment**, **or** install Docker Engine + Compose plugin for a container deployment.
3. Provision PostgreSQL, restore/init the database, and confirm connectivity over a private network when possible. Never expose PostgreSQL port 5432 publicly.
4. Clone a reviewed release/commit, create production environment files **on the server**, and keep permissions restricted.
5. Set `APP_ENV=production`, HTTPS `FRONTEND_URL` / `CLIENT_BOOKING_URL`, explicit `CORS_ORIGINS`, `DB_SYNCHRONIZE=false`, verified database TLS where applicable, strong independent signing secrets, approved trusted proxy IPs, and stable persistent storage for user uploads/payment proofs if used.
6. Back up the production database before deploying changes; run reviewed migrations through a controlled, once-per-release migration step. Do not enable schema synchronization.
7. Place HTTPS reverse-proxy routing in front of the app processes. Bind app ports to loopback/internal interfaces or private networks instead of exposing 3000/3005/4000 directly.
8. Start processes under a service manager such as systemd, or a deliberately designed production Compose stack. Configure restart policies, health checks, log rotation and monitoring.
9. Verify login, roles and branch permissions, API connectivity, booking availability, uploads, SMTP, database backups and restore procedure.

### Native build/start commands (illustrative)

```bash
bun install --frozen-lockfile
bun run build
```

After providing the correct production environment to each process, the applications expose these start scripts:

```bash
# Run each in its own process, with the correct working directory and environment.
cd application/api && bun run start:prod
cd application/web && bun run start
cd application/client-booking && bun run start
```

The `cd` commands above represent **separate terminals/services**. Use systemd or another service manager for auto-restarts instead of leaving terminal sessions running. The booking production build must be given an accessible, server-resolvable `API_BASE_URL` **at build time**, because the rewrite is generated during build. The admin uses `AUTH_API_URL` at runtime.

### Docker option: read before using

The checked-in `compose.yml` currently:
- has **no PostgreSQL or Redis service or persistent database volume**;
- uses dummy/default credentials and a placeholder payment secret;
- explicitly disables automatic migrations and leave allocation;
- exposes app ports for local validation;
- does **not** supply a complete production environment, TLS, backup strategy or deployment pipeline.

You can inspect it using:

```bash
docker compose --env-file /dev/null -f compose.yml config
```

Do **not** deploy this Compose file unchanged to production. Create and review a separate secure production Compose/hosting configuration, proper secrets and persistent data resources, then test it in staging. See [Docker Phase 1 notes](docs/DOCKER_PHASE_1.md).

## 8. GitHub Actions / CI and updates

Current workflow: [`.github/workflows/docker-build.yml`](.github/workflows/docker-build.yml).

It runs on pushes to `main`, pull requests targeting `main`, and manual dispatch. It validates Compose/Dockerfiles, builds **three images without publishing**, checks image contents, and runs an API test/build plus booking type-check job. **A green workflow does not deploy your application**.

Suggested future CD, **not implemented**: protected `main` + approved release tags → tests/security scans → publish versioned container images → manual approval → deploy to staging/production → database migration → health checks → rollback on failure. Store registry and SSH credentials in protected GitHub environments/secrets and use least-privilege access.

To update a development checkout:

```bash
git pull --ff-only origin main
bun install --frozen-lockfile
```

Review release notes and database migrations before applying updates to a live production instance; back up data first.

## 9. Troubleshooting

| Symptom | Check |
| --- | --- |
| API connection refused | Start `bun run dev:api`; check port 4000, logs and firewall. |
| `/health/db` fails | Check PostgreSQL service, `DB_HOST`, credentials, database existence and migration logs. |
| Booking returns API errors | Check `API_BASE_URL` and the `/api/public/booking` rewrite; rebuild booking if changing its production rewrite target. |
| Admin cannot authenticate | Check `AUTH_API_URL`, `CORS_ORIGINS`, signing secrets and API availability. |
| Browser cannot access from another device | Replace `localhost` URLs with reachable hostnames and review allowed dev origins, firewall and binding. |
| Frontend fails build | Use the repository-supported Node/Bun versions, frozen lockfile, and inspect the exact workspace error. |
| Docker build passes but site is offline | CI builds images only; no deployment or public server is configured. |
| Email not sending | Review `SMTP_*` settings and outbound SMTP network access; never print the SMTP password to logs. |

## 10. Security and operations checklist

- Never commit credentials or live database exports; remember the repository is currently public.
- Limit access by company, branch, role, and module; test server-side authorization, not just hidden UI.
- Protect API and booking endpoints with appropriate authentication, input validation, rate limiting, and audit logs.
- Use HTTPS and secure cookies, strict CORS, trusted proxy IP restrictions, and verified database TLS when applicable.
- Set persistent signing/session secrets and ensure stateful infrastructure survives process restarts and multiple replicas.
- Back up PostgreSQL and uploaded files; **test restoring backups**.
- Keep dependencies patched, run CI checks, monitor errors, and document a rollback plan.

## Project documentation

See [`docs/`](docs/) for module-specific designs and handover notes, especially [Docker Phase 1](docs/DOCKER_PHASE_1.md), [client booking](docs/CLIENT_BOOKING.md), and [reservation payments](docs/MANUAL_RESERVATION_PAYMENTS.md).

**Maintainers:** MAVIC development team. Update this README whenever setup scripts, environment variables, infrastructure or deployment behavior change.
