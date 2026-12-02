# MAVIC DevOps and Environment QA Report

## 1. Scope, Revision, and Environment

- Repository: `Mavic-it/Mavic-Centralized-System`
- Worktree: `feature/new-update-branchs`
- Revision inspected: `1e7c02136de9fe5a66a7cbef9599a749ac4e4ba5`
- Scope:
  - Bun/Node build commands
  - Environment templates and running local configuration
  - Dockerfiles and Compose
  - GitHub Actions
  - PostgreSQL connectivity
  - API/admin/booking startup and health
  - Testing environment isolation
- Executed mode: read-only inspection plus safe build and HTTP health checks.
- No deployment, push, image publish, migration, destructive database operation, secret disclosure, or infrastructure change was performed.
- Runtime observed:
  - Bun `1.4.2`
  - Node `24.19.0`
  - Local PostgreSQL process listening on `5432`
  - Local API process listening on `4000`
  - Local admin process listening on `3000`
  - Docker CLI unavailable
  - Booking process listening on `3005`

## 2. Previous QA Inputs

- Master test plan:
  - [01-qa-test-plan.md](01-qa-test-plan.md)
- Code quality audit:
  - [02-code-quality.md](02-code-quality.md)
- Relevant prior conclusions:
  - API strict TypeScript, API build, repository lint, and API unit tests pass.
  - The system is not yet demonstrated in an isolated staging/test database.
  - Compose is build-validation-only, not production-ready.
  - Docker is unavailable on this local QA host.

## 3. Build and Startup Results

| ID | Area | Scenario | Expected | Actual | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| DO-01 | Root build | Run all workspace production builds | Web/API/booking build successfully | All three exited 0 | PASS | `bun run build` |
| DO-02 | Admin build | Next standalone build | Compiles and generates routes | 58 routes generated | PASS | Production build completed |
| DO-03 | API build | Nest production build | Compiles to `dist/main.js` | Exit 0 | PASS | `nest build` |
| DO-04 | Booking build | Next standalone build | Compiles and generates routes | 10 routes generated | PASS | Production build completed |
| DO-05 | Repository lint | Run package lint | No blocking lint failures | Exit 0; 9 API lint warnings | PASS WITH WARNINGS | `bun run lint` |
| DO-06 | API health | Query database health | Returns sanitized status | `200`, status `ok`, database `mavic_db` | PASS | `/health/db` |
| DO-07 | Admin startup | Request login page | Returns HTTP application page | `200`, 23,589-byte response | PASS | `http://127.0.0.1:3000/login` |
| DO-08 | API startup | Request protected API root | Publicly reachable or authenticated/authorized response | `401` on API root; health route passed | PASS (service reachable) | `http://127.0.0.1:4000/` |
| DO-09 | Booking startup | Request public booking root | Returns application page | `200`, 32,652-byte response | PASS | `http://127.0.0.1:3005/` |
| DO-10 | PostgreSQL startup | Check database listener and health | Local/test database reachable | Listener on `5432`; API health query passed | PASS (connectivity only) | Database name `mavic_db` |
| DO-11 | Docker availability | Compose and Dockerfile checks | Docker CLI can validate | Docker command not found | BLOCKED | Windows PowerShell |
| DO-12 | Compose startup | Start build-validation topology | Safe, bounded build/test startup | Not executed | BLOCKED | Docker unavailable |
| DO-13 | Test isolation | Verify separate synthetic test database and credentials | No shared production data | Not demonstrated | FAIL/BLOCKED | Database name and environment not proven test-only |

## 4. Environment Configuration

### API

Sanitized current local configuration:

- `APP_ENV=development`
- `PORT=4000`
- `DB_HOST=localhost`
- `DB_PORT=5432`
- `DB_USERNAME=postgres`
- `DB_DATABASE=mavic_db`
- `DB_SSL=false`
- `DB_SYNCHRONIZE=true`
- `DB_MIGRATIONS_RUN=true`
- `FRONTEND_URL` is configured for a LAN development origin.

High-risk finding:

- The existing local API `.env` enables `DB_SYNCHRONIZE=true`. This environment could alter database schema outside a controlled migration and is not appropriate for an isolated QA/release gate.
- Migrations are enabled locally. Migration ordering and rollback evidence still require a disposable database.
- Secrets and credentials were redacted and not printed or stored in this report.

The API template [application/api/.env.example](../../../application/api/.env.example) provides development defaults and explicitly documents migration, SMTP, JWT, leave, payment, proxy, and database settings. It is a template, not evidence that the active environment is isolated.

### Admin

- [application/web/.env.example](../../../application/web/.env.example) provides `AUTH_API_URL=http://localhost:4000`.
- Production/container runtime overrides `AUTH_API_URL` in Compose.
- No secret should be placed in `NEXT_PUBLIC_*` values.

### Client booking

- [application/client-booking/.env.example](../../../application/client-booking/.env.example) lists public API/name variables.
- Current rewrite behavior uses server/build-time `API_BASE_URL`, not the public variables.
- Booking is currently running and returned HTTP `200` from port `3005`.

## 5. Dockerfile and Compose Readiness

### Dockerfiles

Static inspection:

- API:
  - Node 24 slim build/runtime stages
  - Argon2 native build tools in dependency/build stages
  - Production dependency pruning
  - Compiled migrations copied
  - Non-root `node` runtime
- Admin:
  - Workspace-specific npm installation
  - Development and optional dependencies included for build
  - Tailwind Linux-native verification
  - Next standalone output
  - Non-root runtime
- Booking:
  - Workspace-specific npm installation
  - Build-time `API_BASE_URL`
  - Next standalone output
  - Non-root runtime

Docker and Docker Buildx actual checks could not run on this Windows QA host.

### Compose

Static findings:

- Compose is explicitly labeled Phase 1 build validation.
- It has no PostgreSQL or Redis service.
- It has no database volume.
- It points API database configuration at `host.docker.internal`.
- `DB_MIGRATIONS_RUN=false` and `DB_SYNCHRONIZE=false` are explicit.
- The API uses dummy CI database credentials and placeholder payment secret in Compose.
- Leave allocation scheduler is disabled.
- No service health checks or startup-readiness probes are defined.
- No PostgreSQL backup/restore resource is defined.
- It exposes local ports `3000`, `3005`, and `4000`.
- It is not a production or complete QA-test topology.

## 6. GitHub Actions Readiness

Static inspection of [docker-build.yml](../../../.github/workflows/docker-build.yml):

- Trigger: pushes to `main`, pull requests targeting `main`, manual dispatch.
- Permissions: `contents: read` only.
- Concurrency: superseded runs cancelled for the same workflow/ref.
- Validation:
  - Compose configuration validation without environment files
  - Docker build-definition checks
- Build:
  - Three independent matrix image builds
  - Buildx caching
  - `push: false`
  - No image registry publish
- Artifact verification:
  - API artifact and runtime dependency presence
  - Admin/booking standalone output presence
- Test:
  - Node.js 24 runtime for `.mjs` tests importing TypeScript modules
  - API unit tests
  - API strict TypeScript check, including specs and E2E contracts
  - Web Vitest suite limited to 2 workers to avoid resource-related test timeouts
  - Booking Node test suite
  - API build
  - Booking typecheck

CI gaps:

- PostgreSQL migrations and database integration tests are not run.
- Application startup/health is not tested.
- Docker Compose services are not started.
- No deployment/rollback job exists, which is appropriate for the current build-validation phase.
- No GitHub Actions run was inspected or available for this QA session.

## 7. Database and Migration Readiness

Executed:

- Local PostgreSQL listener on `5432`.
- API `/health/db` query returned `status=ok`.
- Database name observed: `mavic_db`.

Not established:

- Whether `mavic_db` is synthetic/test-only.
- Whether it contains real or shared user/customer/employee records.
- Whether the currently running `mavic_db` has a reviewed migration baseline.
- Rollback or restore evidence.
- Backup/restore test.
- Database isolation from production.

The local `.env` is not enough evidence for test isolation because it is a development configuration and enables schema synchronization.

A separate disposable database migration run passed; see [04-database-qa.md](04-database-qa.md). That clean-schema result does not establish that the currently running `mavic_db` is isolated or safe for QA.

## 8. Defects

### DEV-D-001 — Test environment and database isolation not verified

- Severity: **High**
- Affected area: Database, integration tests, runtime startup
- Evidence:
  - Active database `mavic_db`.
  - Active local API/admin processes.
  - `.env` enables `DB_SYNCHRONIZE=true`.
  - No synthetic tenant/branch seed baseline was verified.
- Impact: Integration tests or startup checks could modify shared/development data or infer readiness from non-isolated state.
- Recommendation: Provide a dedicated disposable PostgreSQL database, synthetic accounts/branches/companies, `DB_SYNCHRONIZE=false`, controlled migrations, and automatic cleanup.
- Reproduction: Inspect active local API health and `.env`; database isolation cannot be proven from repository files alone.

### DEV-D-002 — Docker/Compose validation unavailable locally

- Severity: **Medium**
- Affected area: Docker and Compose
- Evidence:
  - `docker` command not found.
  - Compose/Dockerfile build checks could not execute.
- Impact: Container startup, Linux native dependencies, Compose wiring, and image runtime behavior lack local executed evidence.
- Recommendation: Run Docker validation on an approved Linux/Docker host or GitHub-hosted runner.

### DEV-D-003 — Compose has no PostgreSQL or readiness health checks

- Severity: **High**
- Affected area: Compose test topology
- Evidence:
  - [compose.yml](../../../compose.yml) has no database/Redis services.
  - No `depends_on.condition` or healthchecks are configured.
- Impact: Compose can reach application processes before dependencies are ready and cannot provide database-backed startup evidence.
- Recommendation: Add a disposable PostgreSQL service, persistent test volume/cleanup policy, health checks, and ordered startup for an authorized QA topology.

### DEV-D-004 — Local schema synchronization is enabled

- Severity: **High**
- Affected area: Database migrations and local `.env`
- Evidence:
  - Sanitized local environment: `DB_SYNCHRONIZE=true`, `DB_MIGRATIONS_RUN=true`.
- Impact: Runtime can modify schema rather than follow a controlled migration contract.
- Recommendation: Set `DB_SYNCHRONIZE=false` for all test/staging environments and run reviewed migrations first.

### DEV-D-006 — CI omits database migration and application startup tests

- Severity: **Medium**
- Affected area: GitHub Actions
- Evidence:
  - Workflow now includes API strict typechecking, web Vitest, booking Node tests, API unit tests/build, and booking typecheck.
  - It still does not start PostgreSQL, apply migrations, or smoke-test application health.
- Impact: Database-backed migration and runtime startup regressions can pass CI.
- Recommendation: Add migration and startup checks only after a dedicated disposable database topology with explicit cleanup and readiness checks is approved.

### DEV-D-007 — Compose dummy secrets are build-only placeholders

- Severity: **Medium**
- Affected area: Compose configuration
- Evidence:
  - Placeholder database credentials and payment secret are included.
- Impact: A successful Compose build does not prove secure runtime configuration.
- Recommendation: Keep placeholders restricted to ephemeral CI/build validation; do not run real traffic or real users with them.

## 9. Summary

Executed/static counts:

- Executed build checks: 3/3 applications passed.
- Executed lint checks: 3/3 packages passed, 9 API warnings.
- Executed startup/health checks:
  - API: PASS, database health passed
  - Admin: PASS, login page returned 200
  - Booking: PASS, port 3005 root returned 200
  - Protected API root: reachable but unauthorized as expected
- PostgreSQL connectivity: PASS against observed `mavic_db`.
- Docker/Compose: BLOCKED because Docker CLI unavailable.
- Test isolation: NOT PROVEN.
- CI frontend/unit and strict-type gates: configured in the workflow; local command results are recorded in the follow-up section below. GitHub Actions execution has not yet been observed.
- Static CI/DevOps defects: 6.
  - High: 3
  - Medium: 3
  - Low: 0

## 10. Environment Readiness Decision

**CONDITIONAL / NOT READY for automated cross-module runtime testing**

Builds and local API/database connectivity are available, but the completion criteria require a safe testing environment. Before dependent runtime tests:

1. Verify and provision a dedicated disposable PostgreSQL test database.
2. Set `DB_SYNCHRONIZE=false`.
3. Run and record reviewed migrations.
4. Create synthetic companies, branches, users, and module configurations.
5. Start booking and verify public booking health without real customer data.
6. Execute Docker/Compose validation on a Linux/Docker host or GitHub runner.
7. After an isolated database topology is available, add migration and startup/readiness CI checks. Web, booking, and API strict-type gates are now configured in CI.
8. Confirm backup/restore and cleanup procedures for the test database.

No deployment, push, secret exposure, or database migration was performed. The CI test workflow and QA documentation were updated; the active local environment and database were not changed.

## 11. Follow-up Fixes and Verification — 2026-12-02

The CI test job now configures Node.js 24 and runs API strict TypeScript, API unit, web Vitest (two workers), booking Node tests, API build, and booking typecheck.

Executed locally for this follow-up:

| Check | Result | Evidence |
| --- | --- | --- |
| API strict typecheck | PASS, exit 0 | `cd application/api && bunx tsc --noEmit -p tsconfig.json` |
| API unit tests | PASS, 104 files / 688 tests passed; 16 files / 123 tests skipped | `bun run --filter api test` |
| Web Vitest suite | PASS, 91 files / 363 tests | `cd application/web && bunx vitest run --maxWorkers=2` |
| Booking Node tests | PASS, 9 tests | `cd application/client-booking && node --test` |
| API build | PASS, exit 0 | `bun run --filter api build` |
| Booking typecheck | PASS, exit 0 | `bun run --filter client-booking typecheck` |
| Focused web timeout regressions | PASS, 24 tests | Two previously timing-out files passed with `--maxWorkers=2` |

The unbounded-parallel web test run initially timed out in three tests; rerunning the affected files and full suite with two workers passed. The booking Node test run emitted non-fatal Node.js module-type warnings for imported TypeScript modules. No GitHub Actions run was observed.

Still not fixed or verified:

- The active local `.env` and `mavic_db` were left untouched because their data isolation is unverified.
- Docker is unavailable on this host, and no CI run has yet validated the updated workflow.
- CI still lacks a disposable PostgreSQL service, migration/startup smoke tests, and an approved cleanup procedure.
- The two `NOT VALID` inquiry constraints still require review against a sanitized or approved clone; no validation was run against unknown data.
- Backup/restore and full migration rollback rehearsals remain outstanding.
